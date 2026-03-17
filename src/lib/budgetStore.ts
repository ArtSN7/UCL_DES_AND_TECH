import type { UserSetup, Transaction, TokenLedgerEntry, BudgetSnapshot } from './types';
import { calculateMetrics, calculateBoringStreak, calculateStreakMultiplier, getWeekStartDate } from './calculationEngine';

const KEYS = {
  SETUP: 'funfund_setup',
  TRANSACTIONS: 'funfund_transactions',
  LEDGER: 'funfund_ledger',
  CUSTOM_TOKEN_RATE: 'funfund_custom_token_rate',
};

export function getCustomTokenRate(): number | null {
  try {
    const raw = localStorage.getItem(KEYS.CUSTOM_TOKEN_RATE);
    if (raw === null) return null;
    const val = parseFloat(raw);
    return isNaN(val) ? null : val;
  } catch {
    return null;
  }
}

export function saveCustomTokenRate(rate: number | null): void {
  if (rate === null) {
    localStorage.removeItem(KEYS.CUSTOM_TOKEN_RATE);
  } else {
    localStorage.setItem(KEYS.CUSTOM_TOKEN_RATE, String(rate));
  }
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save<T>(key: string, data: T): void {
  localStorage.setItem(key, JSON.stringify(data));
}

export function getSetup(): UserSetup | null {
  return load<UserSetup | null>(KEYS.SETUP, null);
}

export function saveSetup(setup: UserSetup): void {
  save(KEYS.SETUP, { ...setup, updatedAt: new Date().toISOString() });
}

export function getTransactions(): Transaction[] {
  return load<Transaction[]>(KEYS.TRANSACTIONS, []);
}

export function getLedger(): TokenLedgerEntry[] {
  return load<TokenLedgerEntry[]>(KEYS.LEDGER, []);
}

export function logTransaction(tx: Transaction, ledgerEntry: TokenLedgerEntry): void {
  const transactions = getTransactions();
  transactions.push(tx);
  save(KEYS.TRANSACTIONS, transactions);

  const ledger = getLedger();
  ledger.push(ledgerEntry);
  save(KEYS.LEDGER, ledger);
}

export function updateTransaction(updatedTx: Transaction, newLedgerEntry: TokenLedgerEntry): void {
  const transactions = getTransactions();
  const idx = transactions.findIndex(t => t.id === updatedTx.id);
  if (idx === -1) return;
  transactions[idx] = updatedTx;
  save(KEYS.TRANSACTIONS, transactions);

  const ledger = getLedger();
  const ledgerIdx = ledger.findIndex(e => e.transactionId === updatedTx.id);
  if (ledgerIdx !== -1) {
    ledger[ledgerIdx] = newLedgerEntry;
  } else {
    ledger.push(newLedgerEntry);
  }
  save(KEYS.LEDGER, ledger);
}

export function deleteTransaction(txId: string): void {
  const transactions = getTransactions().filter(t => t.id !== txId);
  save(KEYS.TRANSACTIONS, transactions);
  const ledger = getLedger().filter(e => e.transactionId !== txId);
  save(KEYS.LEDGER, ledger);
}

export function getSnapshot(): BudgetSnapshot {
  const setup = getSetup();
  const transactions = getTransactions();
  const ledger = getLedger();

  const weekStart = getWeekStartDate();
  const weeklyLedger = ledger.filter(e => e.date >= weekStart);
  const weeklyTokensEarned = weeklyLedger.filter(e => e.tokensDelta > 0).reduce((s, e) => s + e.tokensDelta, 0);
  const totalTokensEarned = ledger.filter(e => e.tokensDelta > 0).reduce((s, e) => s + e.tokensDelta, 0);
  const totalTokensSpent = ledger.filter(e => e.tokensDelta < 0).reduce((s, e) => s + Math.abs(e.tokensDelta), 0);
  const availableTokens = Math.max(0, Math.round((totalTokensEarned - totalTokensSpent) * 100) / 100);

  const boringStreak = calculateBoringStreak(transactions);
  const streakMultiplier = calculateStreakMultiplier(boringStreak);

  const metrics = setup ? calculateMetrics(setup, transactions, ledger) : null;

  return {
    setup,
    metrics,
    availableTokens,
    weeklyTokensEarned,
    boringStreak,
    streakMultiplier,
    transactions,
    ledger,
    weekStartDate: weekStart,
  };
}

export function exportCsv(): string {
  const transactions = getTransactions();
  const header = 'Date,Type,Category,Amount,Note,Override\n';
  const rows = transactions.map(t =>
    `${t.date},${t.type},${t.category},${t.amount},"${t.note.replace(/"/g, '""')}",${t.override}`
  ).join('\n');
  return header + rows;
}

export function wipeData(): void {
  Object.values(KEYS).forEach(k => localStorage.removeItem(k));
}
