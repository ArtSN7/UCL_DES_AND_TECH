import { useState, useRef, useCallback } from 'react'; 
import { useNavigate } from 'react-router-dom';
import AppShell from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { saveSetup, getSetup } from '@/lib/budgetStore';
import { calculateMetrics } from '@/lib/calculationEngine';
import type { UserSetup } from '@/lib/types';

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
        value={value || ''}
        onChange={e => onChange(Math.max(0, Number(e.target.value)))}
        className="pl-7 bg-muted/50 border-border/50 font-mono"
        placeholder="0"
      />
    </div>
  </div>
);


const SetupPage = () => {
  const navigate = useNavigate();
  const existing = getSetup();

  const [income, setIncome] = useState(existing?.income ?? 0);
  const [savingsPercent, setSavingsPercent] = useState(existing?.savingsPercent ?? 20);
  const [committedSavings, setCommittedSavings] = useState(existing?.savingsPercent ?? 20);
  const [rent, setRent] = useState(existing?.fixedCosts.rent ?? 0);
  const [utilities, setUtilities] = useState(existing?.fixedCosts.utilities ?? 0);
  const [subscriptions, setSubscriptions] = useState(existing?.fixedCosts.subscriptions ?? 0);
  const [groceries, setGroceries] = useState(existing?.weeklyNecessities.groceries ?? 0);
  const [transport, setTransport] = useState(existing?.weeklyNecessities.transport ?? 0);
  const [laundry, setLaundry] = useState(existing?.weeklyNecessities.laundry ?? 0);

  const [showSavingsWarning, setShowSavingsWarning] = useState(false);
  const [pendingSavings, setPendingSavings] = useState(20);
  const [necError, setNecError] = useState('');
  const preSliderValue = useRef(committedSavings);

  const buildSetup = useCallback((): UserSetup => ({
    income,
    savingsPercent: committedSavings,
    fixedCosts: { rent, utilities, subscriptions },
    weeklyNecessities: { groceries, transport, laundry },
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }), [income, committedSavings, rent, utilities, subscriptions, groceries, transport, laundry, existing]);

  const previewSetup: UserSetup = { ...buildSetup(), savingsPercent };
  const metrics = calculateMetrics(previewSetup, [], []);

  const handleNecessityChange = (setter: (v: number) => void, newVal: number, otherTwo: number) => {
    const testNE = (newVal + otherTwo) * WEEKS_PER_MONTH;
    const savingsAmt = income * (committedSavings / 100);
    const fixedTotal = rent + utilities + subscriptions;
    const testD = income - savingsAmt - fixedTotal - testNE;
    if (testD < 0) {
      setNecError('Exceeds disposable income');
      return;
    }
    setNecError('');
    setter(newVal);
  };

  const handleSliderCommit = () => {
    if (savingsPercent > 50) {
      setPendingSavings(savingsPercent);
      setShowSavingsWarning(true);
    } else {
      setCommittedSavings(savingsPercent);
    }
  };

  const handleSave = () => {
    if (income <= 0) return;
    saveSetup(buildSetup());
    navigate('/dashboard');
  };

  return (
    <AppShell title="Setup" showNav={false}>
      <div className="flex flex-col gap-8 px-6 py-4 pb-8">
        {/* Income */}
        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Monthly Income</h2>
          <CurrencyField value={income} onChange={setIncome} />
        </section>

        {/* Savings */}
        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Savings Goal</h2>
          <div className="flex items-center gap-4">
            <Slider
              value={[savingsPercent]}
              onValueChange={([v]) => setSavingsPercent(v)}
              onValueCommit={() => handleSliderCommit()}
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
                onChange={e => {
                  const v = Math.min(99, Math.max(0, Math.round(Number(e.target.value))));
                  setSavingsPercent(v);
                  if (v <= 50) setCommittedSavings(v);
                  else {
                    setPendingSavings(v);
                    setShowSavingsWarning(true);
                  }
                }}
                className="bg-muted/50 border-border/50 text-center text-sm font-mono"
              />
              <span className="text-muted-foreground text-sm">%</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2 font-mono">
            £{(income * savingsPercent / 100).toFixed(2)}/mo
          </p>
        </section>

        {/* Fixed costs */}
        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Monthly Fixed Costs</h2>
          <div className="flex flex-col gap-3">
            <CurrencyField label="Rent" value={rent} onChange={setRent} />
            <CurrencyField label="Utilities" value={utilities} onChange={setUtilities} />
            <CurrencyField label="Subscriptions" value={subscriptions} onChange={setSubscriptions} />
          </div>
        </section>

        {/* Weekly Necessities */}
        <section>
          <h2 className="text-sm font-medium text-foreground mb-3">Weekly Necessities</h2>
          <div className="flex flex-col gap-3">
            <CurrencyField label="Groceries" value={groceries} onChange={v => handleNecessityChange(setGroceries, v, transport + laundry)} />
            <CurrencyField label="Transport" value={transport} onChange={v => handleNecessityChange(setTransport, v, groceries + laundry)} />
            <CurrencyField label="Laundry" value={laundry} onChange={v => handleNecessityChange(setLaundry, v, groceries + transport)} />
          </div>
          {necError && <p className="text-xs text-destructive mt-2">{necError}</p>}
        </section>

        {/* Preview footer */}
        <div className="sticky bottom-4 glass-card p-4 flex flex-col gap-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Disposable Income</span>
            <span className={`font-semibold font-mono ${metrics.disposableIncome >= 0 ? 'text-success' : 'text-destructive'}`}>
              £{metrics.disposableIncome.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Weekly Cap</span>
            <span className="font-semibold font-mono text-primary">{metrics.weeklyCap.toFixed(1)}</span>
          </div>
          <Button
            onClick={handleSave}
            disabled={income <= 0 || metrics.disposableIncome < 0}
            className="w-full mt-1 bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-12"
          >
            Continue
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
            <Button variant="ghost" onClick={() => { setSavingsPercent(preSliderValue.current); setShowSavingsWarning(false); }}>
              Cancel
            </Button>
            <Button onClick={() => { setCommittedSavings(pendingSavings); preSliderValue.current = pendingSavings; setShowSavingsWarning(false); }} className="bg-primary text-primary-foreground">
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
};

export default SetupPage;
