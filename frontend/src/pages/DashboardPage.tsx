import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Repeat } from "lucide-react";
import AppShell from "@/components/AppShell";
import TopStatsBar from "@/components/TopStatsBar";
import TokenRingChest from "@/components/TokenRingChest";
import BoringStreakBadge from "@/components/BoringStreakBadge";
import SafetyStateBanner from "@/components/SafetyStateBanner";
import HistoryList from "@/components/HistoryList";
import { Button } from "@/components/ui/button";
import { deleteTransactionById, getSnapshot, updateTransactionById } from "@/lib/budgetStore";
import { isApiClientError } from "@/lib/apiClient";
import type { BudgetSnapshot, Transaction, TokenLedgerEntry } from "@/lib/types";
import { toast } from "@/hooks/use-toast";

const DashboardPage = () => {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<BudgetSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSnapshot = useCallback(async () => {
    try {
      const next = await getSnapshot();
      if (!next.setup) {
        navigate("/setup");
        return;
      }
      setSnapshot(next);
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Dashboard error", description: error.message });
      } else {
        toast({ title: "Dashboard error", description: "Unable to load dashboard." });
      }
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const handleTransactionUpdate = useCallback(async (updatedTx: Transaction, _ledgerEntry: TokenLedgerEntry) => {
    try {
      await updateTransactionById(updatedTx.id, {
        type: updatedTx.type,
        category: updatedTx.category,
        amount: updatedTx.amount,
        note: updatedTx.note,
        override: updatedTx.override,
      });
      await loadSnapshot();
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Update failed", description: error.message });
      } else {
        toast({ title: "Update failed", description: "Unable to update transaction." });
      }
    }
  }, [loadSnapshot]);

  const handleDelete = useCallback(async (txId: string) => {
    try {
      await deleteTransactionById(txId);
      await loadSnapshot();
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Delete failed", description: error.message });
      } else {
        toast({ title: "Delete failed", description: "Unable to delete transaction." });
      }
    }
  }, [loadSnapshot]);

  if (loading) {
    return (
      <AppShell title="FunFund">
        <div className="px-6 py-10 text-sm text-muted-foreground">Loading dashboard...</div>
      </AppShell>
    );
  }

  if (!snapshot?.metrics) return null;

  return (
    <AppShell title="FunFund">
      <TopStatsBar availableTokens={snapshot.availableTokens} moneyLeft={snapshot.metrics.moneyLeftMonth} />

      <TokenRingChest weeklyTokensEarned={snapshot.weeklyTokensEarned} weeklyCap={snapshot.metrics.weeklyCap} />

      <div className="px-6 flex items-center gap-3 justify-center">
        <BoringStreakBadge streak={snapshot.boringStreak} multiplier={snapshot.streakMultiplier} />
      </div>

      <div className="px-6 mt-4">
        <SafetyStateBanner state={snapshot.metrics.safetyState} />
      </div>

      <div className="grid grid-cols-3 gap-3 px-6 mt-6">
        <Button
          variant="secondary"
          className="h-12 font-medium"
          onClick={() => navigate("/log?type=necessity")}
        >
          <ArrowUpRight className="h-4 w-4 mr-1.5 text-success" />
          Necessity
        </Button>
        <Button
          variant="secondary"
          className="h-12 font-medium"
          onClick={() => navigate("/log?type=fixed_recurring")}
        >
          <Repeat className="h-4 w-4 mr-1.5 text-muted-foreground" />
          Fixed
        </Button>
        <Button
          className="h-12 font-medium bg-primary text-primary-foreground hover:bg-primary/90"
          onClick={() => navigate("/log?type=fun")}
        >
          <ArrowDownRight className="h-4 w-4 mr-1.5" />
          Fun Spend
        </Button>
      </div>

      <div className="mt-8 mb-4">
        <h2 className="text-xs font-medium text-muted-foreground px-6 mb-4 uppercase tracking-wider">Recent</h2>
        <HistoryList
          transactions={snapshot.transactions}
          ledger={snapshot.ledger}
          onUpdate={handleTransactionUpdate}
          onDelete={handleDelete}
        />
      </div>
    </AppShell>
  );
};

export default DashboardPage;
