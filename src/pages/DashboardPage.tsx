import { useNavigate } from 'react-router-dom';
import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import TopStatsBar from '@/components/TopStatsBar';
import TokenRingChest from '@/components/TokenRingChest';
import BoringStreakBadge from '@/components/BoringStreakBadge';
import SafetyStateBanner from '@/components/SafetyStateBanner';
import HistoryList from '@/components/HistoryList';
import { Button } from '@/components/ui/button';
import { getSnapshot, updateTransaction, deleteTransaction } from '@/lib/budgetStore';
import { calculateTokensForNecessity, calculateTokenCostForFun } from '@/lib/calculationEngine';
import type { BudgetSnapshot, Transaction, TokenLedgerEntry } from '@/lib/types';
import { ArrowUpRight, ArrowDownRight, FastForward } from 'lucide-react';
import { incrementDebugDay, getDebugDayOffset, resetDebugDay } from '@/lib/debugTime';

const DashboardPage = () => {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<BudgetSnapshot | null>(null);

  useEffect(() => {
    const s = getSnapshot();
    if (!s.setup) {
      navigate('/setup');
      return;
    }
    setSnapshot(s);
  }, [navigate]);

  const handleTransactionUpdate = useCallback((updatedTx: Transaction, ledgerEntry: TokenLedgerEntry) => {
    if (!snapshot?.metrics) return;

    // Recalculate the ledger entry based on updated transaction
    let tokensDelta = 0;
    let reason = '';
    let capClipped = false;

    if (updatedTx.type === 'necessity') {
      // We need to recalculate weekly earned excluding this transaction's old entry
      const weekStart = snapshot.weekStartDate;
      const weeklyEarnedExcluding = snapshot.ledger
        .filter(e => e.date >= weekStart && e.tokensDelta > 0 && e.transactionId !== updatedTx.id)
        .reduce((s, e) => s + e.tokensDelta, 0);

      const result = calculateTokensForNecessity(
        updatedTx.amount, snapshot.metrics.tokenRate, snapshot.metrics.weeklyCap,
        weeklyEarnedExcluding, snapshot.streakMultiplier
      );
      tokensDelta = result.tokens;
      capClipped = result.capClipped;
      reason = 'necessity_earn';
    } else {
      tokensDelta = -calculateTokenCostForFun(updatedTx.amount);
      reason = updatedTx.override ? 'fun_spend_override' : 'fun_spend';
    }

    const newEntry: TokenLedgerEntry = {
      ...ledgerEntry,
      tokensDelta,
      reason,
      capClipped,
    };

    updateTransaction(updatedTx, newEntry);
    setSnapshot(getSnapshot());
  }, [snapshot]);

  if (!snapshot?.metrics) return null;

  return (
    <AppShell title="FunFund">
      <TopStatsBar
        availableTokens={snapshot.availableTokens}
        moneyLeft={snapshot.metrics.moneyLeftMonth}
      />

      <TokenRingChest
        weeklyTokensEarned={snapshot.weeklyTokensEarned}
        weeklyCap={snapshot.metrics.weeklyCap}
      />

      <div className="px-6 flex items-center gap-3 justify-center">
        <BoringStreakBadge streak={snapshot.boringStreak} multiplier={snapshot.streakMultiplier} />
      </div>

      <div className="px-6 mt-4">
        <SafetyStateBanner state={snapshot.metrics.safetyState} />
      </div>

      <div className="flex gap-3 px-6 mt-6">
        <Button
          variant="secondary"
          className="flex-1 h-12 font-medium"
          onClick={() => navigate('/log?type=necessity')}
        >
          <ArrowUpRight className="h-4 w-4 mr-1.5 text-success" />
          Necessity
        </Button>
        <Button
          className="flex-1 h-12 font-medium bg-primary text-primary-foreground hover:bg-primary/90"
          onClick={() => navigate('/log?type=fun')}
        >
          <ArrowDownRight className="h-4 w-4 mr-1.5" />
          Fun Spend
        </Button>
      </div>

      <div className="mt-8 mb-4">
        <h2 className="text-xs font-medium text-muted-foreground px-6 mb-4 uppercase tracking-wider">Recent</h2>
        <HistoryList transactions={snapshot.transactions} ledger={snapshot.ledger} onUpdate={handleTransactionUpdate} onDelete={(txId) => { deleteTransaction(txId); setSnapshot(getSnapshot()); }} />
      </div>

      {/* Debug controls */}
      <div className="px-6 mb-8 flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="text-xs border-dashed border-muted-foreground/30 text-muted-foreground"
          onClick={() => { incrementDebugDay(); setSnapshot(getSnapshot()); }}
        >
          <FastForward className="h-3 w-3 mr-1" />
          Skip Day (+{getDebugDayOffset()})
        </Button>
        {getDebugDayOffset() > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground"
            onClick={() => { resetDebugDay(); setSnapshot(getSnapshot()); }}
          >
            Reset
          </Button>
        )}
      </div>
    </AppShell>
  );
};

export default DashboardPage;
