import { useState } from 'react'; 
import { useNavigate } from 'react-router-dom';
import AppShell from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { useAuth } from '@/lib/authContext';
import { getSetup, saveSetup } from '@/lib/budgetStore';
import { calculateMetrics } from '@/lib/calculationEngine';
import type { UserSetup } from '@/lib/types';
import { LogOut } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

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

const ProfilePage = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const existing = getSetup();

  const [income, setIncome] = useState(existing?.income ?? 0);
  const [savingsPercent, setSavingsPercent] = useState(existing?.savingsPercent ?? 20);
  const [rent, setRent] = useState(existing?.fixedCosts.rent ?? 0);
  const [utilities, setUtilities] = useState(existing?.fixedCosts.utilities ?? 0);
  const [subscriptions, setSubscriptions] = useState(existing?.fixedCosts.subscriptions ?? 0);
  const [groceries, setGroceries] = useState(existing?.weeklyNecessities.groceries ?? 0);
  const [transport, setTransport] = useState(existing?.weeklyNecessities.transport ?? 0);
  const [laundry, setLaundry] = useState(existing?.weeklyNecessities.laundry ?? 0);
  const [necError, setNecError] = useState('');

  const previewSetup: UserSetup = {
    income,
    savingsPercent,
    fixedCosts: { rent, utilities, subscriptions },
    weeklyNecessities: { groceries, transport, laundry },
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const metrics = calculateMetrics(previewSetup, [], []);

  const handleNecessityChange = (setter: (v: number) => void, newVal: number, otherTwo: number) => {
    const testNE = (newVal + otherTwo) * WEEKS_PER_MONTH;
    const savingsAmt = income * (savingsPercent / 100);
    const fixedTotal = rent + utilities + subscriptions;
    const testD = income - savingsAmt - fixedTotal - testNE;
    if (testD < 0) {
      setNecError('Exceeds disposable income');
      return;
    }
    setNecError('');
    setter(newVal);
  };

  const handleSave = () => {
    if (income <= 0) return;
    saveSetup(previewSetup);
    toast({ title: 'Settings saved' });
    navigate('/dashboard');
  };

  const handleSignOut = () => {
    signOut();
    navigate('/auth');
  };

  

  return (
    <AppShell title="Profile">
      <div className="flex flex-col gap-8 px-6 py-4 pb-8">
        {/* User info */}
        <section className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">{user?.name}</p>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={handleSignOut}>
            <LogOut className="h-4 w-4 text-muted-foreground" />
          </Button>
        </section>

        <div className="h-px bg-border" />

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
                onChange={e => setSavingsPercent(Math.min(99, Math.max(0, Math.round(Number(e.target.value)))))}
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

        {/* Preview & Save */}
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
            Save Changes
          </Button>
        </div>
      </div>
    </AppShell>
  );
};

export default ProfilePage;
