import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createTransaction, getSnapshot } from "@/lib/budgetStore";
import { calculateTokensForNecessity, calculateTokenCostForFun } from "@/lib/calculationEngine";
import { isApiClientError } from "@/lib/apiClient";
import { FIXED_RECURRING_CATEGORIES, FUN_CATEGORIES, NECESSITY_CATEGORIES } from "@/lib/types";
import type { BudgetSnapshot, TransactionCategory, TransactionType } from "@/lib/types";
import { toast } from "@/hooks/use-toast";

const LogTransactionPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryType = searchParams.get("type");
  const initialType: TransactionType =
    queryType === "necessity" || queryType === "fixed_recurring" || queryType === "fun" ? queryType : "necessity";

  const [snapshot, setSnapshot] = useState<BudgetSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState<number>(0);
  const [category, setCategory] = useState<TransactionCategory | "">("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const next = await getSnapshot();
        if (!active) return;
        if (!next.setup) {
          navigate("/setup");
          return;
        }
        setSnapshot(next);
      } catch (error) {
        if (isApiClientError(error)) {
          toast({ title: "Unable to load budget", description: error.message });
        } else {
          toast({ title: "Unable to load budget", description: "Unknown error" });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [navigate]);

  const categories =
    type === "necessity"
      ? NECESSITY_CATEGORIES
      : type === "fixed_recurring"
        ? FIXED_RECURRING_CATEGORIES
        : FUN_CATEGORIES;

  const tokenPreview = useMemo(() => {
    if (!snapshot?.metrics || amount <= 0) return null;

    if (type === "necessity") {
      const { tokens, capClipped } = calculateTokensForNecessity(
        amount,
        snapshot.metrics.tokenRate,
        snapshot.metrics.weeklyCap,
        snapshot.weeklyTokensEarned
      );
      return { delta: tokens, capClipped, label: `+${tokens.toFixed(1)}` };
    }

    if (type === "fixed_recurring") {
      return { delta: 0, capClipped: false, label: "0.0" };
    }

    const cost = calculateTokenCostForFun(amount);
    return { delta: -cost, capClipped: false, label: `-${cost.toFixed(1)}` };
  }, [amount, type, snapshot]);

  const handleConfirm = async () => {
    if (amount <= 0 || !category || !snapshot?.metrics) return;

    setSubmitting(true);
    try {
      await createTransaction({
        type,
        category,
        amount,
        note,
        override: false,
      });
      navigate("/dashboard");
    } catch (error) {
      if (isApiClientError(error) && error.code === "SAFETY_OVERRIDE_REQUIRED") {
        sessionStorage.setItem("pending_tx", JSON.stringify({ type, amount, category, note }));
        sessionStorage.setItem(
          "safety_snapshot",
          JSON.stringify(error.details ?? { status: "YELLOW", reason: "Safety override required", projectedSavingsImpact: 0 })
        );
        navigate("/safety");
      } else if (isApiClientError(error)) {
        toast({ title: "Transaction failed", description: error.message });
      } else {
        toast({ title: "Transaction failed", description: "Unknown error" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Log">
        <div className="px-6 py-10 text-sm text-muted-foreground">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Log">
      <div className="flex flex-col gap-6 px-6 py-4">
        <div className="flex gap-1 bg-muted/50 rounded-xl p-1">
          {(["necessity", "fixed_recurring", "fun"] as TransactionType[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                setType(t);
                setCategory("");
              }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                type === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {t === "necessity" ? "Necessity" : t === "fixed_recurring" ? "Fixed" : "Fun"}
            </button>
          ))}
        </div>

        <section>
          <label className="text-xs text-muted-foreground mb-2 block">Amount</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground text-lg">£</span>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={amount || ""}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
              className="pl-9 text-2xl font-bold font-mono h-14 bg-muted/50 border-border/50"
              placeholder="0.00"
            />
          </div>
          {tokenPreview && (
            <p
              className={`mt-2 text-sm font-semibold font-mono ${
                type === "necessity" ? "text-success" : type === "fun" ? "text-warning" : "text-muted-foreground"
              }`}
            >
              {tokenPreview.label} tokens
              {tokenPreview.capClipped && (
                <span className="text-xs text-muted-foreground font-normal ml-1">(capped)</span>
              )}
            </p>
          )}
        </section>

        <section>
          <label className="text-xs text-muted-foreground mb-2 block">Category</label>
          <Select value={category} onValueChange={(value) => setCategory(value as TransactionCategory)}>
            <SelectTrigger className="bg-muted/50 border-border/50">
              <SelectValue placeholder="Select category" />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              {categories.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>

        <section>
          <label className="text-xs text-muted-foreground mb-2 block">Note</label>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="bg-muted/50 border-border/50"
            placeholder="Optional"
            maxLength={100}
          />
        </section>

        <div className="flex gap-3 mt-4">
          <Button variant="ghost" onClick={() => navigate("/dashboard")} className="flex-1 h-12">
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={amount <= 0 || !category || submitting}
            className="flex-1 h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
          >
            {submitting ? "Submitting..." : "Confirm"}
          </Button>
        </div>
      </div>
    </AppShell>
  );
};

export default LogTransactionPage;
