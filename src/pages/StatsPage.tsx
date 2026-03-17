import { useState, useMemo } from 'react'; 
import { useNavigate } from 'react-router-dom';
import AppShell from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { getSnapshot, exportCsv, wipeData, getCustomTokenRate, saveCustomTokenRate } from '@/lib/budgetStore';
import { CATEGORY_ICONS } from '@/lib/types';
import type { TransactionCategory } from '@/lib/types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Download, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

const COLORS = [
  'hsl(42, 80%, 58%)',
  'hsl(152, 55%, 48%)',
  'hsl(28, 80%, 56%)',
  'hsl(200, 60%, 50%)',
  'hsl(280, 50%, 55%)',
  'hsl(340, 60%, 55%)',
  'hsl(170, 50%, 45%)',
  'hsl(60, 50%, 50%)',
];

const StatsPage = () => {
  const navigate = useNavigate();
  const snapshot = useMemo(() => getSnapshot(), []);
  const [showWipe, setShowWipe] = useState(false);
  const [wipeText, setWipeText] = useState('');

  // Custom ratio state
  const savedCustomRate = getCustomTokenRate();
  const [customRatioEnabled, setCustomRatioEnabled] = useState(savedCustomRate !== null);
  const [customRateInput, setCustomRateInput] = useState(savedCustomRate !== null ? String(savedCustomRate) : '');
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [pendingRate, setPendingRate] = useState('');

  const categoryData = useMemo(() => {
    const map: Record<string, number> = {};
    snapshot.transactions.forEach(tx => {
      map[tx.category] = (map[tx.category] || 0) + tx.amount;
    });
    return Object.entries(map).map(([cat, amount]) => ({
      name: cat.replace('_', ' '),
      value: Math.round(amount * 100) / 100,
      icon: CATEGORY_ICONS[cat as TransactionCategory] || '📦',
    }));
  }, [snapshot.transactions]);

  const totalSpent = snapshot.transactions.reduce((s, t) => s + t.amount, 0);

  const handleExport = () => {
    const csv = exportCsv();
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `funfund_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Exported', description: 'CSV downloaded.' });
  };

  const handleWipe = () => {
    if (wipeText !== 'DELETE') return;
    wipeData();
    setShowWipe(false);
    toast({ title: 'Data cleared' });
    navigate('/setup');
  };

  const handleToggleCustomRatio = (checked: boolean) => {
    setCustomRatioEnabled(checked);
    if (!checked) {
      saveCustomTokenRate(null);
      setCustomRateInput('');
      toast({ title: 'Custom ratio disabled', description: 'Token rate will be calculated automatically.' });
    }
  };

  const handleCustomRateSubmit = (value: string) => {
    const num = parseFloat(value);
    if (isNaN(num) || num < 0) {
      toast({ title: 'Invalid value', description: 'Please enter a valid positive number.' });
      return;
    }
    setPendingRate(value);
    setShowConfirmDialog(true);
  };

  const handleConfirmCustomRate = () => {
    const num = parseFloat(pendingRate);
    saveCustomTokenRate(num);
    setCustomRateInput(pendingRate);
    setShowConfirmDialog(false);
    toast({ title: 'Custom rate saved', description: `Token rate set to ×${num.toFixed(2)}` });
  };

  return (
    <AppShell title="Stats">
      <div className="flex flex-col gap-6 px-6 py-4">
        {/* Chart */}
        <section>
          <h2 className="text-xs font-medium text-muted-foreground mb-4 uppercase tracking-wider">Breakdown</h2>
          {categoryData.length > 0 ? (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      dataKey="value"
                      stroke="hsl(var(--background))"
                      strokeWidth={3}
                    >
                      {categoryData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                      formatter={(value: number) => [`£${value.toFixed(2)}`, '']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
                {categoryData.map((d, i) => (
                  <span key={d.name} className="text-xs flex items-center gap-1.5 text-muted-foreground">
                    <span className="w-2 h-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="capitalize">{d.name}</span>
                    <span className="font-mono">£{d.value.toFixed(0)}</span>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-12">No data yet</p>
          )}
        </section>

        {/* Metrics */}
        <section>
          <h2 className="text-xs font-medium text-muted-foreground mb-3 uppercase tracking-wider">Summary</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">Total Spent</p>
              <p className="text-lg font-semibold font-mono text-foreground mt-1">£{totalSpent.toFixed(0)}</p>
            </div>
            <div className="rounded-2xl bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">Transactions</p>
              <p className="text-lg font-semibold font-mono text-foreground mt-1">{snapshot.transactions.length}</p>
            </div>
            {snapshot.metrics && (
              <>
                <div className="rounded-2xl bg-muted/30 p-4">
                  <p className="text-xs text-muted-foreground">Token Rate</p>
                  <p className="text-lg font-semibold font-mono text-primary mt-1">×{snapshot.metrics.tokenRate.toFixed(2)}</p>
                </div>
                <div className="rounded-2xl bg-muted/30 p-4">
                  <p className="text-xs text-muted-foreground">Disposable Income</p>
                  <p className="text-lg font-semibold font-mono text-success mt-1">£{snapshot.metrics.disposableIncome.toFixed(0)}</p>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Custom Ratio */}
        <section>
          <div className="rounded-2xl bg-muted/30 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Custom Ratio</p>
                <p className="text-xs text-muted-foreground">Set your own earn rate</p>
              </div>
              <Switch checked={customRatioEnabled} onCheckedChange={handleToggleCustomRatio} />
            </div>
            {customRatioEnabled && (
              <div className="mt-3 flex gap-2">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={customRateInput}
                  onChange={e => setCustomRateInput(e.target.value)}
                  className="bg-muted/50 border-border/50 font-mono"
                  placeholder="e.g. 1.50"
                />
                <Button
                  size="sm"
                  onClick={() => handleCustomRateSubmit(customRateInput)}
                  disabled={!customRateInput}
                  className="shrink-0"
                >
                  Apply
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col gap-3 mt-2 pb-4">
          <Button
            variant="ghost"
            className="w-full h-12 justify-start px-4"
            onClick={handleExport}
            disabled={snapshot.transactions.length === 0}
          >
            <Download className="h-4 w-4 mr-3 text-muted-foreground" /> Export CSV
          </Button>
          <Button
            variant="ghost"
            className="w-full h-12 justify-start px-4 text-destructive hover:text-destructive"
            onClick={() => setShowWipe(true)}
          >
            <Trash2 className="h-4 w-4 mr-3" /> Wipe All Data
          </Button>
        </div>
      </div>

      {/* Wipe Confirmation Dialog */}
      <Dialog open={showWipe} onOpenChange={setShowWipe}>
        <DialogContent className="glass-card">
          <DialogHeader>
            <DialogTitle className="text-foreground">Wipe All Data</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Permanently delete all data. Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm.
          </p>
          <Input
            value={wipeText}
            onChange={e => setWipeText(e.target.value)}
            className="bg-muted/50 border-border/50 font-mono"
            placeholder="Type DELETE"
          />
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => { setShowWipe(false); setWipeText(''); }}>Cancel</Button>
            <Button
              onClick={handleWipe}
              disabled={wipeText !== 'DELETE'}
              className="bg-destructive text-destructive-foreground"
            >
              Wipe
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Custom Rate Confirmation Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent className="glass-card">
          <DialogHeader>
            <DialogTitle className="text-foreground">Override Token Rate</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Token Rate is calculated based on spendings. Are you sure you want to proceed?
          </p>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setShowConfirmDialog(false)}>Cancel</Button>
            <Button onClick={handleConfirmCustomRate}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
};

export default StatsPage;
