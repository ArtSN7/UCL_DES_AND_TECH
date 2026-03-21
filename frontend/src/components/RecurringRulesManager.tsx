import { useCallback, useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { isApiClientError } from "@/lib/apiClient";
import {
  createRecurringRule,
  deleteRecurringRuleById,
  getRecurringRules,
  updateRecurringRuleById,
} from "@/lib/budgetStore";
import { FIXED_RECURRING_CATEGORIES } from "@/lib/types";
import type { FixedRecurringCategory, RecurringRule } from "@/lib/types";
import { toast } from "@/hooks/use-toast";

interface RecurringDraft {
  name: string;
  category: FixedRecurringCategory;
  amount: number;
  dueDay: number;
  active: boolean;
}

interface RecurringRulesManagerProps {
  income: number;
  savingsPercent: number;
  rent: number;
  utilities: number;
  subscriptions: number;
  onActiveMonthlyTotalChange?: (total: number) => void;
}

const DEFAULT_NEW_RULE: RecurringDraft = {
  name: "",
  category: "subscription",
  amount: 0,
  dueDay: 1,
  active: true,
};

const toDraft = (rule: RecurringRule): RecurringDraft => ({
  name: rule.name,
  category: rule.category,
  amount: rule.amount,
  dueDay: rule.dueDay,
  active: rule.active,
});

const normalizeDueDay = (raw: string): number => {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(31, Math.max(1, Math.round(parsed)));
};

const isValidDraft = (draft: RecurringDraft): boolean => draft.name.trim().length > 0 && draft.amount > 0;

const RecurringRulesManager = ({
  income,
  savingsPercent,
  rent,
  utilities,
  subscriptions,
  onActiveMonthlyTotalChange,
}: RecurringRulesManagerProps) => {
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [drafts, setDrafts] = useState<Record<string, RecurringDraft>>({});
  const [newRule, setNewRule] = useState<RecurringDraft>(DEFAULT_NEW_RULE);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const hydrateDrafts = useCallback((nextRules: RecurringRule[]) => {
    const nextDrafts: Record<string, RecurringDraft> = {};
    nextRules.forEach((rule) => {
      nextDrafts[rule.id] = toDraft(rule);
    });
    setDrafts(nextDrafts);
  }, []);

  const loadRules = useCallback(async () => {
    try {
      const next = await getRecurringRules();
      setRules(next);
      hydrateDrafts(next);
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Recurring rules failed", description: error.message });
      } else {
        toast({ title: "Recurring rules failed", description: "Unable to load recurring rules." });
      }
    } finally {
      setLoading(false);
    }
  }, [hydrateDrafts]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const hasRules = useMemo(() => rules.length > 0, [rules.length]);
  const disposableMonthlyLimit = useMemo(() => {
    const savingsAmount = income * (savingsPercent / 100);
    const fixedBase = rent + utilities + subscriptions;
    return Math.max(0, income - savingsAmount - fixedBase);
  }, [income, savingsPercent, rent, utilities, subscriptions]);
  const activeRecurringMonthly = useMemo(
    () => Number(rules.reduce((sum, rule) => sum + (rule.active ? rule.amount : 0), 0).toFixed(2)),
    [rules]
  );
  const remainingRecurringMonthly = useMemo(
    () => Number(Math.max(0, disposableMonthlyLimit - activeRecurringMonthly).toFixed(2)),
    [disposableMonthlyLimit, activeRecurringMonthly]
  );
  const createProjectedTotal = useMemo(
    () => Number((activeRecurringMonthly + (newRule.active ? newRule.amount : 0)).toFixed(2)),
    [activeRecurringMonthly, newRule.active, newRule.amount]
  );
  const createExceedsLimit = createProjectedTotal > disposableMonthlyLimit + 1e-9;

  useEffect(() => {
    onActiveMonthlyTotalChange?.(activeRecurringMonthly);
  }, [activeRecurringMonthly, onActiveMonthlyTotalChange]);

  const updateDraft = (ruleId: string, patch: Partial<RecurringDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [ruleId]: {
        ...prev[ruleId],
        ...patch,
      },
    }));
  };

  const handleCreate = async () => {
    if (!isValidDraft(newRule)) return;
    if (createExceedsLimit) {
      toast({
        title: "Recurring limit exceeded",
        description: `Active recurring total cannot exceed £${disposableMonthlyLimit.toFixed(2)} / month.`,
      });
      return;
    }

    setCreating(true);
    try {
      await createRecurringRule({
        name: newRule.name.trim(),
        category: newRule.category,
        amount: newRule.amount,
        frequency: "monthly",
        dueDay: newRule.dueDay,
        startDate: new Date().toISOString().split("T")[0],
        active: newRule.active,
      });
      setNewRule(DEFAULT_NEW_RULE);
      await loadRules();
      toast({ title: "Recurring rule added" });
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Create failed", description: error.message });
      } else {
        toast({ title: "Create failed", description: "Unable to create recurring rule." });
      }
    } finally {
      setCreating(false);
    }
  };

  const handleSave = async (ruleId: string) => {
    const draft = drafts[ruleId];
    if (!draft || !isValidDraft(draft)) return;

    const projectedTotal = Number(
      (
        rules.reduce((sum, rule) => {
          if (rule.id === ruleId || !rule.active) return sum;
          return sum + rule.amount;
        }, 0) + (draft.active ? draft.amount : 0)
      ).toFixed(2)
    );
    if (projectedTotal > disposableMonthlyLimit + 1e-9) {
      toast({
        title: "Recurring limit exceeded",
        description: `Active recurring total cannot exceed £${disposableMonthlyLimit.toFixed(2)} / month.`,
      });
      return;
    }

    setSavingId(ruleId);
    try {
      await updateRecurringRuleById(ruleId, {
        name: draft.name.trim(),
        category: draft.category,
        amount: draft.amount,
        dueDay: draft.dueDay,
        active: draft.active,
      });
      await loadRules();
      toast({ title: "Recurring rule updated" });
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Update failed", description: error.message });
      } else {
        toast({ title: "Update failed", description: "Unable to update recurring rule." });
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (ruleId: string) => {
    setSavingId(ruleId);
    try {
      await deleteRecurringRuleById(ruleId);
      await loadRules();
      toast({ title: "Recurring rule removed" });
    } catch (error) {
      if (isApiClientError(error)) {
        toast({ title: "Delete failed", description: error.message });
      } else {
        toast({ title: "Delete failed", description: "Unable to delete recurring rule." });
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section>
      <h2 className="text-sm font-medium text-foreground mb-3">Recurring Rules</h2>

      <div className="rounded-2xl bg-muted/20 border border-border/50 p-3 mb-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Recurring limit (from disposable income)</span>
          <span className="font-mono text-foreground">£{disposableMonthlyLimit.toFixed(2)}/mo</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Active recurring total</span>
          <span className="font-mono text-foreground">£{activeRecurringMonthly.toFixed(2)}/mo</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Remaining recurring room</span>
          <span className={`font-mono ${remainingRecurringMonthly > 0 ? "text-success" : "text-warning"}`}>
            £{remainingRecurringMonthly.toFixed(2)}/mo
          </span>
        </div>
      </div>

      <div className="rounded-2xl bg-muted/20 border border-border/50 p-3 flex flex-col gap-3">
        <Input
          value={newRule.name}
          onChange={(e) => setNewRule((prev) => ({ ...prev, name: e.target.value }))}
          className="bg-muted/50 border-border/50"
          placeholder="Rule name (e.g. Netflix)"
          maxLength={120}
        />

        <div className="grid grid-cols-2 gap-2">
          <Select
            value={newRule.category}
            onValueChange={(value) => setNewRule((prev) => ({ ...prev, category: value as FixedRecurringCategory }))}
          >
            <SelectTrigger className="bg-muted/50 border-border/50">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              {FIXED_RECURRING_CATEGORIES.map((category) => (
                <SelectItem key={category.value} value={category.value}>
                  {category.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            type="number"
            min={1}
            max={31}
            step={1}
            value={newRule.dueDay}
            onChange={(e) => setNewRule((prev) => ({ ...prev, dueDay: normalizeDueDay(e.target.value) }))}
            className="bg-muted/50 border-border/50 font-mono"
            placeholder="Due day"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            step={0.01}
            value={newRule.amount || ""}
            onChange={(e) => setNewRule((prev) => ({ ...prev, amount: Math.max(0, Number(e.target.value)) }))}
            className="bg-muted/50 border-border/50 font-mono"
            placeholder="Amount (£)"
          />
          <div className="h-10 rounded-md border border-border/50 bg-muted/50 px-3 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Active</span>
            <Switch
              checked={newRule.active}
              onCheckedChange={(checked) => setNewRule((prev) => ({ ...prev, active: checked }))}
            />
          </div>
        </div>

        <Button
          onClick={handleCreate}
          disabled={!isValidDraft(newRule) || creating || createExceedsLimit}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {creating ? "Adding..." : "Add Recurring Rule"}
        </Button>
        {createExceedsLimit && (
          <p className="text-xs text-destructive">
            Adding this rule would exceed your recurring limit of £{disposableMonthlyLimit.toFixed(2)}/mo.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {loading && <p className="text-xs text-muted-foreground">Loading recurring rules...</p>}
        {!loading && !hasRules && <p className="text-xs text-muted-foreground">No recurring rules yet.</p>}

        {rules.map((rule) => {
          const draft = drafts[rule.id];
          if (!draft) return null;
          const projectedTotal = Number(
            (
              rules.reduce((sum, item) => {
                if (item.id === rule.id || !item.active) return sum;
                return sum + item.amount;
              }, 0) + (draft.active ? draft.amount : 0)
            ).toFixed(2)
          );
          const saveExceedsLimit = projectedTotal > disposableMonthlyLimit + 1e-9;

          return (
            <div key={rule.id} className="rounded-2xl bg-muted/20 border border-border/50 p-3 flex flex-col gap-3">
              <Input
                value={draft.name}
                onChange={(e) => updateDraft(rule.id, { name: e.target.value })}
                className="bg-muted/50 border-border/50"
                maxLength={120}
              />

              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={draft.category}
                  onValueChange={(value) => updateDraft(rule.id, { category: value as FixedRecurringCategory })}
                >
                  <SelectTrigger className="bg-muted/50 border-border/50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {FIXED_RECURRING_CATEGORIES.map((category) => (
                      <SelectItem key={category.value} value={category.value}>
                        {category.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Input
                  type="number"
                  min={1}
                  max={31}
                  step={1}
                  value={draft.dueDay}
                  onChange={(e) => updateDraft(rule.id, { dueDay: normalizeDueDay(e.target.value) })}
                  className="bg-muted/50 border-border/50 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={draft.amount || ""}
                  onChange={(e) => updateDraft(rule.id, { amount: Math.max(0, Number(e.target.value)) })}
                  className="bg-muted/50 border-border/50 font-mono"
                />
                <div className="h-10 rounded-md border border-border/50 bg-muted/50 px-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Active</span>
                  <Switch
                    checked={draft.active}
                    onCheckedChange={(checked) => updateDraft(rule.id, { active: checked })}
                  />
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Due day {draft.dueDay} each month. Next due: <span className="font-mono">{rule.nextDueDate}</span>
              </p>

              <div className="flex gap-2">
                <Button
                  onClick={() => handleSave(rule.id)}
                  disabled={!isValidDraft(draft) || savingId === rule.id || saveExceedsLimit}
                  className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {savingId === rule.id ? "Saving..." : "Save"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => handleDelete(rule.id)}
                  disabled={savingId === rule.id}
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {saveExceedsLimit && (
                <p className="text-xs text-destructive">
                  Saving this rule would exceed your recurring limit of £{disposableMonthlyLimit.toFixed(2)}/mo.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default RecurringRulesManager;
