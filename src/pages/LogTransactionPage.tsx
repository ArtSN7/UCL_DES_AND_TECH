import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getDebugNow } from '@/lib/debugTime';
import AppShell from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getSnapshot, logTransaction } from '@/lib/budgetStore';
import { calculateTokensForNecessity, calculateTokenCostForFun, calculateSafetySnapshot } from '@/lib/calculationEngine';
import { NECESSITY_CATEGORIES, FUN_CATEGORIES } from '@/lib/types';
import type { TransactionType, TransactionCategory, Transaction, TokenLedgerEntry } from '@/lib/types';

const LogTransactionPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialType = (searchParams.get('type') as TransactionType) || 'necessity';

  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState<number>(0);
  const [category, setCategory] = useState<TransactionCategory | ''>('');
  const [note, setNote] = useState('');

  const snapshot = useMemo(() => getSnapshot(), []);
  const categories = type === 'necessity' ? NECESSITY_CATEGORIES : FUN_CATEGORIES;

  const tokenPreview = useMemo(() => {
    if (!snapshot.metrics || amount <= 0) return null;
    if (type === 'necessity') {
      const { tokens, capClipped } = calculateTokensForNecessity(
        amount, snapshot.metrics.tokenRate, snapshot.metrics.weeklyCap,
        snapshot.weeklyTokensEarned, snapshot.streakMultiplier
      );
      return { delta: tokens, capClipped, label: `+${tokens.toFixed(1)}` };
    } else {
      const cost = calculateTokenCostForFun(amount);
      return { delta: -cost, capClipped: false, label: `-${cost.toFixed(1)}` };
    }
  }, [amount, type, snapshot]);

  const handleConfirm = () => {
    if (amount <= 0 || !category || !snapshot.metrics) return;
    if (type === 'fun') {
      const safety = calculateSafetySnapshot(amount, snapshot.availableTokens, snapshot.metrics);
      if (safety.status !== 'GREEN') {
        sessionStorage.setItem('pending_tx', JSON.stringify({ type, amount, category, note }));
        sessionStorage.setItem('safety_snapshot', JSON.stringify(safety));
        navigate('/safety');
        return;
      }
    }
    commitTransaction(false);
  };

  const commitTransaction = (override: boolean) => {
    if (!snapshot.metrics || !category) return;
    const id = crypto.randomUUID();
    const now = getDebugNow().toISOString();
    const tx: Transaction = { id, date: now, type, category, amount, note, override, createdAt: now };

    let tokensDelta = 0;
    let reason = '';
    let capClipped = false;

    if (type === 'necessity') {
      const result = calculateTokensForNecessity(
        amount, snapshot.metrics.tokenRate, snapshot.metrics.weeklyCap,
        snapshot.weeklyTokensEarned, snapshot.streakMultiplier
      );
      tokensDelta = result.tokens;
      capClipped = result.capClipped;
      reason = 'necessity_earn';
    } else {
      tokensDelta = -calculateTokenCostForFun(amount);
      reason = override ? 'fun_spend_override' : 'fun_spend';
    }

    const entry: TokenLedgerEntry = { transactionId: id, tokensDelta, reason, capClipped, date: now };
    logTransaction(tx, entry);
    navigate('/dashboard');
  };

  return (
    <AppShell title="Log">
      <div className="flex flex-col gap-6 px-6 py-4">
        {/* Type toggle */}
        <div className="flex gap-1 bg-muted/50 rounded-xl p-1">
          {(['necessity', 'fun'] as TransactionType[]).map(t => (
            <button
              key={t}
              onClick={() => { setType(t); setCategory(''); }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                type === t
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              {t === 'necessity' ? 'Necessity' : 'Fun'}
            </button>
          ))}
        </div>

        {/* Amount */}
        <section>
          <label className="text-xs text-muted-foreground mb-2 block">Amount</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground text-lg">£</span>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={amount || ''}
              onChange={e => setAmount(Math.max(0, Number(e.target.value)))}
              className="pl-9 text-2xl font-bold font-mono h-14 bg-muted/50 border-border/50"
              placeholder="0.00"
            />
          </div>
          {tokenPreview && (
            <p className={`mt-2 text-sm font-semibold font-mono ${
              type === 'necessity' ? 'text-success' : 'text-warning'
            }`}>
              {tokenPreview.label} tokens
              {tokenPreview.capClipped && (
                <span className="text-xs text-muted-foreground font-normal ml-1">(capped)</span>
              )}
            </p>
          )}
        </section>

        {/* Category */}
        <section>
          <label className="text-xs text-muted-foreground mb-2 block">Category</label>
          <Select value={category} onValueChange={(v) => setCategory(v as TransactionCategory)}>
            <SelectTrigger className="bg-muted/50 border-border/50">
              <SelectValue placeholder="Select category" />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              {categories.map(c => (
                <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>

        {/* Note */}
        <section>
          <label className="text-xs text-muted-foreground mb-2 block">Note</label>
          <Input
            value={note}
            onChange={e => setNote(e.target.value)}
            className="bg-muted/50 border-border/50"
            placeholder="Optional"
            maxLength={100}
          />
        </section>

        {/* Actions */}
        <div className="flex gap-3 mt-4">
          <Button variant="ghost" onClick={() => navigate('/dashboard')} className="flex-1 h-12">
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={amount <= 0 || !category}
            className="flex-1 h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
          >
            Confirm
          </Button>
        </div>
      </div>
    </AppShell>
  );
};

export default LogTransactionPage;

export { };
