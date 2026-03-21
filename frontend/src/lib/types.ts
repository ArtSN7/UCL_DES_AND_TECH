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
  customTokenRate?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DerivedMetrics {
  disposableIncome: number; // D = income - savings - fixedCosts
  tokenRate: number; // TR
  weeklyCap: number;
  monthlyNecessityEstimate: number;
  savingsAmount: number;
  totalFixedCosts: number;
  activeRecurringMonthly: number;
  moneyLeftMonth: number;
  safetyState: SafetyState;
}

export type SafetyState = 'GREEN' | 'YELLOW' | 'LOCKED_RISK';

export type TransactionType = 'necessity' | 'fixed_recurring' | 'fun';
export type RecurringFrequency = 'monthly';

export type NecessityCategory = 'groceries' | 'transport' | 'laundry' | 'other_necessity';
export type FixedRecurringCategory = 'rent' | 'utilities' | 'subscription' | 'insurance' | 'other_fixed';
export type FunCategory = 'shopping' | 'eating_out' | 'entertainment' | 'other_fun';
export type TransactionCategory = NecessityCategory | FixedRecurringCategory | FunCategory;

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

export interface RecurringRule {
  id: string;
  name: string;
  category: FixedRecurringCategory;
  amount: number;
  frequency: RecurringFrequency;
  dueDay: number;
  startDate: string;
  nextDueDate: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRuleCreateInput {
  name: string;
  category: FixedRecurringCategory;
  amount: number;
  frequency: RecurringFrequency;
  dueDay: number;
  startDate?: string;
  active: boolean;
}

export interface RecurringRuleUpdateInput {
  name?: string;
  category?: FixedRecurringCategory;
  amount?: number;
  frequency?: RecurringFrequency;
  dueDay?: number;
  startDate?: string;
  active?: boolean;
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

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  payload: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface NotificationUnreadCountResponse {
  unreadCount: number;
}

export const NECESSITY_CATEGORIES: { value: NecessityCategory; label: string }[] = [
  { value: 'groceries', label: 'Groceries' },
  { value: 'transport', label: 'Transport' },
  { value: 'laundry', label: 'Laundry' },
  { value: 'other_necessity', label: 'Other' },
];

export const FIXED_RECURRING_CATEGORIES: { value: FixedRecurringCategory; label: string }[] = [
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'other_fixed', label: 'Other' },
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
  rent: '🏠',
  utilities: '💡',
  subscription: '🔁',
  insurance: '🛡️',
  other_fixed: '🧾',
  shopping: '🛍️',
  eating_out: '🍔',
  entertainment: '🎮',
  other_fun: '✨',
};
