export type PriceAlert = {
  id: number;
  eventId: number;
  title: string;
  venue: string;
  eventDate: string;
  targetPaise: number;
  currentPaise: number;
  matchedPaise: number | null;
  matchedAt: string | null;
  seen: boolean;
};

export type AlertDashboard = { items: PriceAlert[]; emailEnabled: boolean };

export function parseTarget(value: string, currentPaise: number) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 && paise < currentPaise ? paise : null;
}

export function unreadCount(items: PriceAlert[]) {
  return items.filter(item => item.matchedAt !== null && !item.seen).length;
}
