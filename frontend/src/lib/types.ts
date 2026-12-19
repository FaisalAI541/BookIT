export type Role = "USER" | "ADMIN";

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

export interface EventResponse {
  id: number;
  title: string;
  description: string | null;
  venue: string;
  eventDate: string;
  totalSeats: number;
  availableSeats: number;
  price: number;
  createdAt: string;
}

export interface CreateEventRequest {
  title: string;
  description?: string;
  venue: string;
  eventDate: string;
  totalSeats: number;
  price: number;
}

export interface SeatHoldResponse {
  holdId: string;
  eventId: number;
  userId: number;
  seats: number;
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
  totalPrice: number;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
}

export interface CreateBookingRequest {
  eventId: number;
  seats: number;
  holdId?: string;
}
