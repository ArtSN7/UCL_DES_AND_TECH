import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/apiClient";
import type {
  BudgetSnapshot,
  NotificationItem,
  NotificationListResponse,
  NotificationUnreadCountResponse,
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

export async function getNotifications(params?: {
  limit?: number;
  offset?: number;
  unreadOnly?: boolean;
}): Promise<NotificationListResponse> {
  const query = new URLSearchParams();
  if (params?.limit != null) query.set("limit", String(params.limit));
  if (params?.offset != null) query.set("offset", String(params.offset));
  if (params?.unreadOnly != null) query.set("unreadOnly", String(params.unreadOnly));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiGet<NotificationListResponse>(`/v1/notifications${suffix}`);
}

export async function getNotificationUnreadCount(): Promise<NotificationUnreadCountResponse> {
  return apiGet<NotificationUnreadCountResponse>("/v1/notifications/unread-count");
}

export async function markNotificationReadById(notificationId: string): Promise<NotificationItem> {
  return apiPatch<NotificationItem>(`/v1/notifications/${notificationId}/read`, {});
}

export async function markAllNotificationsRead(): Promise<{ markedCount: number }> {
  return apiPost<{ markedCount: number }>("/v1/notifications/read-all", {});
}
