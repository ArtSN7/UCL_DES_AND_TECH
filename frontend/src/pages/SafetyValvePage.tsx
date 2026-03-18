import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { createTransaction } from "@/lib/budgetStore";
import { isApiClientError } from "@/lib/apiClient";
import { toast } from "@/hooks/use-toast";
import type { SafetySnapshot, TransactionCategory, TransactionType } from "@/lib/types";

interface PendingTx {
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  note: string;
}

const SafetyValvePage = () => {
  const navigate = useNavigate();

  const [pending, setPending] = useState<PendingTx | null>(null);
  const [safety, setSafety] = useState<SafetySnapshot | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holdTimer, setHoldTimer] = useState<ReturnType<typeof setInterval> | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const rawTx = sessionStorage.getItem("pending_tx");
    const rawSafety = sessionStorage.getItem("safety_snapshot");

    if (!rawTx || !rawSafety) {
      navigate("/log");
      return;
    }

    setPending(JSON.parse(rawTx));
    setSafety(JSON.parse(rawSafety));
  }, [navigate]);

  const clearPending = () => {
    sessionStorage.removeItem("pending_tx");
    sessionStorage.removeItem("safety_snapshot");
  };

  const handleProceed = async () => {
    if (!pending) return;

    setSubmitting(true);
    try {
      await createTransaction({
        type: pending.type,
        category: pending.category,
        amount: pending.amount,
        note: pending.note,
        override: true,
      });
      clearPending();
      navigate("/dashboard");
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Override failed", description: error.message });
      } else {
        toast({ title: "Override failed", description: "Unknown error" });
      }
    } finally {
      setSubmitting(false);
      setHoldProgress(0);
    }
  };

  const startHold = () => {
    if (submitting) return;
    let progress = 0;
    const timer = setInterval(() => {
      progress += 5;
      setHoldProgress(progress);
      if (progress >= 100) {
        clearInterval(timer);
        void handleProceed();
      }
    }, 100);
    setHoldTimer(timer);
  };

  const cancelHold = () => {
    if (holdTimer) clearInterval(holdTimer);
    setHoldProgress(0);
    setHoldTimer(null);
  };

  const handleCancel = () => {
    clearPending();
    navigate("/log");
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
              disabled={submitting}
            >
              {holdProgress > 0 && (
                <div className="absolute inset-0 bg-destructive-foreground/10 transition-all" style={{ width: `${holdProgress}%` }} />
              )}
              <span className="relative z-10">
                {submitting ? "Processing..." : holdProgress > 0 ? "Hold..." : "Override (hold)"}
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
