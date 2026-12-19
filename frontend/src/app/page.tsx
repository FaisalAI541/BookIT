"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSavedShows } from "@/components/SavedShows";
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

function subscribeToFilters(update: () => void) {
  window.addEventListener("bookit:filters", update);
  window.addEventListener("popstate", update);
  return () => {
    window.removeEventListener("bookit:filters", update);
    window.removeEventListener("popstate", update);
  };
}

export default function HomePage() {
  return (
    <Suspense fallback={<p role="status">Loading events…</p>}>
      <Catalog />
    </Suspense>
  );
}

function Catalog() {
  const [events, setEvents] = useState<EventResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const routeParams = useSearchParams();
  const search = useSyncExternalStore(
    subscribeToFilters,
    () => window.location.search,
    () => routeParams.toString(),
  );
  const params = new URLSearchParams(search);
  const query = params.get("q") ?? "";
  const category = params.get("category") as EventCategory;
  const selectedCategory = CATEGORY_LIST.includes(category) ? category : "ALL";
  const selectedCity = params.get("city") || "ALL";
  const savedOnly = params.get("saved") === "1";
  const availableOnly = params.get("available") === "1";
  const sortParam = params.get("sort");
  const sort = sortParam === "price" || sortParam === "date" ? sortParam : "grouped";
  const saved = useSavedShows();
  const catalogQuery = params.toString();

  function updateFilters(changes: Record<string, string | null>) {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event("bookit:filters"));
  }

  function resetFilters() {
    updateFilters({ q: null, category: null, city: null, saved: null, available: null, sort: null });
  }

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

  const matches = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return events.filter((event) => {
      if (savedOnly && !saved.has(event.id)) return false;
      if (availableOnly && (event.availableSeats <= 0 || isPastDate(event.eventDate))) return false;
      const matchesCity = selectedCity === "ALL" || extractCity(event.venue) === selectedCity;
      const matchesQuery =
        !trimmed ||
        event.title.toLowerCase().includes(trimmed) ||
        event.venue.toLowerCase().includes(trimmed) ||
        (event.description?.toLowerCase().includes(trimmed) ?? false);
      return matchesCity && matchesQuery;
    });
  }, [events, query, selectedCity, saved, savedOnly, availableOnly]);

  const categoryCounts = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      CONCERT: 0,
      COMEDY: 0,
      SPORTS: 0,
      THEATRE: 0,
      TECH: 0,
      OTHER: 0,
    };
    for (const event of matches) {
      counts[normalizeCategory(event.category)] += 1;
    }
    return counts;
  }, [matches]);

  const filteredEvents = useMemo(() => {
    const results = matches.filter(
      (event) => selectedCategory === "ALL" || normalizeCategory(event.category) === selectedCategory,
    );
    if (sort === "price") results.sort((a, b) => a.price - b.price);
    if (sort === "date") results.sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate));
    return results;
  }, [matches, selectedCategory, sort]);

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
    return upcoming.find((e) => normalizeCategory(e.category) === "CONCERT") ?? upcoming[0] ?? null;
  }, [events]);

  const isFiltered =
    savedOnly ||
    availableOnly ||
    sort !== "grouped" ||
    selectedCategory !== "ALL" ||
    selectedCity !== "ALL" ||
    query.trim() !== "";
  const featuredPoster = featuredEvent
    ? getEventPosterImage(featuredEvent.title, featuredEvent.category)
    : "/images/concert-arena.jpg";
  const featuredMeta = featuredEvent ? getCategoryMeta(featuredEvent.category) : null;

  return (
    <div className="space-y-6">
      {!isFiltered && featuredEvent && (
        <section className="relative overflow-hidden rounded-2xl bg-slate-900 text-white shadow-md">
          <Image
            fill
            sizes=" (max-width: 1152px) 100vw, 1104px"
            src={featuredPoster}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/50 to-transparent"
          />

          <div className="relative z-10 flex flex-col justify-between gap-4 px-6 py-7 sm:items-start sm:px-10 sm:py-10">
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

              <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
                {featuredEvent.title}
              </h1>
              <p className="text-xs text-white/85 sm:text-sm">
                {featuredEvent.venue} &middot; {formatEventDate(featuredEvent.eventDate)}
              </p>
            </div>

            <Link
              href={`/events/${featuredEvent.id}`}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow transition-colors hover:bg-rose-500"
            >
              Book tickets &middot; {formatPrice(featuredEvent.price)}
            </Link>
          </div>
        </section>
      )}

      <section aria-label="Find events" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">Browse events</h2>
          <Link href="/community" className="text-sm font-semibold text-rose-700 hover:underline dark:text-rose-300">
            Community tech events →
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search events"
            placeholder="Search shows, artists or venues"
            value={query}
            onChange={(e) => updateFilters({ q: e.target.value })}
            className="catalog-field min-w-0 basis-full sm:flex-1"
          />
          <select
            aria-label="Filter by city"
            className="catalog-field flex-1 sm:flex-none"
            value={selectedCity}
            onChange={(e) => updateFilters({ city: e.target.value === "ALL" ? null : e.target.value })}
          >
            <option value="ALL">All cities</option>
            {selectedCity !== "ALL" && !cities.includes(selectedCity) && <option>{selectedCity}</option>}
            {cities.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
          <select
            aria-label="Sort events"
            className="catalog-field flex-1 sm:flex-none"
            value={sort}
            onChange={(e) => updateFilters({ sort: e.target.value === "grouped" ? null : e.target.value })}
          >
            <option value="grouped">Recommended</option>
            <option value="date">Earliest first</option>
            <option value="price">Lowest price</option>
          </select>
          <button
            className="catalog-field"
            aria-pressed={savedOnly}
            onClick={() => updateFilters({ saved: savedOnly ? null : "1" })}
          >
            ♥ Saved ({events.filter((event) => saved.has(event.id)).length})
          </button>
          <label className="flex min-h-11 items-center gap-2 px-1 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-rose-600"
              checked={availableOnly}
              onChange={(e) => updateFilters({ available: e.target.checked ? "1" : null })}
            />
            Available only
          </label>
          <button
            aria-label="Refresh events"
            className="catalog-field"
            disabled={loading}
            onClick={loadEvents}
          >
            ↻
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(["ALL", ...CATEGORY_LIST] as CategoryFilter[]).map((cat) => (
            <button
              key={cat}
              aria-pressed={selectedCategory === cat}
              onClick={() => updateFilters({ category: cat === "ALL" ? null : cat })}
              className="shrink-0 rounded-full border border-slate-300 px-4 py-2 text-sm font-medium hover:border-rose-500 aria-pressed:border-transparent aria-pressed:bg-rose-600 aria-pressed:text-white dark:border-slate-700"
            >
              {cat === "ALL" ? "All shows" : CATEGORY_META[cat].pluralLabel}
              <span className="ml-2 text-xs opacity-80">
                {cat === "ALL" ? matches.length : categoryCounts[cat]}
              </span>
            </button>
          ))}
        </div>
        {savedOnly && (
          <p className="text-sm">Saved in this browser. Use the heart on a show to save it.</p>
        )}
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
              <div className="aspect-[4/5] animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : error && !events.length ? null : filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isFiltered ? "No shows match your filters" : "No events published yet"}
          </h2>
          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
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
              {selectedCategory === "ALL"
                ? "Matching Shows"
                : CATEGORY_META[selectedCategory].pluralLabel}
              <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
                ({filteredEvents.length})
              </span>
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
            >
              Clear filters
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} catalogQuery={catalogQuery} />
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
                  onClick={() => {
                    updateFilters({ category });
                    window.scrollTo(0, 0);
                  }}
                  className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  See all ({items.length}) &rsaquo;
                </button>
              </div>
              <div className="grid snap-x snap-mandatory auto-cols-[44%] grid-flow-col gap-4 overflow-x-auto py-1 sm:auto-cols-[30%] lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible [&>article]:snap-start">
                {items.map((event) => (
                  <EventCard key={event.id} event={event} catalogQuery={catalogQuery} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
