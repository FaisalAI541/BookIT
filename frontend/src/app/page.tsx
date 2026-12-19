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
  getEventPosterImage,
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
  const featuredPoster = featuredEvent
    ? getEventPosterImage(featuredEvent.title, featuredEvent.category)
    : "/images/concert-arena.jpg";
  const featuredMeta = featuredEvent ? getCategoryMeta(featuredEvent.category) : null;

  return (
    <div className="space-y-6">
      {/* Sleek cinematic spotlight banner */}
      <section className="relative overflow-hidden rounded-2xl bg-slate-900 text-white shadow-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={featuredPoster}
          alt={featuredEvent?.title ?? "Featured live show"}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/25"
        />

        <div className="relative z-10 flex flex-col justify-between gap-4 px-6 py-7 sm:flex-row sm:items-end sm:px-8 sm:py-8">
          <div className="max-w-xl space-y-2">
            <div className="flex items-center gap-2">
              <span className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Spotlight
              </span>
              {featuredMeta && (
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  {featuredMeta.pluralLabel}
                </span>
              )}
            </div>

            {featuredEvent ? (
              <>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {featuredEvent.title}
                </h1>
                <p className="text-xs text-white/85 sm:text-sm">
                  {featuredEvent.venue} &middot; {formatEventDate(featuredEvent.eventDate)}
                </p>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Concerts, comedy, sports &amp; live shows
                </h1>
                <p className="text-xs text-white/85 sm:text-sm">
                  Hold seats in real time and book instantly.
                </p>
              </>
            )}
          </div>

          {featuredEvent && (
            <Link
              href={`/events/${featuredEvent.id}`}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow transition-colors hover:bg-rose-500"
            >
              Book tickets &middot; {formatPrice(featuredEvent.price)}
            </Link>
          )}
        </div>
      </section>

      {/* Compact single-bar filter row: categories + search + city */}
      <section className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategory === "ALL"
                ? "bg-rose-600 text-white"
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
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? "bg-rose-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {CATEGORY_META[cat].pluralLabel} ({categoryCounts[cat]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shows or venues..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-800 outline-none focus:border-rose-500 sm:w-52 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
          <select
            aria-label="Filter by city"
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-rose-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="ALL">All Cities</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadEvents}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {loading ? "..." : "Refresh"}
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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="space-y-2">
              <div className="aspect-[2/3] animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isFiltered ? "No shows match your filters" : "No events published yet"}
          </h2>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCategory("ALL");
                setSelectedCity("ALL");
              }}
              className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : isFiltered ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {selectedCategory === "ALL" ? "Matching Shows" : CATEGORY_META[selectedCategory].pluralLabel}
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
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-8">
          {groupedByCategory.map(({ category, items }) => (
            <section key={category} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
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
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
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
