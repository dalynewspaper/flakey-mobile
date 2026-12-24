/** Pure helpers for the pinned-people order, kept apart for testing. */

export const MAX_PINS = 8;

export function togglePin(order: string[], id: string): string[] {
  if (order.includes(id)) return order.filter((x) => x !== id);
  return [...order, id].slice(-MAX_PINS);
}

/** Moves `id` to `toIndex`, shifting the others along. */
export function movePin(order: string[], id: string, toIndex: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) return order;
  const next = order.filter((x) => x !== id);
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, id);
  return next;
}

/** Drops pins for people who no longer exist, keeping the order. */
export function livePins(order: string[], existing: Set<string>): string[] {
  return order.filter((id) => existing.has(id));
}
