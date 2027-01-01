import type {
  AuthResponse,
  BookingResponse,
  Payment,
  CreateEventRequest,
  EventResponse,
  SeatHoldResponse,
  SeatMap,
  UserResponse,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8080";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  token?: string | null;
  body?: unknown;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, body, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);

  if (body !== undefined && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    mergedHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: mergedHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "Cannot reach the BookIt backend API. Is it running on port 8080?");
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const message = extractErrorMessage(parsed, response.statusText || "Request failed");
    throw new ApiError(response.status, message);
  }

  return parsed as T;
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message;
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
  }
  if (typeof payload === "string" && payload.trim()) {
    return payload;
  }
  return fallback;
}

export const authApi = {
  register(payload: { name: string; email: string; password: string }) {
    return request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: payload,
    });
  },
  login(payload: { email: string; password: string }) {
    return request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: payload,
    });
  },
  me(token: string) {
    return request<UserResponse>("/api/auth/me", { token });
  },
};

export const eventsApi = {
  seats(id: number | string, signal?: AbortSignal) {
    return request<SeatMap>(`/api/events/${id}/seats`, {signal});
  },
  list() {
    return request<EventResponse[]>("/api/events");
  },
  getById(id: number | string) {
    return request<EventResponse>(`/api/events/${id}`);
  },
  create(payload: CreateEventRequest, token: string) {
    return request<EventResponse>("/api/events", {
      method: "POST",
      token,
      body: payload,
    });
  },
  delete(id: number, token: string) {
    return request<void>(`/api/events/${id}`, {
      method: "DELETE",
      token,
    });
  },
};

export const holdsApi = {
  create(payload: { eventId: number; seats: number; seatNumbers?: number[]; expectedSubtotalPaise?: number }, token: string) {
    return request<SeatHoldResponse>("/api/holds", {
      method: "POST",
      token,
      body: payload,
    });
  },
  get(holdId: string, token: string) {
    return request<SeatHoldResponse>(`/api/holds/${encodeURIComponent(holdId)}`, { token });
  },
  release(holdId: string, token: string) {
    return request<void>(`/api/holds/${encodeURIComponent(holdId)}`, {
      method: "DELETE",
      token,
    });
  },
};

export const bookingsApi = {
  myBookings(token: string) {
    return request<BookingResponse[]>("/api/bookings/me", { token });
  },
  getById(id: number, token: string) {
    return request<BookingResponse>(`/api/bookings/${id}`, { token });
  },
  cancel(id: number, token: string) {
    return request<BookingResponse>(`/api/bookings/${id}/cancel`, {
      method: "POST",
      token,
    });
  },
};

export const paymentsApi = {
  list(token: string) {
    return request<Payment[]>("/api/payments", {token});
  },
  update(token: string, holdId: string, action: string, body?: unknown) {
    return request<Payment>("/api/payments/" + encodeURIComponent(holdId) + "/" + action,
      {token, method: "POST", body});
  },
};

export type PassState = "VALID" | "CANCELLED" | "EXPIRED" | "ALREADY_USED" | "PAYMENT_REVIEW";
export type EntryPass = {state: PassState; code: string | null};
export type ScanResult = {
  state: Exclude<PassState, "VALID"> | "ADMITTED" | "INVALID" | "WRONG_EVENT";
  bookingId: number | null;
  seats: number;
  checkedInAt: string | null;
};
export type Attendance = {eventId: number; confirmed: number; admitted: number};

export const entryApi = {
  pass(id: number, token: string) {
    return request<EntryPass>(`/api/bookings/${id}/pass`, {method: "POST", token});
  },
  scan(eventId: number, code: string, token: string) {
    return request<ScanResult>("/api/entry/scan", {method: "POST", token, body: {eventId, code}});
  },
  attendance(token: string) {
    return request<Attendance[]>("/api/entry/attendance", {token});
  },
};

export function fetchAnalytics(token: string, query: string, signal: AbortSignal) {
  return request<import("./analytics").Report>(`/api/admin/analytics?${query}`, {token, signal});
}

export interface WaitlistDemand {
  eventId: number;
  title: string;
  venue: string;
  eventDate: string;
  waiting: number;
}

export function fetchWaitlistDemand(token: string, signal: AbortSignal) {
  return request<WaitlistDemand[]>("/api/admin/analytics/waitlist", { token, signal });
}

export interface WaitlistStatus {
  eventId: number;
  title: string;
  position: number;
  holdId: string | null;
  expiresAt: string | null;
}

export const waitlistApi = {
  mine: (token: string) => request<WaitlistStatus[]>("/api/waitlist", { token }),
  join: (id: number, token: string) => request<WaitlistStatus>("/api/waitlist/" + id, { method: "POST", token }),
  leave: (id: number, token: string) => request<void>("/api/waitlist/" + id, { method: "DELETE", token }),
};

export interface RecommendationFeed {
  picks: { event: EventResponse; bookmark: number }[];
  personalized: boolean;
  trending: boolean;
}

export const discoveryApi = {
  feed: (token: string | null, signal: AbortSignal, similarTo?: number, trendingOnly = false) =>
    request<RecommendationFeed>("/api/recommendations" + (similarTo ? "?similarTo=" + similarTo : trendingOnly ? "?trendingOnly=true" : ""),
      { token, signal }),
  viewed: (id: number, token: string) =>
    request<void>("/api/recommendations/views/" + id, { method: "POST", token }),
};

export interface PricingRule {
  enabled: boolean;
  over30: number;
  over60: number;
  over80: number;
  over95: number;
}

export interface PricingReport {
  rule: PricingRule;
  originalPaise: number;
  currentPaise: number;
  occupied: number;
  capacity: number;
  history: {
    occurredAt: string;
    reason: string;
    previousPaise: number;
    currentPaise: number;
    occupied: number;
    percent: number;
  }[];
}

export const pricingApi = {
  insights: (id: number, signal: AbortSignal) =>
    request<import("./priceInsights").PriceInsights>(`/api/events/${id}/price-insights`, { signal }),
  get: (id: number, token: string, signal: AbortSignal) =>
    request<PricingReport>(`/api/admin/events/${id}/pricing`, { token, signal }),
  save: (id: number, token: string, rule: PricingRule) =>
    request<PricingReport>(`/api/admin/events/${id}/pricing`, { token, method: "PUT", body: rule }),
};

export const priceAlertsApi = {
  mine: (token: string, signal: AbortSignal) =>
    request<import("./priceAlerts").AlertDashboard>("/api/price-alerts", { token, signal }),
  watch: (eventId: number, targetPaise: number, token: string) =>
    request<import("./priceAlerts").PriceAlert>(`/api/price-alerts/events/${eventId}`,
      { token, method: "PUT", body: { targetPaise } }),
  read: (id: number, token: string) =>
    request<void>(`/api/price-alerts/${id}/read`, { token, method: "POST" }),
  remove: (id: number, token: string) =>
    request<void>(`/api/price-alerts/${id}`, { token, method: "DELETE" }),
};

export const transfersApi = {
  list: (token: string) => request<import("./transfers").Transfer[]>("/api/transfers", { token }),
  invite: (token: string, bookingId: number, email: string) =>
    request<number>("/api/transfers", { token, method: "POST", body: { bookingId, email } }),
  decide: (token: string, id: number, action: import("./transfers").TransferAction) =>
    request<void>(`/api/transfers/${id}/${action}`, { token, method: "POST" }),
};
