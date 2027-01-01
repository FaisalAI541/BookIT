export type TransferAction = "ACCEPT" | "DECLINE" | "WITHDRAW";
export type Transfer = {
  id: number;
  bookingId: number;
  title: string;
  eventDate: string;
  seats: number;
  incoming: boolean;
  counterpart: string;
  state: "PENDING" | "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "EXPIRED" | "INVALIDATED";
  createdAt: string;
  expiresAt: string;
  resolvedAt: string | null;
};

export function transferState(item: Transfer, now: number) {
  return item.state === "PENDING" && Date.parse(item.expiresAt) <= now ? "EXPIRED" : item.state;
}

export function transferActions(item: Transfer, now: number): TransferAction[] {
  if (transferState(item, now) !== "PENDING") return [];
  return item.incoming ? ["ACCEPT", "DECLINE"] : ["WITHDRAW"];
}
