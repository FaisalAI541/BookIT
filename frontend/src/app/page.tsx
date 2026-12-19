"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EventCard } from "@/components/EventCard";
import { eventsApi } from "@/lib/api";
import {
  CATEGORY_LIST,
  CATEGORY_META,
  extractCity,
  getCategoryMeta,
  normalizeCategory,
} from "@/lib/categories";
import { formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import type { EventCategory, EventResponse } from "@/lib/types";

type CategoryFilter = "ALL" | EventCategory;

export default function HomePage() {
  const [events, setEvents] = useState<EventResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("ALL");
  const [selectedCity, setSelectedCity] = useState<string>("ALL");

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

  const cities = useMemo(() => {
    const unique = new Set<string>();
    for (const event of events) {
      unique.add(extractCity(event.venue));
    }
    return Array.from(unique).sort();
  }, [events]);

  const categoryCounts = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      CONCERT: 0,
      COMEDY: 0,
      SPORTS: 0,
      THEATRE: 0,
      TECH: 0,
      OTHER: 0,
    };
    for (const event of events) {
      counts[normalizeCategory(event.category)] += 1;
    }
    return counts;
  }, [events]);

  const filteredEvents = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return events.filter((event) => {
      const matchesCategory =
        selectedCategory === "ALL" || normalizeCategory(event.category) === selectedCategory;
      const matchesCity =
        selectedCity === "ALL" || extractCity(event.venue) === selectedCity;
      const matchesQuery =
        !trimmed ||
        event.title.toLowerCase().includes(trimmed) ||
        event.venue.toLowerCase().includes(trimmed) ||
        (event.description?.toLowerCase().includes(trimmed) ?? false);
      return matchesCategory && matchesCity && matchesQuery;
    });
  }, [events, query, selectedCategory, selectedCity]);

  const groupedByCategory = useMemo(() => {
    const groups: { category: EventCategory; items: EventResponse[] }[] = [];
    for (const category of CATEGORY_LIST) {
      const items = filteredEvents.filter((event) => normalizeCategory(event.category) === category);
      if (items.length > 0) {
        groups.push({ category, items });
      }
    }
    return groups;
  }, [filteredEvents]);

  const featuredEvent = useMemo(() => {
    const upcoming = events.filter((e) => !isPastDate(e.eventDate) && e.availableSeats > 0);
    return (
      upcoming.find((e) => normalizeCategory(e.category) === "CONCERT") ??
      upcoming[0] ??
      events[0] ??
      null
    );
  }, [events]);

  const isFiltered = selectedCategory !== "ALL" || selectedCity !== "ALL" || query.trim() !== "";
  const featuredMeta = featuredEvent ? getCategoryMeta(featuredEvent.category) : null;

  return (
    <div className="space-y-8">
      {/* BookMyShow-style Featured Spotlight Banner */}
      <section
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br px-6 py-9 text-white shadow-lg sm:px-10 sm:py-11 ${
          featuredMeta?.posterGradient ?? "from-rose-600 via-indigo-800 to-slate-950"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                Featured Show
              </span>
              {featuredEvent && featuredMeta && (
                <span className="rounded-full border border-white/25 bg-black/25 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/95">
                  {featuredMeta.tagline}
                </span>
              )}
            </div>

            {featuredEvent ? (
              <>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {featuredEvent.title}
                </h1>
                <p className="text-sm text-white/90 sm:text-base">
                  {featuredEvent.venue} &middot; {formatEventDate(featuredEvent.eventDate)}
                </p>
                {featuredEvent.description && (
                  <p className="max-w-xl text-sm text-white/80 line-clamp-2">
                    {featuredEvent.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href={`/events/${featuredEvent.id}`}
                    className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition-transform hover:scale-[1.02]"
                  >
                    Book now &middot; {formatPrice(featuredEvent.price)}
                  </Link>
                  <span className="rounded-xl bg-black/30 px-3.5 py-2.5 text-xs font-semibold text-white/95 backdrop-blur-sm">
                    {featuredEvent.availableSeats} seats left
                  </span>
                </div>
              </>
            ) : (
              <>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Discover concerts, comedy, sports &amp; live shows
                </h1>
                <p className="text-sm text-white/85 sm:text-base">
                  Hold seats atomically with Redis locks and confirm with PostgreSQL safety.
                </p>
              </>
            )}
          </div>

          <div className="flex w-full max-w-md flex-col gap-2.5">
            <div className="flex gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search shows, artists, venues..."
                className="w-full rounded-xl border border-white/25 bg-black/25 px-4 py-2.5 text-sm text-white placeholder-white/70 outline-none backdrop-blur-sm focus:border-white/60 focus:ring-2 focus:ring-white/25"
              />
              <button
                type="button"
                onClick={loadEvents}
                disabled={loading}
                className="shrink-0 rounded-xl border border-white/25 bg-white/15 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/25 disabled:opacity-60"
              >
                {loading ? "..." : "Refresh"}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-black/25 px-2 py-2 backdrop-blur-sm">
                <p className="text-base font-bold">{events.length}</p>
                <p className="text-white/75">Live Shows</p>
              </div>
              <div className="rounded-xl bg-black/25 px-2 py-2 backdrop-blur-sm">
                <p className="text-base font-bold">{cities.length}</p>
                <p className="text-white/75">Cities</p>
              </div>
              <div className="rounded-xl bg-black/25 px-2 py-2 backdrop-blur-sm">
                <p className="text-base font-bold">
                  {CATEGORY_LIST.filter((c) => categoryCounts[c] > 0).length}
                </p>
                <p className="text-white/75">Categories</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Pills + City Selector */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategory === "ALL"
                ? "bg-rose-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            All ({events.length})
          </button>

          {CATEGORY_LIST.filter((cat) => categoryCounts[cat] > 0).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? "bg-rose-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {CATEGORY_META[cat].pluralLabel} ({categoryCounts[cat]})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="city-filter" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            City:
          </label>
          <select
            id="city-filter"
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-rose-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="ALL">All Cities</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="font-semibold">Unable to load events</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isFiltered ? "No shows match your filters" : "No events published yet"}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isFiltered
              ? "Try switching categories, cities, or clearing your search."
              : "Once an admin creates an event, it will appear here immediately."}
          </p>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCategory("ALL");
                setSelectedCity("ALL");
              }}
              className="mt-4 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : isFiltered ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {selectedCategory === "ALL" ? "Matching Events" : CATEGORY_META[selectedCategory].pluralLabel}
              <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
                ({filteredEvents.length})
              </span>
            </h2>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCategory("ALL");
                setSelectedCity("ALL");
              }}
              className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
            >
              Clear filters
            </button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-10">
          {groupedByCategory.map(({ category, items }) => (
            <section key={category} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {CATEGORY_META[category].pluralLabel}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  See all ({items.length}) &rsaquo;
                </button>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
