"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EventCard } from "@/components/EventCard";
import { eventsApi } from "@/lib/api";
import type { EventResponse } from "@/lib/types";

export default function HomePage() {
  const [events, setEvents] = useState<EventResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const loadEvents = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await eventsApi.list();
      setEvents(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchInitial() {
      try {
        const data = await eventsApi.list();
        if (active) {
          setEvents(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load events");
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
  }, []);

  const filteredEvents = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return events;
    }
    return events.filter(
      (event) =>
        event.title.toLowerCase().includes(trimmed) ||
        event.venue.toLowerCase().includes(trimmed) ||
        (event.description?.toLowerCase().includes(trimmed) ?? false)
    );
  }, [events, query]);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-12">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-indigo-100">
            Live Seat Availability
          </span>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Discover &amp; book live events in seconds
          </h1>
          <p className="text-sm text-indigo-100/90 sm:text-base">
            Temporarily hold seats while you decide with atomic Redis locks, and confirm bookings
            safely backed by PostgreSQL transactions and Kafka notifications.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events by title, venue, or topic..."
            className="w-full max-w-md rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-indigo-100/70 outline-none backdrop-blur-sm focus:border-white/50 focus:ring-2 focus:ring-white/30"
          />
          <button
            type="button"
            onClick={loadEvents}
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh availability"}
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="font-semibold">Unable to load events</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-4 h-6 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-2 h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-16 h-2 w-full rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {query.trim() ? "No matching events found" : "No events published yet"}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {query.trim()
              ? "Try a different search term or clear the filter."
              : "Once an admin creates an event, it will appear here immediately."}
          </p>
        </div>
      ) : (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Upcoming Events
              <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
                ({filteredEvents.length})
              </span>
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
