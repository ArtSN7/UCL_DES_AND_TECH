import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "@/components/AppShell";
import RecurringRulesManager from "@/components/RecurringRulesManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getSetup, saveSetup } from "@/lib/budgetStore";
import { calculateMetrics } from "@/lib/calculationEngine";
import { isApiClientError } from "@/lib/apiClient";
import type { UserSetup } from "@/lib/types";
import { toast } from "@/hooks/use-toast";

const WEEKS_PER_MONTH = 4.33;

const CurrencyField = ({ value, onChange, label }: { value: number; onChange: (v: number) => void; label?: string }) => (
  <div>
    {label && <label className="text-xs text-muted-foreground mb-1.5 block">{label}</label>}
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">£</span>
      <Input
        type="number"
        min={0}
        step={1}
        value={value || ""}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value)))}
        className="pl-7 bg-muted/50 border-border/50 font-mono"
        placeholder="0"
      />
    </div>
  </div>
);

const SetupPage = () => {
  const navigate = useNavigate();

  const [existing, setExisting] = useState<UserSetup | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [income, setIncome] = useState(0);
  const [savingsPercent, setSavingsPercent] = useState(20);
  const [committedSavings, setCommittedSavings] = useState(20);
  const [rent, setRent] = useState(0);
  const [utilities, setUtilities] = useState(0);
  const [subscriptions, setSubscriptions] = useState(0);
  const [groceries, setGroceries] = useState(0);
  const [transport, setTransport] = useState(0);
  const [laundry, setLaundry] = useState(0);
  const [activeRecurringMonthly, setActiveRecurringMonthly] = useState(0);

  const [showSavingsWarning, setShowSavingsWarning] = useState(false);
  const [pendingSavings, setPendingSavings] = useState(20);
  const [necError, setNecError] = useState("");
  const preSliderValue = useRef(committedSavings);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const setup = await getSetup();
        if (!active) return;

        if (setup) {
          setExisting(setup);
          setIncome(setup.income);
          setSavingsPercent(setup.savingsPercent);
          setCommittedSavings(setup.savingsPercent);
          setRent(setup.fixedCosts.rent);
          setUtilities(setup.fixedCosts.utilities);
          setSubscriptions(setup.fixedCosts.subscriptions);
          setGroceries(setup.weeklyNecessities.groceries);
          setTransport(setup.weeklyNecessities.transport);
          setLaundry(setup.weeklyNecessities.laundry);
          preSliderValue.current = setup.savingsPercent;
        }
      } catch (error) {
        if (isApiClientError(error)) {
          toast({ title: "Setup load failed", description: error.message });
        } else {
          toast({ title: "Setup load failed", description: "Unable to fetch setup." });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);

  const buildSetup = useCallback((): UserSetup => ({
    income,
    savingsPercent: committedSavings,
    fixedCosts: { rent, utilities, subscriptions },
    weeklyNecessities: { groceries, transport, laundry },
    customTokenRate: existing?.customTokenRate ?? null,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }), [income, committedSavings, rent, utilities, subscriptions, groceries, transport, laundry, existing]);

  const previewSetup: UserSetup = useMemo(
    () => ({
      ...buildSetup(),
      savingsPercent,
    }),
    [buildSetup, savingsPercent]
  );

  const metrics = calculateMetrics(previewSetup, [], [], 1, activeRecurringMonthly);

  const handleNecessityChange = (setter: (v: number) => void, newVal: number, otherTwo: number) => {
    const testNE = (newVal + otherTwo) * WEEKS_PER_MONTH;
    const savingsAmt = income * (committedSavings / 100);
    const fixedTotal = rent + utilities + subscriptions;
    const testD = income - savingsAmt - fixedTotal - testNE;
    if (testD < 0) {
      setNecError("Exceeds disposable income");
      return;
    }
    setNecError("");
    setter(newVal);
  };

  const handleSliderCommit = () => {
    if (savingsPercent > 50) {
      setPendingSavings(savingsPercent);
      setShowSavingsWarning(true);
    } else {
      setCommittedSavings(savingsPercent);
      preSliderValue.current = savingsPercent;
    }
  };

  const handleSave = async () => {
    if (income <= 0) return;
    setSaving(true);
    try {
      await saveSetup(buildSetup());
      navigate("/dashboard");
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Save failed", description: error.message });
      } else {
        toast({ title: "Save failed", description: "Unable to save setup." });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Setup" showNav={false}>
        <div className="px-6 py-10 text-sm text-muted-foreground">Loading setup...</div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Setup" showNav={false}>
      <div className="flex flex-col gap-8 px-6 py-4 pb-8">
        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Monthly Income</h2>
          <CurrencyField value={income} onChange={setIncome} />
        </section>

        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Savings Goal</h2>
          <div className="flex items-center gap-4">
            <Slider
              value={[savingsPercent]}
              onValueChange={([v]) => setSavingsPercent(v)}
              onValueCommit={handleSliderCommit}
              min={0}
              max={99}
              step={1}
              className="flex-1"
            />
            <div className="flex items-center gap-1 w-20">
              <Input
                type="number"
                min={0}
                max={99}
                value={savingsPercent}
                onChange={(e) => {
                  const v = Math.min(99, Math.max(0, Math.round(Number(e.target.value))));
                  setSavingsPercent(v);
                  if (v <= 50) {
                    setCommittedSavings(v);
                    preSliderValue.current = v;
                  } else {
                    setPendingSavings(v);
                    setShowSavingsWarning(true);
                  }
                }}
                className="bg-muted/50 border-border/50 text-center text-sm font-mono"
              />
              <span className="text-muted-foreground text-sm">%</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2 font-mono">£{(income * savingsPercent / 100).toFixed(2)}/mo</p>
        </section>

        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Monthly Fixed Costs</h2>
          <div className="flex flex-col gap-3">
            <CurrencyField label="Rent" value={rent} onChange={setRent} />
            <CurrencyField label="Utilities" value={utilities} onChange={setUtilities} />
            <CurrencyField label="Subscriptions" value={subscriptions} onChange={setSubscriptions} />
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Weekly Necessities</h2>
          <div className="flex flex-col gap-3">
            <CurrencyField
              label="Groceries"
              value={groceries}
              onChange={(v) => handleNecessityChange(setGroceries, v, transport + laundry)}
            />
            <CurrencyField
              label="Transport"
              value={transport}
              onChange={(v) => handleNecessityChange(setTransport, v, groceries + laundry)}
            />
            <CurrencyField
              label="Laundry"
              value={laundry}
              onChange={(v) => handleNecessityChange(setLaundry, v, groceries + transport)}
            />
          </div>
          {necError && <p className="text-xs text-destructive mt-2">{necError}</p>}
        </section>

        <RecurringRulesManager
          income={income}
          savingsPercent={committedSavings}
          rent={rent}
          utilities={utilities}
          subscriptions={subscriptions}
          onActiveMonthlyTotalChange={setActiveRecurringMonthly}
        />

        <div className="sticky bottom-4 glass-card p-4 flex flex-col gap-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Disposable Income</span>
            <span className={`font-semibold font-mono ${metrics.disposableIncome >= 0 ? "text-success" : "text-destructive"}`}>
              £{metrics.disposableIncome.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Weekly Cap</span>
            <span className="font-semibold font-mono text-primary">{metrics.weeklyCap.toFixed(1)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Active Recurring (Monthly)</span>
            <span className="font-semibold font-mono text-foreground">£{activeRecurringMonthly.toFixed(2)}</span>
          </div>
          <Button
            onClick={handleSave}
            disabled={income <= 0 || metrics.disposableIncome < 0 || saving}
            className="w-full mt-1 bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-12"
          >
            {saving ? "Saving..." : "Continue"}
          </Button>
        </div>
      </div>

      <Dialog open={showSavingsWarning} onOpenChange={setShowSavingsWarning}>
        <DialogContent className="glass-card">
          <DialogHeader>
            <DialogTitle className="text-foreground">High Savings Goal</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Saving more than 50% of income is above typical recommendations. Proceed?
          </p>
          <DialogFooter className="gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setSavingsPercent(preSliderValue.current);
                setCommittedSavings(preSliderValue.current);
                setShowSavingsWarning(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setCommittedSavings(pendingSavings);
                preSliderValue.current = pendingSavings;
                setShowSavingsWarning(false);
              }}
              className="bg-primary text-primary-foreground"
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
};

export default SetupPage;
