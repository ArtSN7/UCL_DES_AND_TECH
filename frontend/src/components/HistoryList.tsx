import { useState } from 'react';
import type { Transaction, TokenLedgerEntry, TransactionCategory, TransactionType } from '@/lib/types';
import { CATEGORY_ICONS, FIXED_RECURRING_CATEGORIES, FUN_CATEGORIES, NECESSITY_CATEGORIES } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronDown, Check, X, Trash2 } from 'lucide-react';

interface HistoryListProps {
  transactions: Transaction[];
  ledger: TokenLedgerEntry[];
  onUpdate?: (tx: Transaction, ledgerEntry: TokenLedgerEntry) => void;
  onDelete?: (txId: string) => void;
}

const HistoryList = ({ transactions, ledger, onUpdate, onDelete }: HistoryListProps) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6">
        <p className="text-sm text-muted-foreground">No transactions yet</p>
      </div>
    );
  }

  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const grouped: Record<string, Transaction[]> = {};
  sorted.forEach(tx => {
    const day = tx.date.split('T')[0];
    if (!grouped[day]) grouped[day] = [];
    grouped[day].push(tx);
  });

  const getLedgerDelta = (txId: string) => {
    const entry = ledger.find(e => e.transactionId === txId);
    return entry?.tokensDelta ?? 0;
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = today.getTime() - d.getTime();
    if (diff < 86400000) return 'Today';
    if (diff < 172800000) return 'Yesterday';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="flex flex-col gap-5 px-6">
      {Object.entries(grouped).map(([date, txs]) => {
        const dayTotal = txs.reduce((s, t) => s + t.amount, 0);
        return (
          <div key={date}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-muted-foreground">{formatDate(date)}</span>
              <span className="text-xs font-mono text-muted-foreground">£{dayTotal.toFixed(2)}</span>
            </div>
            <div className="flex flex-col gap-2">
              {txs.map(tx => {
                const delta = getLedgerDelta(tx.id);
                const isExpanded = expandedId === tx.id;
                return (
                  <div key={tx.id}>
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : tx.id)}
                      className="w-full flex items-center gap-3 rounded-xl bg-muted/30 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <span className="text-base">{CATEGORY_ICONS[tx.category]}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground capitalize">{tx.category.replaceAll('_', ' ')}</p>
                        {tx.note && <p className="text-xs text-muted-foreground truncate mt-0.5">{tx.note}</p>}
                      </div>
                      <div className="text-right mr-2">
                        <p className="text-sm font-semibold font-mono text-foreground">£{tx.amount.toFixed(2)}</p>
                        <p className={`text-xs font-mono ${delta > 0 ? 'text-success' : 'text-muted-foreground'}`}>
                          {delta > 0 ? '+' : ''}{delta.toFixed(1)}
                        </p>
                      </div>
                      <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                    </button>
                    {isExpanded && onUpdate && (
                      <EditPanel tx={tx} ledger={ledger} onUpdate={onUpdate} onDelete={onDelete} onClose={() => setExpandedId(null)} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

interface EditPanelProps {
  tx: Transaction;
  ledger: TokenLedgerEntry[];
  onUpdate: (tx: Transaction, ledgerEntry: TokenLedgerEntry) => void;
  onDelete?: (txId: string) => void;
  onClose: () => void;
}

const EditPanel = ({ tx, ledger, onUpdate, onDelete, onClose }: EditPanelProps) => {
  const [amount, setAmount] = useState(tx.amount);
  const [category, setCategory] = useState<TransactionCategory>(tx.category);
  const [note, setNote] = useState(tx.note);
  const [type, setType] = useState<TransactionType>(tx.type);

  const categories = type === 'necessity'
    ? NECESSITY_CATEGORIES
    : type === 'fixed_recurring'
      ? FIXED_RECURRING_CATEGORIES
      : FUN_CATEGORIES;

  // Reset category if type changes and current category doesn't belong
  const validCategories = categories.map(c => c.value);
  const effectiveCategory = validCategories.includes(category as TransactionCategory) ? category : '';

  const handleSave = () => {
    if (amount <= 0 || !effectiveCategory) return;

    const updatedTx: Transaction = {
      ...tx,
      amount,
      category: effectiveCategory as TransactionCategory,
      note,
      type,
    };

    // Recalculate ledger entry - the parent (DashboardPage) will handle full recalculation
    const oldEntry = ledger.find(e => e.transactionId === tx.id);
    const newEntry: TokenLedgerEntry = {
      transactionId: tx.id,
      tokensDelta: 0, // placeholder - parent will recalculate
      reason: oldEntry?.reason ?? (type === 'necessity' ? 'necessity_earn' : type === 'fun' ? 'fun_spend' : 'fixed_recurring'),
      capClipped: false,
      date: tx.date,
    };

    onUpdate(updatedTx, newEntry);
    onClose();
  };

  return (
    <div className="mt-1 rounded-xl bg-muted/20 border border-border/50 p-4 flex flex-col gap-3 animate-in slide-in-from-top-2 duration-200">
      {/* Type toggle */}
      <div className="flex gap-1 bg-muted/50 rounded-lg p-0.5">
        {(['necessity', 'fixed_recurring', 'fun'] as TransactionType[]).map(t => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-all ${
              type === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            {t === 'necessity' ? 'Necessity' : t === 'fixed_recurring' ? 'Fixed' : 'Fun'}
          </button>
        ))}
      </div>

      {/* Amount */}
      <div>
        <label className="text-xs text-muted-foreground mb-1 block">Amount</label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">£</span>
          <Input
            type="number"
            min={0}
            step={0.01}
            value={amount || ''}
            onChange={e => setAmount(Math.max(0, Number(e.target.value)))}
            className="pl-7 font-mono bg-muted/50 border-border/50 h-9"
          />
        </div>
      </div>

      {/* Category */}
      <div>
        <label className="text-xs text-muted-foreground mb-1 block">Category</label>
        <Select value={effectiveCategory} onValueChange={(v) => setCategory(v as TransactionCategory)}>
          <SelectTrigger className="bg-muted/50 border-border/50 h-9 text-sm">
            <SelectValue placeholder="Select category" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border">
            {categories.map(c => (
              <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Note */}
      <div>
        <label className="text-xs text-muted-foreground mb-1 block">Note</label>
        <Input
          value={note}
          onChange={e => setNote(e.target.value)}
          className="bg-muted/50 border-border/50 h-9 text-sm"
          placeholder="Optional"
          maxLength={100}
        />
      </div>

      {/* Actions */}
      <div className="flex gap-2 mt-1">
        {onDelete && (
          <Button variant="ghost" size="sm" onClick={() => { onDelete(tx.id); onClose(); }} className="h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 px-2">
            <Trash2 className="h-3 w-3" />
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onClose} className="flex-1 h-8 text-xs">
          <X className="h-3 w-3 mr-1" />
          Cancel
        </Button>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={amount <= 0 || !effectiveCategory}
          className="flex-1 h-8 text-xs bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Check className="h-3 w-3 mr-1" />
          Save
        </Button>
      </div>
    </div>
  );
};

export default HistoryList;
