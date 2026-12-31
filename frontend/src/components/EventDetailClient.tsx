"use client";

import { Recommendations } from "./Recommendations";

import PriceHistory from "./PriceHistory";
import { Waitlist } from "@/components/Waitlist";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { seatReader, watchSeats } from "@/lib/liveSeats";
import { API_BASE_URL, ApiError, eventsApi, holdsApi } from "@/lib/api";
import { getCategoryMeta, getEventPosterImage } from "@/lib/categories";
import { SectionPicker } from "./SectionPicker";
import { sectionLayout, ticketLabels, venueLayout, ticketSubtotal, ticketSubtotalPaise, seatBand } from "@/lib/venue";
import { SeatPicker } from "./SeatPicker";
import { seatLabel, formatCountdown, formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import type { EventResponse, SeatMap, SeatHoldResponse } from "@/lib/types";

function holdTimeLeft(expiresAt: string) {
  return Math.max(0, Date.parse(expiresAt) - Date.now());
}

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

  const [numbers, setNumbers] = useState<number[]>([]);
  const [map, setMap] = useState<SeatMap | null>(null);
  const [hold, setHold] = useState<SeatHoldResponse | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [live, setLive] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadEvent = useCallback(async () => {
    if (!eventId) {
      return;
    }
    setError(null);
    setLoading(true);
    setLive(false);
    try {
      const [data, layout] = await Promise.all([eventsApi.getById(eventId), eventsApi.seats(eventId)]);
      setMap(layout);
      setRefreshFailed(false);
      setEvent(data);
    } catch {
      // A refresh failure must not hide the active hold or enable stale checkout.
      setRefreshFailed(true);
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
        const [data, layout] = await Promise.all([eventsApi.getById(eventId), eventsApi.seats(eventId)]);
        if (active) {
          setMap(layout);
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

    const timer = window.setInterval(() => {
      const diff = holdTimeLeft(hold.expiresAt);
      if (diff <= 0) {
        setHold(null);
        setRemainingMs(0);
        setActionMessage({
          type: "error",
          text: "Your hold expired and those tickets were released.",
        });
        loadEvent();
      } else {
        setRemainingMs(diff);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [hold, loadEvent]);

  const availableNumbers = numbers.filter(n => map && n <= map.availableThrough && !map.held.includes(n) && !map.booked.includes(n));
  const past = event ? isPastDate(event.eventDate) : false;
  const initialExpiry = useEffectEvent(() => map?.nextExpiryInMs);
  useEffect(() => {
    if (!event || !eventId || event.id !== Number(eventId) || loading || past || submitting) return;
    const reader = seatReader(
      signal => eventsApi.seats(eventId, signal),
      next => {
        setMap(previous => previous && previous.totalSeats === next.totalSeats &&
          previous.availableThrough === next.availableThrough &&
          previous.pricing?.basePaise === next.pricing?.basePaise &&
          previous.pricing?.dynamic === next.pricing?.dynamic &&
          previous.pricing?.demandPercent === next.pricing?.demandPercent &&
          previous.held.join() === next.held.join() && previous.booked.join() === next.booked.join()
          ? previous : next);
        setRefreshFailed(false);
      },
      () => setRefreshFailed(true),
      () => !document.hidden,
    );
    reader.scheduleExpiry(initialExpiry());
    return watchSeats(API_BASE_URL, eventId, reader, setLive);
  }, [event, eventId, loading, past, submitting]);

  const available = map ? Math.max(0, map.availableThrough -
    new Set([...map.held, ...map.booked].filter(n => n <= map.availableThrough)).size) : event?.availableSeats ?? 0;
  const soldOut = !past && available <= 0;
  const changed = numbers.length !== availableNumbers.length;
  const blocked = submitting || loading || changed || refreshFailed || !availableNumbers.length;
  const selectedSeats = availableNumbers.length;

  async function handleHoldSeats(checkout: boolean) {
    if (!event || !token) {
      return;
    }
    setSubmitting(true);
    setLive(false);
    setActionMessage(null);
    try {
      const createdHold = await holdsApi.create({
        eventId: event.id, seats: selectedSeats, seatNumbers: availableNumbers,
        expectedSubtotalPaise: map ? ticketSubtotalPaise(map, availableNumbers, event.price) : undefined,
      }, token);
      setRemainingMs(holdTimeLeft(createdHold.expiresAt));
      setHold(createdHold);
      setNumbers([]);
      if (checkout) {
        router.push("/checkout/" + createdHold.holdId);
        return;
      }
      setActionMessage({
        type: "success",
        text: `${createdHold.seats} ticket${createdHold.seats === 1 ? "" : "s"} held! Confirm before the timer expires.`,
      });
      await loadEvent();
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof ApiError && err.status === 409 ? "Availability or pricing changed. Review the updated selection and subtotal." : "Could not hold tickets",
      });
      await loadEvent();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReleaseHold() {
    if (!hold || !token) {
      return;
    }
    setSubmitting(true);
    setLive(false);
    setActionMessage(null);
    try {
      await holdsApi.release(hold.holdId, token);
      setHold(null);
      setRemainingMs(0);
      setActionMessage({ type: "success", text: "Ticket hold released." });
      await loadEvent();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setHold(null);
        setRemainingMs(0);
        setActionMessage({ type: "error", text: "This hold is no longer active." });
        await loadEvent();
      } else {
        setActionMessage({
          type: "error",
          text: "Could not verify the release. Retry releasing your tickets before the timer expires.",
        });
      }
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
      ? Math.max(0, Math.min(100, Math.round((available / event.totalSeats) * 100)))
      : 0;
  const activeSeatCount = hold ? hold.seats : selectedSeats;
  const selection = hold?.seatNumbers ?? availableNumbers;
  const quoteMap = map && hold?.pricing ? {...map, pricing: hold.pricing} : map;
  const basePrice = quoteMap?.pricing?.basePaise == null ? event.price : quoteMap.pricing.basePaise / 100;
  const totalEstimate = quoteMap ? ticketSubtotal(quoteMap, selection, basePrice) : basePrice * activeSeatCount;
  const layout = map?.pricing?.layout ?? venueLayout(event);
  const picker = map && !past ? {
    map: quoteMap ?? map, signedIn: !!user, selected: selection,
    disabled: !user || !!hold || submitting, onChange: setNumbers,
  } : null;
  const immersive = !!picker && (layout === "stadium" || layout === "concert");
  const meta = getCategoryMeta(event.category);
  const posterSrc = getEventPosterImage(event.title, event.category);

  return (
    <div className={immersive ? "-mx-4 -my-8 sm:-mx-6" : "space-y-6"}>
      {!immersive && <div className="flex items-center justify-between">
        <Link href={catalogHref} className="text-sm font-medium text-rose-600 hover:underline dark:text-rose-400">
          &larr; Back to events
        </Link>
        <button
          type="button"
          onClick={loadEvent}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Refresh availability
        </button>
      </div>}

      {event.screening && <div className="filter-panel flex flex-wrap justify-between gap-2 font-semibold">
        <span>{event.screening.language} · {event.screening.projection} · {event.screening.auditorium}</span>
        {!hold && <Link className="text-rose-600 underline" href={{pathname: "/movies/" + event.id, query: browse ? {browse} : {}}}>Change showtime</Link>}
      </div>}
      <div className={immersive ? "" : "grid gap-6 lg:grid-cols-3"}>
        <div className={immersive ? "bg-white dark:bg-slate-900" : "min-w-0 rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900"}>
          {immersive ? (
            <header className="relative isolate flex items-end justify-between gap-4 overflow-hidden bg-slate-950 px-5 py-4 text-white sm:px-8">
              <Image unoptimized fill src={posterSrc} alt="" className="-z-20 object-cover object-center" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/95 via-slate-950/60 to-slate-950/35" />
              <div>
                <Link href={catalogHref} className="text-xs font-semibold text-white/90 hover:underline">← All events</Link>
                <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-3xl">{event.title}</h1>
                <p className="mt-1 text-xs text-white/90 sm:text-sm">{event.venue} · {formatEventDate(event.eventDate)}</p>
              </div>
              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-sm font-semibold">{soldOut ? "Sold out" : available + " tickets left"}</p>
                <button type="button" disabled={loading} onClick={loadEvent} className="text-xs underline underline-offset-4">Refresh availability</button>
              </div>
            </header>
          ) : <div className="relative overflow-hidden rounded-t-3xl bg-slate-900 px-6 py-8 text-white sm:px-8 sm:py-10">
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
          </div>}

          <div className={immersive ? "" : "space-y-6 p-4 sm:p-8"}>
            {!immersive && <>
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                About this show
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {event.description || "No description provided."}
              </p>
              <a className="text-sm underline" href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(event.venue)} target="_blank" rel="noreferrer">Directions to {event.venue} ↗</a>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <div className="mb-2 flex items-center justify-between text-sm font-medium">
                <span className="text-slate-700 dark:text-slate-200">Ticket availability</span>
                <span className="text-slate-900 dark:text-white">
                  {available} / {event.totalSeats} left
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
            </>}
            {picker && !refreshFailed && !loading && !submitting && (
              <p className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span aria-hidden="true" className={`size-2 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} />
                {live ? "Live seat updates" : "Checking availability every 15 seconds"}
              </p>
            )}
            {refreshFailed && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-950">
              Availability could not be updated. <button type="button" onClick={loadEvent} className="font-semibold underline">Refresh now</button>
            </p>}
            {picker && (sectionLayout(layout)
              ? <SectionPicker {...picker} layout={layout} title={event.title} price={basePrice} />
              : <SeatPicker {...picker} front={layout} />)}
          </div>
          {immersive && hold && <a href="#checkout" className="sticky bottom-2 z-20 mx-auto block w-fit rounded-full bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg">
            Confirm tickets · {formatCountdown(remainingMs)} left
          </a>}
          {!immersive && activeSeatCount > 0 && (
            <div className={`sticky bottom-0 z-10 flex items-center justify-between gap-2 rounded-2xl border-t border-slate-200 bg-white p-4 shadow-lg lg:hidden dark:border-slate-700 dark:bg-slate-900 ${process.env.NODE_ENV === "development" ? "pb-16" : ""}`}>
              <div className="text-sm font-semibold" aria-live="polite">
                {activeSeatCount} ticket{activeSeatCount === 1 ? "" : "s"} · {formatPrice(totalEstimate)}
                {hold && <p>{formatCountdown(remainingMs)} left</p>}
              </div>
              <a href="#checkout" className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white">Review →</a>
            </div>
          )}
        </div>

        {/* Checkout card */}
        <aside id="checkout" className={`scroll-mt-36 ${immersive ? "mx-auto my-6 max-w-2xl" : "lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"} flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900`}>
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight">Booking summary</h2>
            {map && !past && <a href="#seats" className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">Selection ↑</a>}
          </div>
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{(map?.pricing?.bands.length ?? 0) > 1 ? "Tickets from" : "Price per ticket"}</span>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {formatPrice(basePrice)}
            </span>
          </div>

          {hold ? <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">Ticket prices locked until your hold expires.</p>
            : map?.pricing?.dynamic && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
              Demand pricing · {map.pricing.demandPercent}% of the original base price. Hold tickets to lock the fare.
            </p>}

          {!past && !hold && basePrice > 0 && <PriceHistory key={user?.id + "-" + event.id} eventId={event.id}
            currentPaise={map?.pricing?.basePaise ?? Math.round(event.price * 100)} />}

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

          {!past && !hold && token && user && (
            <Waitlist key={user.id + "-" + event.id} token={token} eventId={event.id} soldOut={soldOut} />
          )}

          {changed && !hold && <div role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-950">
            Some of your tickets are no longer available. Review your selection before booking.
            <button type="button" onClick={() => setNumbers(availableNumbers)} className="ml-1 font-semibold underline">
              {availableNumbers.length ? "Keep remaining tickets" : "Clear selection"}
            </button>
          </div>}
          {hold ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                    Tickets held
                  </span>
                  <span className="font-mono text-lg font-bold text-indigo-700 dark:text-indigo-200">
                    {formatCountdown(remainingMs)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-indigo-900 dark:text-indigo-100">
                  {hold.seats} ticket{hold.seats === 1 ? "" : "s"} held for you{hold.seatNumbers?.length ? ` · ${ticketLabels(layout, hold.seatNumbers, event.totalSeats)}` : ""}.
                </p>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">Ticket subtotal</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">
                  {formatPrice(totalEstimate)}
                </span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => router.push("/checkout/" + hold.holdId)}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? "Working..." : "Continue to checkout"}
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
                Sign in to temporarily hold tickets or confirm a booking.
              </p>
              <Link
                href={{ pathname: "/login", query: { next: `/events/${event.id}${browse ? "?" + new URLSearchParams({ browse }) : ""}` } }}
                className="block w-full rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500"
              >
                {soldOut ? "Log in to join waitlist" : "Log in to book"}
              </Link>
              <Link
                href="/register"
                className="block w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Create an account
              </Link>
            </div>
          ) : soldOut ? null : past ? (
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              This event has already taken place.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-sm font-medium" aria-live="polite">
                {sectionLayout(layout) ? (
                  selectedSeats ? <>
                    <span>{ticketLabels(layout, availableNumbers, event.totalSeats)}</span>
                    <button type="button" disabled={submitting} onClick={() => setNumbers([])}
                      className="ml-auto text-indigo-600 dark:text-indigo-300">Clear</button>
                  </> : "Select tickets to continue."
                ) : selectedSeats ? availableNumbers.map(n => (
                  <button key={n} type="button" disabled={submitting} aria-label={`Remove ${seatLabel(n)}`}
                    onClick={() => setNumbers(availableNumbers.filter(id => id !== n))}
                    className="rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-400/15 dark:text-indigo-200">
                    {seatLabel(n)} ×
                  </button>
                )) : "Choose seats on the map to continue."}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">{map?.pricing ? map.pricing.bands.map(b => {
                    const count = selection.filter(id => seatBand(map, id) === b).length;
                    return count > 0 && <span className="block" key={b.tier}>{count} × {b.tier} {formatPrice(b.paise / 100)}</span>;
                  }) : activeSeatCount + " tickets"}</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">
                  {formatPrice(totalEstimate)}
                </span>
              </div>

              <button
                type="button"
                disabled={blocked}
                onClick={() => handleHoldSeats(true)}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? "Working..." : "Continue to checkout"}
              </button>
              <button
                type="button"
                disabled={blocked}
                onClick={() => handleHoldSeats(false)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Hold selected tickets
              </button>
            </div>
          )}
        </aside>
        {immersive && <details className="mx-auto max-w-2xl px-5 pb-12 text-sm">
          <summary className="cursor-pointer font-semibold">Event details · {available} tickets left</summary>
          <p className="mt-2 whitespace-pre-line">{event.description}</p>
              <a className="text-sm underline" href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(event.venue)} target="_blank" rel="noreferrer">Directions to {event.venue} ↗</a>
          <button type="button" onClick={loadEvent} className="mt-3 underline">Refresh availability</button>
        </details>}
      </div>
      <div className={immersive ? "px-5 py-8" : undefined}>
        <Recommendations similarTo={event.id} browse={browse ?? ""} />
      </div>
    </div>
  );
}
