"use client";

import { SendTickets, TicketTransfers } from "@/components/TicketTransfers";
import { Waitlist } from "@/components/Waitlist";

import { EntryPass } from "@/components/EntryPass";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ApiError, bookingsApi, eventsApi } from "@/lib/api";
import { ticketLabels, venueLayout } from "@/lib/venue";
import { formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import type { BookingResponse } from "@/lib/types";

export default function BookingsPage() {
  const { user, token, loading: authLoading } = useAuth();
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState<number[]>([]);
  const [layouts, setLayouts] = useState(new Map<number, {layout: ReturnType<typeof venueLayout>; capacity: number; screen?: string}>());
  const [bookings, setBookings] = useState<BookingResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadBookings = useCallback(async () => {
    if (!token) {
      return;
    }
    setRevision(r => r + 1);
    setLoading(true);
    setError(null);
    try {
      const data = await bookingsApi.myBookings(token);
      setBookings(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load bookings");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (authLoading || !token) {
      return;
    }
    let active = true;

    async function fetchInitial() {
      try {
        const data = await bookingsApi.myBookings(token as string);
        if (active) {
          setBookings(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Failed to load bookings");
        }
      }
    }

    fetchInitial();
    // Booking records only include the venue, so resolve the category from the catalog.
    eventsApi.list().then(events => {
      if (active) setLayouts(new Map(events.map(event => [event.id, {layout:venueLayout(event), capacity:event.totalSeats, screen:event.screening?.auditorium}])));
    }).catch(() => {
      // Ticket counts and booking controls remain available without the catalog.
    });
    return () => {
      active = false;
    };
  }, [authLoading, token]);

  async function handleCancel(bookingId: number) {
    if (!token) {
      return;
    }
    setCancellingId(bookingId);
    setError(null);
    try {
      const updated = await bookingsApi.cancel(bookingId, token);
      setRevision(r => r + 1);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "Already checked in. Refresh your bookings." :
        err instanceof ApiError ? err.message : "Failed to cancel booking");
    } finally {
      setCancellingId(null);
    }
  }

  if (authLoading) {
    return (
      <div className="space-y-4">
        {[1, 2].map((item) => (
          <div
            key={item}
            className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          />
        ))}
      </div>
    );
  }

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Sign in required</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Log in to view and manage your BookIt reservations.
        </p>
        <Link
          href="/login?next=/bookings"
          className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track your confirmed tickets or cancel reservations to release seats back immediately.
          </p>
        </div>
        <Link href="/payments" className="ml-auto font-semibold text-rose-600 dark:text-rose-400">Tickets &amp; payments →</Link>
        <button
          type="button"
          onClick={loadBookings}
          disabled={loading}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <TicketTransfers key={user.id} token={token} refresh={loadBookings} revision={revision} onPending={setPending} />
      <Waitlist key={user.id} token={token} />

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && bookings.length === 0 ? (
        <div className="space-y-4">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">No bookings yet</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse upcoming events to reserve your first tickets.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Explore events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <article
              key={booking.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      booking.status === "CONFIRMED"
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {booking.checkedInAt ? "CHECKED IN" : booking.status}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Booking #{booking.id}
                  </span>
                </div>

                <Link
                  href={`/events/${booking.eventId}`}
                  className="block text-lg font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                >
                  {booking.eventTitle}
                </Link>

                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {booking.venue} {layouts.get(booking.eventId)?.screen} &middot; {formatEventDate(booking.eventDate)}
                </p>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {booking.seats} ticket{booking.seats === 1 ? "" : "s"} {booking.seatNumbers?.length && layouts.has(booking.eventId)
                    ? " · " + ticketLabels(layouts.get(booking.eventId)!.layout, booking.seatNumbers, layouts.get(booking.eventId)!.capacity) : null} &middot; Booked{" "}
                  {formatEventDate(booking.createdAt)}
                  {booking.cancelledAt ? ` · Cancelled ${formatEventDate(booking.cancelledAt)}` : ""}
                </p>
                {booking.checkedInAt ? (
                  <p className="text-sm font-semibold">Checked in {formatEventDate(booking.checkedInAt)}</p>
                ) : booking.status === "CONFIRMED" && (
                  <>
                    <EntryPass id={booking.id} seats={booking.seats} token={token} />
                    {!isPastDate(booking.eventDate) && (pending.includes(booking.id)
                      ? <p className="text-sm font-semibold">Transfer pending · Manage above</p>
                      : <SendTickets bookingId={booking.id} token={token} refresh={loadBookings} />)}
                  </>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                <span className="text-xl font-bold text-slate-900 dark:text-white">
                  {formatPrice(booking.totalPrice)}
                </span>
                {booking.status === "CONFIRMED" && !booking.checkedInAt && (
                  <button
                    type="button"
                    disabled={cancellingId === booking.id}
                    onClick={() => handleCancel(booking.id)}
                    className="rounded-xl border border-rose-300 px-3.5 py-1.5 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/50"
                  >
                    {cancellingId === booking.id ? "Cancelling..." : "Cancel booking"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
