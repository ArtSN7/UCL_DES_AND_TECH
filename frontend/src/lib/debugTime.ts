const KEY = 'funfund_debug_day_offset';

export function getDebugDayOffset(): number {
  return parseInt(localStorage.getItem(KEY) || '0', 10);
}

export function incrementDebugDay(): void {
  localStorage.setItem(KEY, String(getDebugDayOffset() + 1));
}

export function resetDebugDay(): void {
  localStorage.removeItem(KEY);
}

export function getDebugNow(): Date {
  const now = new Date();
  now.setDate(now.getDate() + getDebugDayOffset());
  return now;
}
