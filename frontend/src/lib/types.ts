export type Role = "USER" | "STAFF" | "ADMIN";

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface UserResponse {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInMs: number;
  user: UserResponse;
}

export type EventCategory =
  | "CONCERT"
  | "COMEDY"
  | "SPORTS"
  | "MOVIE"
  | "THEATRE"
  | "TECH"
  | "OTHER";

export interface Screening {
  releaseKey: string;
  language: string;
  projection: string;
  auditorium: string;
  starring?: string;
  trailer?: string;
}

export interface EventResponse {
  id: number;
  title: string;
  description: string | null;
  venue: string;
  eventDate: string;
  totalSeats: number;
  availableSeats: number;
  price: number;
  category?: EventCategory | string;
  screening?: Screening | null;
  createdAt: string;
}

export interface CreateEventRequest {
  title: string;
  description?: string;
  venue: string;
  eventDate: string;
  totalSeats: number;
  price: number;
  category?: EventCategory;
  screening?: Screening;
}

export interface SeatMap {
  nextExpiryInMs?: number | null;
  pricing?: {
    basePaise?: number;
    demandPercent?: number;
    dynamic?: boolean;
    layout: "stage" | "screen" | "concert" | "stadium" | "grounds" | "admission";
    bands: {tier: string; first: number; last: number; stride: number; paise: number}[];
  };
  totalSeats: number;
  availableThrough: number;
  held: number[];
  booked: number[];
}

export interface SeatHoldResponse {
  pricing?: SeatMap["pricing"] | null;
  holdId: string;
  eventId: number;
  userId: number;
  seats: number;
  seatNumbers?: number[] | null;
  expiresAt: string;
}

export interface BookingResponse {
  id: number;
  userId: number;
  eventId: number;
  eventTitle: string;
  venue: string;
  eventDate: string;
  seats: number;
  seatNumbers?: number[] | null;
  totalPrice: number;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
  checkedInAt: string | null;
}

export interface Payment {
  transferred?: boolean;
  holdId: string;
  eventId: number;
  numbers: number[];
  expiresAt: string;
  createdAt: string;
  mode: "demo" | "razorpay" | "free" | "disabled";
  state: "DRAFT" | "PENDING" | "CONFIRMED" | "FAILED" | "EXPIRED" | "REFUND_REQUIRED" | "PARTIAL_REFUND" | "REFUNDED" | "CANCELLED";
  breakdown?: string | null;
  subtotal: number;
  discount: number;
  coupon: string;
  fee: number;
  tax: number;
  total: number;
  orderId: string | null;
  paymentId: string | null;
  bookingId: number | null;
  key: string | null;
}
