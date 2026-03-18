import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/apiClient";
import type {
  BudgetSnapshot,
  RecurringRule,
  RecurringRuleCreateInput,
  RecurringRuleUpdateInput,
  Transaction,
  TransactionCategory,
  TransactionType,
  UserSetup,
} from "./types";

interface TransactionCreateInput {
  type: TransactionType;
  category: TransactionCategory;
  amount: number;
  note: string;
  override: boolean;
}

interface TransactionUpdateInput {
  type?: TransactionType;
  category?: TransactionCategory;
  amount?: number;
  note?: string;
  override?: boolean;
}

export interface StatsDTO {
  totalSpent: number;
  transactionCount: number;
  byCategory: Array<{ category: string; amount: number }>;
}

export async function getSetup(): Promise<UserSetup | null> {
  return apiGet<UserSetup | null>("/v1/setup");
}

export async function saveSetup(setup: UserSetup): Promise<void> {
  await apiPut<UserSetup>("/v1/setup", setup);
}

export async function getSnapshot(): Promise<BudgetSnapshot> {
  return apiGet<BudgetSnapshot>("/v1/snapshot");
}

export async function getTransactions(): Promise<Transaction[]> {
  return apiGet<Transaction[]>("/v1/transactions");
}

export async function createTransaction(input: TransactionCreateInput): Promise<Transaction> {
  return apiPost<Transaction>("/v1/transactions", input);
}

export async function updateTransactionById(txId: string, input: TransactionUpdateInput): Promise<Transaction> {
  return apiPatch<Transaction>(`/v1/transactions/${txId}`, input);
}

export async function deleteTransactionById(txId: string): Promise<void> {
  await apiDelete(`/v1/transactions/${txId}`);
}

export async function exportCsv(): Promise<string> {
  return apiPost<string>("/v1/export/csv", undefined, { expectText: true });
}

export async function wipeData(): Promise<void> {
  await apiDelete("/v1/data");
}

export async function getStats(): Promise<StatsDTO> {
  return apiGet<StatsDTO>("/v1/stats");
}

export async function getRecurringRules(): Promise<RecurringRule[]> {
  return apiGet<RecurringRule[]>("/v1/recurring");
}

export async function createRecurringRule(input: RecurringRuleCreateInput): Promise<RecurringRule> {
  return apiPost<RecurringRule>("/v1/recurring", input);
}

export async function updateRecurringRuleById(ruleId: string, input: RecurringRuleUpdateInput): Promise<RecurringRule> {
  return apiPatch<RecurringRule>(`/v1/recurring/${ruleId}`, input);
}

export async function deleteRecurringRuleById(ruleId: string): Promise<void> {
  await apiDelete(`/v1/recurring/${ruleId}`);
}
