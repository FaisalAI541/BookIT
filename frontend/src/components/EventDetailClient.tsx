"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ApiError, bookingsApi, eventsApi, holdsApi } from "@/lib/api";
import { getCategoryMeta, getEventPosterImage } from "@/lib/categories";
import { formatCountdown, formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import type { EventResponse, SeatHoldResponse } from "@/lib/types";

export function EventDetailClient() {
  const params = useParams<{ id: string }>();
  const browse = useSearchParams().get("browse");
  const catalogHref = browse ? `/?${new URLSearchParams(browse)}` : "/";
  const router = useRouter();
  const { user, token } = useAuth();
  const eventId = params?.id;

  const [event, setEvent] = useState<EventResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [seats, setSeats] = useState(1);
  const [hold, setHold] = useState<SeatHoldResponse | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const loadEvent = useCallback(async () => {
    if (!eventId) {
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await eventsApi.getById(eventId);
      setEvent(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load event");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!eventId) {
      return;
    }
    let active = true;

    async function fetchInitial() {
      try {
        const data = await eventsApi.getById(eventId);
        if (active) {
          setEvent(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load event");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchInitial();
    return () => {
      active = false;
    };
  }, [eventId]);

  // Live countdown for active Redis seat hold
  useEffect(() => {
    if (!hold) {
      return;
    }

    const expiresAtMs = new Date(hold.expiresAt).getTime();
    const timer = window.setInterval(() => {
      const diff = expiresAtMs - Date.now();
      if (diff <= 0) {
        setHold(null);
        setRemainingMs(0);
        setActionMessage({
          type: "error",
          text: "Your seat hold expired and those seats were released.",
        });
        loadEvent();
      } else {
        setRemainingMs(diff);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [hold, loadEvent]);

  const maxSelectableSeats = event ? Math.min(10, Math.max(1, event.availableSeats)) : 1;
  const past = event ? isPastDate(event.eventDate) : false;
  const soldOut = event ? !past && event.availableSeats <= 0 : false;
  const selectedSeats = Math.min(seats, maxSelectableSeats);

  async function handleHoldSeats() {
    if (!event || !token) {
      return;
    }
    setSubmitting(true);
    setActionMessage(null);
    try {
      const createdHold = await holdsApi.create({ eventId: event.id, seats: selectedSeats }, token);
      setRemainingMs(Math.max(0, new Date(createdHold.expiresAt).getTime() - Date.now()));
      setHold(createdHold);
      setActionMessage({
        type: "success",
        text: `${createdHold.seats} seat${createdHold.seats === 1 ? "" : "s"} held! Confirm before the timer expires.`,
      });
      await loadEvent();
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not hold seats",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReleaseHold() {
    if (!hold || !token) {
      return;
    }
    setSubmitting(true);
    setActionMessage(null);
    try {
      await holdsApi.release(hold.holdId, token);
      setHold(null);
      setRemainingMs(0);
      setActionMessage({ type: "success", text: "Seat hold released." });
      await loadEvent();
    } catch (err) {
      setHold(null);
      setActionMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not release hold",
      });
      await loadEvent();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmBooking(withHold: boolean) {
    if (!event || !token) {
      return;
    }
    setSubmitting(true);
    setActionMessage(null);
    try {
      const payload = withHold && hold
        ? { eventId: event.id, seats: hold.seats, holdId: hold.holdId }
        : { eventId: event.id, seats: selectedSeats };
      const booking = await bookingsApi.create(payload, token);
      setHold(null);
      setRemainingMs(0);
      setActionMessage({
        type: "success",
        text: `Booking #${booking.id} confirmed for ${booking.seats} seat${booking.seats === 1 ? "" : "s"}!`,
      });
      await loadEvent();
      router.push("/bookings");
    } catch (err) {
      if (withHold && err instanceof ApiError && err.status === 409) {
        setHold(null);
      }
      setActionMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not complete booking",
      });
      await loadEvent();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !event) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-80 animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="space-y-4">
        <Link href={catalogHref} className="inline-flex text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          &larr; Back to events
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-8 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <h1 className="text-lg font-semibold">Event unavailable</h1>
          <p className="mt-1 text-sm">{error ?? "Event not found."}</p>
        </div>
      </div>
    );
  }

  const percentAvailable =
    event.totalSeats > 0
      ? Math.max(0, Math.min(100, Math.round((event.availableSeats / event.totalSeats) * 100)))
      : 0;
  const activeSeatCount = hold ? hold.seats : selectedSeats;
  const totalEstimate = event.price * activeSeatCount;
  const meta = getCategoryMeta(event.category);
  const posterSrc = getEventPosterImage(event.title, event.category);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link href={catalogHref} className="text-sm font-medium text-rose-600 hover:underline dark:text-rose-400">
          &larr; Back to events
        </Link>
        <button
          type="button"
          onClick={loadEvent}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Refresh seats
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="relative overflow-hidden bg-slate-900 px-6 py-8 text-white sm:px-8 sm:py-10">
            <Image unoptimized fill sizes=" (max-width: 1152px) 100vw, 1104px"
              src={posterSrc}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/30"
            />

            <div className="relative z-10 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm ${meta.badgeClass}`}
              >
                {meta.tagline}
              </span>
              <span className="rounded-full bg-black/35 px-3 py-1 text-xs font-semibold text-white/95 backdrop-blur-sm">
                {formatEventDate(event.eventDate)}
              </span>
              {past ? (
                <span className="rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-slate-200">
                  Past event
                </span>
              ) : soldOut ? (
                <span className="rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white">
                  Sold out
                </span>
              ) : (
                <span className="rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white">
                  Open for booking
                </span>
              )}
            </div>

            <div className="relative z-10 mt-5">
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {event.title}
              </h1>
              <p className="mt-2 text-sm font-medium text-white/85 sm:text-base">
                {event.venue}
              </p>
            </div>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                About this show
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {event.description || "No description provided."}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <div className="mb-2 flex items-center justify-between text-sm font-medium">
                <span className="text-slate-700 dark:text-slate-200">Live Seat Availability</span>
                <span className="text-slate-900 dark:text-white">
                  {event.availableSeats} / {event.totalSeats} left
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full transition-all ${
                    past || soldOut ? "bg-slate-400" : percentAvailable <= 25 ? "bg-amber-500" : "bg-rose-600"
                  }`}
                  style={{ width: `${percentAvailable}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Checkout card */}
        <aside className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Price per seat</span>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {formatPrice(event.price)}
            </span>
          </div>

          {actionMessage && (
            <div
              className={`rounded-xl px-4 py-3 text-sm ${
                actionMessage.type === "success"
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              }`}
            >
              {actionMessage.text}
            </div>
          )}

          {hold ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                    Seats Held
                  </span>
                  <span className="font-mono text-lg font-bold text-indigo-700 dark:text-indigo-200">
                    {formatCountdown(remainingMs)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-indigo-900 dark:text-indigo-100">
                  {hold.seats} seat{hold.seats === 1 ? "" : "s"} reserved exclusively for you.
                </p>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">Total due</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">
                  {formatPrice(totalEstimate)}
                </span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleConfirmBooking(true)}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? "Confirming..." : "Confirm booking"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleReleaseHold}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Release hold
              </button>
            </div>
          ) : !user ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in to temporarily hold seats or confirm a booking.
              </p>
              <Link
                href={{ pathname: "/login", query: { next: `/events/${event.id}${browse ? "?" + new URLSearchParams({ browse }) : ""}` } }}
                className="block w-full rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500"
              >
                Log in to book
              </Link>
              <Link
                href="/register"
                className="block w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Create an account
              </Link>
            </div>
          ) : past || soldOut ? (
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {past ? "This event has already taken place." : "No seats are currently available."}
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="seat-count"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Number of seats
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting || selectedSeats <= 1}
                    onClick={() => setSeats(selectedSeats - 1)}
                    className="disabled:opacity-40 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 text-lg font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    aria-label="Decrease seats"
                  >
                    &minus;
                  </button>
                  <input
                    id="seat-count"
                    type="number"
                    disabled={submitting}
                    min={1}
                    max={maxSelectableSeats}
                    value={selectedSeats}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) {
                        setSeats(Math.max(1, Math.min(maxSelectableSeats, Math.trunc(val))));
                      }
                    }}
                    className="h-10 w-20 rounded-xl border border-slate-300 bg-transparent text-center text-sm font-semibold outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    disabled={submitting || selectedSeats >= maxSelectableSeats}
                    onClick={() => setSeats(selectedSeats + 1)}
                    className="disabled:opacity-40 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 text-lg font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    aria-label="Increase seats"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">{activeSeatCount} × {formatPrice(event.price)}</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">
                  {formatPrice(totalEstimate)}
                </span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleHoldSeats}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? "Working..." : "Hold seats (5 min lock)"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleConfirmBooking(false)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Book directly
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
