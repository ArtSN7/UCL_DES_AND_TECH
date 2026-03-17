import type { UserSetup, DerivedMetrics, SafetyState, BudgetSnapshot, Transaction, TokenLedgerEntry } from './types';
import { getDebugNow } from './debugTime';
import { getCustomTokenRate } from './budgetStore';

const WEEKS_PER_MONTH = 4.33;

export function calculateMetrics(setup: UserSetup, transactions: Transaction[], ledger: TokenLedgerEntry[]): DerivedMetrics {
  const savingsAmount = setup.income * (setup.savingsPercent / 100);
  const totalFixedCosts = setup.fixedCosts.rent + setup.fixedCosts.utilities + setup.fixedCosts.subscriptions;
  const weeklyNE = setup.weeklyNecessities.groceries + setup.weeklyNecessities.transport + setup.weeklyNecessities.laundry;
  const monthlyNecessityEstimate = weeklyNE * WEEKS_PER_MONTH;
  const disposableIncome = setup.income - savingsAmount - totalFixedCosts;

  // Check for custom token rate override
  const customRate = getCustomTokenRate();
  let tokenRate: number;
  if (customRate !== null) {
    tokenRate = customRate;
  } else {
    // Token rate (base, before BM): TR = (D - NE) / NE * 0.66
    const ne = monthlyNecessityEstimate || 1;
    const dMinusNE = disposableIncome - ne;
    tokenRate = dMinusNE > 0 ? Math.max(0, dMinusNE / ne * 0.66) : 0;
  }

  // Weekly cap: 25% of weekly disposable income
  const weeklyDisposable = disposableIncome / WEEKS_PER_MONTH;
  const weeklyCap = Math.max(0, Math.round(weeklyDisposable * 0.25 * 100) / 100);

  // Money left this month
  const now = getDebugNow();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthTransactions = transactions.filter(t => t.date >= monthStart);
  const totalSpentMonth = monthTransactions.reduce((sum, t) => sum + t.amount, 0);
  const moneyLeftMonth = Math.max(0, disposableIncome - totalSpentMonth);

  // Safety state
  const safetyState = calculateSafetyState(moneyLeftMonth, disposableIncome, savingsAmount);

  return {
    disposableIncome: Math.round(disposableIncome * 100) / 100,
    tokenRate: Math.round(tokenRate * 100) / 100,
    weeklyCap: Math.round(weeklyCap * 100) / 100,
    monthlyNecessityEstimate: Math.round(monthlyNecessityEstimate * 100) / 100,
    savingsAmount: Math.round(savingsAmount * 100) / 100,
    totalFixedCosts: Math.round(totalFixedCosts * 100) / 100,
    moneyLeftMonth: Math.round(moneyLeftMonth * 100) / 100,
    safetyState,
  };
}

function calculateSafetyState(moneyLeft: number, disposable: number, _savings: number): SafetyState {
  if (disposable <= 0) return 'LOCKED_RISK';
  const ratio = moneyLeft / disposable;
  if (ratio > 0.3) return 'GREEN';
  if (ratio > 0.1) return 'YELLOW';
  return 'LOCKED_RISK';
}

export function calculateTokensForNecessity(amount: number, tokenRate: number, weeklyCap: number, weeklyEarned: number, streakMultiplier: number): { tokens: number; capClipped: boolean } {
  const rawTokens = amount * tokenRate * streakMultiplier;
  const remaining = Math.max(0, weeklyCap - weeklyEarned);
  const capClipped = rawTokens > remaining;
  const tokens = Math.round(Math.min(rawTokens, remaining) * 100) / 100;
  return { tokens, capClipped };
}

export function calculateTokenCostForFun(amount: number): number {
  return Math.round(amount * 100) / 100; // 1:1 token to £
}

export function calculateStreakMultiplier(streak: number): number {
  // +10% per day of streak, max 50% bonus
  return Math.min(1.5, 1 + streak * 0.1);
}

export function calculateBoringStreak(transactions: Transaction[]): number {
  if (transactions.length === 0) return 0;

  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const firstTxDate = new Date(sorted[0].date.split('T')[0] + 'T00:00:00');
  const today = getDebugNow();
  today.setHours(0, 0, 0, 0);

  let streak = 0;
  const checkDate = new Date(today);

  for (let i = 0; i < 365; i++) {
    // Don't count before the first transaction
    if (checkDate < firstTxDate) break;
    const dateStr = checkDate.toISOString().split('T')[0];
    const hasFunSpend = transactions.some(t => t.date.startsWith(dateStr) && t.type === 'fun');

    if (hasFunSpend) break;
    streak++;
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
  const impactOnSavings = projectedMoneyLeft < 0 ? Math.abs(projectedMoneyLeft) : 0;

  if (exceedsTokens && impactOnSavings > 0) {
    return { status: 'LOCKED_RISK', reason: 'Exceeds tokens and impacts savings', projectedSavingsImpact: impactOnSavings };
  }
  if (exceedsTokens) {
    return { status: 'YELLOW', reason: 'Exceeds available Fun Tokens', projectedSavingsImpact: impactOnSavings };
  }
  return { status: 'GREEN', reason: 'Within budget', projectedSavingsImpact: 0 };
}
