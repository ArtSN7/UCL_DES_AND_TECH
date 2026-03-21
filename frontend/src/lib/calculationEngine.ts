import type { UserSetup, DerivedMetrics, SafetyState, Transaction, TokenLedgerEntry } from "./types";
import { getDebugNow } from "./debugTime";

const WEEKS_PER_MONTH = 4.33;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateMetrics(
  setup: UserSetup,
  transactions: Transaction[],
  _ledger: TokenLedgerEntry[],
  streakMultiplier = 1,
  recurringMonthlyTotal = 0
): DerivedMetrics {
  const savingsAmount = setup.income * (setup.savingsPercent / 100);
  const totalFixedCosts =
    setup.fixedCosts.rent +
    setup.fixedCosts.utilities +
    setup.fixedCosts.subscriptions +
    Math.max(0, recurringMonthlyTotal);
  const weeklyNE = setup.weeklyNecessities.groceries + setup.weeklyNecessities.transport + setup.weeklyNecessities.laundry;
  const monthlyNecessityEstimate = weeklyNE * WEEKS_PER_MONTH;
  const disposableIncome = setup.income - savingsAmount - totalFixedCosts;
  const weeklyCap = Math.max(0, (disposableIncome - monthlyNecessityEstimate) / 4);

  let tokenRate: number;
  if (setup.customTokenRate != null) {
    tokenRate = Math.max(0, setup.customTokenRate * streakMultiplier);
  } else if (monthlyNecessityEstimate <= 0) {
    tokenRate = 0;
  } else {
    tokenRate = Math.max(
      0,
      (disposableIncome * (disposableIncome - monthlyNecessityEstimate) / monthlyNecessityEstimate) * 0.66 * streakMultiplier
    );
    // Match backend clamp: planned weekly necessities should not instantly exceed weekly cap.
    if (weeklyNE > 0 && weeklyCap > 0) {
      tokenRate = Math.min(tokenRate, weeklyCap / weeklyNE);
    }
  }

  const now = getDebugNow();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthTransactions = transactions.filter((tx) => tx.date >= monthStart);
  const totalSpentMonth = monthTransactions.reduce((sum, tx) => sum + tx.amount, 0);
  const moneyLeftMonth = Math.max(0, disposableIncome - totalSpentMonth);

  const safetyState = calculateSafetyState(moneyLeftMonth, disposableIncome);

  return {
    disposableIncome: round2(disposableIncome),
    tokenRate: round2(tokenRate),
    weeklyCap: round2(weeklyCap),
    monthlyNecessityEstimate: round2(monthlyNecessityEstimate),
    savingsAmount: round2(savingsAmount),
    totalFixedCosts: round2(totalFixedCosts),
    activeRecurringMonthly: round2(Math.max(0, recurringMonthlyTotal)),
    moneyLeftMonth: round2(moneyLeftMonth),
    safetyState,
  };
}

function calculateSafetyState(moneyLeft: number, disposable: number): SafetyState {
  if (disposable <= 0) return "LOCKED_RISK";
  const ratio = moneyLeft / disposable;
  if (ratio > 0.3) return "GREEN";
  if (ratio > 0.1) return "YELLOW";
  return "LOCKED_RISK";
}

export function calculateTokensForNecessity(
  amount: number,
  tokenRate: number,
  weeklyCap: number,
  weeklyEarned: number
): { tokens: number; capClipped: boolean } {
  const rawTokens = amount * tokenRate;
  const remaining = Math.max(0, weeklyCap - weeklyEarned);
  const capClipped = rawTokens > remaining;
  const tokens = round2(Math.min(rawTokens, remaining));
  return { tokens, capClipped };
}

export function calculateTokenCostForFun(amount: number): number {
  return round2(amount);
}

export function calculateStreakMultiplier(streak: number): number {
  return Math.min(1.5, 1 + streak * 0.1);
}

export function calculateBoringStreak(transactions: Transaction[]): number {
  if (transactions.length === 0) return 0;

  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const firstTxDate = new Date(`${sorted[0].date.split("T")[0]}T00:00:00`);
  const today = getDebugNow();
  today.setHours(0, 0, 0, 0);

  let streak = 0;
  const checkDate = new Date(today);

  for (let i = 0; i < 365; i += 1) {
    if (checkDate < firstTxDate) break;

    const dateStr = checkDate.toISOString().split("T")[0];
    const hasFunSpend = transactions.some((tx) => tx.date.startsWith(dateStr) && tx.type === "fun");
    if (hasFunSpend) break;

    streak += 1;
    checkDate.setDate(checkDate.getDate() - 1);
  }

  return streak;
}

export function getWeekStartDate(): string {
  const now = getDebugNow();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff, 0, 0, 0, 0);
  return monday.toISOString();
}

export function calculateSafetySnapshot(
  amount: number,
  availableTokens: number,
  metrics: DerivedMetrics
): { status: SafetyState; reason: string; projectedSavingsImpact: number } {
  const tokenCost = calculateTokenCostForFun(amount);
  const exceedsTokens = tokenCost > availableTokens;

  const projectedMoneyLeft = metrics.moneyLeftMonth - amount;
  const projectedSavingsImpact = projectedMoneyLeft < 0 ? round2(Math.abs(projectedMoneyLeft)) : 0;

  if (exceedsTokens && projectedSavingsImpact > 0) {
    return {
      status: "LOCKED_RISK",
      reason: "Exceeds tokens and impacts savings",
      projectedSavingsImpact,
    };
  }

  if (exceedsTokens || projectedSavingsImpact > 0) {
    return {
      status: "YELLOW",
      reason: exceedsTokens ? "Exceeds available Fun Tokens" : "Impacts monthly savings",
      projectedSavingsImpact,
    };
  }

  return { status: "GREEN", reason: "Within budget", projectedSavingsImpact: 0 };
}
