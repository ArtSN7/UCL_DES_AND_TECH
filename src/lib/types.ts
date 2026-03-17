export interface UserSetup {
  income: number;
  savingsPercent: number;
  fixedCosts: {
    rent: number;
    utilities: number;
    subscriptions: number;
  };
  weeklyNecessities: {
    groceries: number;
    transport: number;
    laundry: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DerivedMetrics {
  disposableIncome: number; // D = income - savings - fixedCosts - monthlyNecessities
  tokenRate: number; // TR
  weeklyCap: number;
  monthlyNecessityEstimate: number;
  savingsAmount: number;
  totalFixedCosts: number;
  moneyLeftMonth: number;
  safetyState: SafetyState;
}

export type SafetyState = 'GREEN' | 'YELLOW' | 'LOCKED_RISK';

export type TransactionType = 'necessity' | 'fun';

export type NecessityCategory = 'groceries' | 'transport' | 'laundry' | 'other_necessity';
export type FunCategory = 'shopping' | 'eating_out' | 'entertainment' | 'other_fun';
export type TransactionCategory = NecessityCategory | FunCategory;

export interface Transaction {
  id: string;
  date: string; // ISO date
  type: TransactionType;
  category: TransactionCategory;
  amount: number;
  note: string;
  override: boolean;
  createdAt: string;
}

export interface TokenLedgerEntry {
  transactionId: string;
  tokensDelta: number;
  reason: string;
  capClipped: boolean;
  date: string;
}

export interface SafetySnapshot {
  status: SafetyState;
  reason: string;
  projectedSavingsImpact: number;
}

export interface BudgetSnapshot {
  setup: UserSetup | null;
  metrics: DerivedMetrics | null;
  availableTokens: number;
  weeklyTokensEarned: number;
  boringStreak: number;
  streakMultiplier: number;
  transactions: Transaction[];
  ledger: TokenLedgerEntry[];
  weekStartDate: string;
}

export const NECESSITY_CATEGORIES: { value: NecessityCategory; label: string }[] = [
  { value: 'groceries', label: 'Groceries' },
  { value: 'transport', label: 'Transport' },
  { value: 'laundry', label: 'Laundry' },
  { value: 'other_necessity', label: 'Other' },
];

export const FUN_CATEGORIES: { value: FunCategory; label: string }[] = [
  { value: 'shopping', label: 'Shopping' },
  { value: 'eating_out', label: 'Eating Out' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'other_fun', label: 'Other' },
];

export const CATEGORY_ICONS: Record<TransactionCategory, string> = {
  groceries: '🛒',
  transport: '🚌',
  laundry: '👕',
  other_necessity: '📦',
  shopping: '🛍️',
  eating_out: '🍔',
  entertainment: '🎮',
  other_fun: '✨',
};
