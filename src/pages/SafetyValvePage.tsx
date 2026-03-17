import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';
import { getSnapshot, logTransaction } from '@/lib/budgetStore';
import { calculateTokenCostForFun } from '@/lib/calculationEngine';
import type { Transaction, TokenLedgerEntry, SafetySnapshot } from '@/lib/types';

const SafetyValvePage = () => {
  const navigate = useNavigate();
  const [pending, setPending] = useState<{ type: string; amount: number; category: string; note: string } | null>(null);
  const [safety, setSafety] = useState<SafetySnapshot | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holdTimer, setHoldTimer] = useState<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const rawTx = sessionStorage.getItem('pending_tx');
    const rawSafety = sessionStorage.getItem('safety_snapshot');
    if (!rawTx || !rawSafety) { navigate('/log'); return; }
    setPending(JSON.parse(rawTx));
    setSafety(JSON.parse(rawSafety));
  }, [navigate]);

  const startHold = () => {
    let progress = 0;
    const timer = setInterval(() => {
      progress += 5;
      setHoldProgress(progress);
      if (progress >= 100) { clearInterval(timer); handleProceed(); }
    }, 100);
    setHoldTimer(timer);
  };

  const cancelHold = () => {
    if (holdTimer) clearInterval(holdTimer);
    setHoldProgress(0);
    setHoldTimer(null);
  };

  const handleProceed = () => {
    if (!pending) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const tx: Transaction = {
      id, date: now, type: 'fun', category: pending.category as any,
      amount: pending.amount, note: pending.note, override: true, createdAt: now,
    };
    const tokensDelta = -calculateTokenCostForFun(pending.amount);
    const entry: TokenLedgerEntry = {
      transactionId: id, tokensDelta, reason: 'fun_spend_override', capClipped: false, date: now,
    };
    logTransaction(tx, entry);
    sessionStorage.removeItem('pending_tx');
    sessionStorage.removeItem('safety_snapshot');
    navigate('/dashboard');
  };

  const handleCancel = () => {
    sessionStorage.removeItem('pending_tx');
    sessionStorage.removeItem('safety_snapshot');
    navigate('/log');
  };

  if (!pending || !safety) return null;

  return (
    <AppShell title="Safety Check" showNav={false}>
      <div className="flex flex-col items-center gap-6 px-6 py-12">
        <div className="w-16 h-16 rounded-full bg-warning/10 flex items-center justify-center">
          <AlertTriangle className="h-7 w-7 text-warning" />
        </div>

        <div className="text-center max-w-[280px]">
          <h2 className="text-lg font-semibold text-foreground mb-2">Over budget</h2>
          <p className="text-sm text-muted-foreground">
            This £{pending.amount.toFixed(2)} purchase exceeds your token balance.
          </p>
          {safety.projectedSavingsImpact > 0 && (
            <p className="text-sm text-warning mt-2 font-medium">
              Savings impact: £{safety.projectedSavingsImpact.toFixed(2)}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 w-full mt-4">
          <div className="relative">
            <Button
              className="w-full h-12 bg-destructive text-destructive-foreground hover:bg-destructive/90 font-medium relative overflow-hidden"
              onMouseDown={startHold}
              onMouseUp={cancelHold}
              onMouseLeave={cancelHold}
              onTouchStart={startHold}
              onTouchEnd={cancelHold}
            >
              {holdProgress > 0 && (
                <div className="absolute inset-0 bg-destructive-foreground/10 transition-all" style={{ width: `${holdProgress}%` }} />
              )}
              <span className="relative z-10">
                {holdProgress > 0 ? 'Hold…' : 'Override (hold)'}
              </span>
            </Button>
          </div>
          <Button variant="ghost" onClick={handleCancel} className="w-full h-12">
            Cancel
          </Button>
        </div>
      </div>
    </AppShell>
  );
};

export default SafetyValvePage;
