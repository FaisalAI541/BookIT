"use client";

import { Recommendations } from "./Recommendations";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {  useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSavedShows } from "@/components/SavedShows";
import { bookmarkIds, catalogCards, nearbyCity, releaseId } from "@/lib/cinema";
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

export function Catalog({ live }: { live: React.ReactNode }) {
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
    setLocationStatus("");
    updateFilters({ q: null, category: null, city: null, saved: null, available: null, sort: null, day: null });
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

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const bookmarks = useMemo(() => bookmarkIds(events), [events]);
  const [locationStatus, setLocationStatus] = useState("");
  const day = params.get("day") || "";

  function locate() {
    const fallback = "Choose your city manually below.";
    if (!navigator.geolocation) return setLocationStatus(fallback);
    setLocationStatus("Finding nearby shows…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const city = nearbyCity(cities, coords.latitude, coords.longitude);
      if (city) updateFilters({ city });
      setLocationStatus(city ? "Showing events near " + city : "No supported city nearby. " + fallback);
    }, () => setLocationStatus(fallback), { timeout: 8000 });
  }

  const matches = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return catalogCards(events.filter((event) => {
      if (day && !event.eventDate.startsWith(day)) return false;
      if (savedOnly && !saved.has(bookmarks.get(releaseId(event))!)) return false;
      if (availableOnly && (event.availableSeats <= 0 || isPastDate(event.eventDate))) return false;
      const matchesCity = selectedCity === "ALL" || extractCity(event.venue) === selectedCity;
      const matchesQuery =
        !trimmed ||
        event.title.toLowerCase().includes(trimmed) ||
        event.venue.toLowerCase().includes(trimmed) ||
        event.screening?.starring?.toLowerCase().includes(trimmed) ||
        (event.description?.toLowerCase().includes(trimmed) ?? false);
      return matchesCity && matchesQuery;
    }), now);
  }, [events, now, bookmarks, day, query, selectedCity, saved, savedOnly, availableOnly]);

  const categoryCounts = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      CONCERT: 0,
      COMEDY: 0,
      SPORTS: 0,
      MOVIE: 0,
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
    !!day ||
    savedOnly ||
    availableOnly ||
    sort !== "grouped" ||
    selectedCategory !== "ALL" ||
    selectedCity !== "ALL" ||
    query.trim() !== "";
  const featuredPoster = featuredEvent
    ? getEventPosterImage(featuredEvent.title, featuredEvent.category)
    : "/images/concert-arena.webp";
  const featuredMeta = featuredEvent ? getCategoryMeta(featuredEvent.category) : null;

  return (
    <div className="space-y-8">
      {!isFiltered && <div className="discovery-grid">
        <section className="feature-panel">
          <Image unoptimized fill loading="eager" src={featuredPoster} alt="" className="object-cover object-[center_38%]" />
          <div className="feature-copy">
            <p className="feature-kicker">{featuredMeta?.label ?? "Live events"} · BookIt spotlight</p>
            <h1>{featuredEvent?.title ?? "Discover live events"}</h1>
            {featuredEvent && <>
              <p className="text-sm text-white/90">{featuredEvent.venue} · {formatEventDate(featuredEvent.eventDate)}</p>
              <Link className="feature-action" href={`/${featuredEvent.screening ? "movies" : "events"}/${featuredEvent.id}`}>Book tickets · From {formatPrice(featuredEvent.price)} <span>↗</span></Link>
            </>}
          </div>
        </section>
        {live}
      </div>}

      <section aria-label="Find events" className="filter-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-3xl font-black tracking-tight">Find your next show</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button className="catalog-field text-sm font-semibold" disabled={loading} onClick={locate}>◎ Near me</button>
            <label className="catalog-field text-sm">Date <input aria-label="Event date" type="date" value={day} onChange={e => updateFilters({ day: e.target.value || null })} /></label>
          </div>
          <span className="basis-full text-xs empty:hidden" role="status">{locationStatus}</span>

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
            onChange={(e) => { setLocationStatus(""); updateFilters({ city: e.target.value === "ALL" ? null : e.target.value }); }}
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
              <EventCard key={event.id} event={event} bookmark={bookmarks.get(releaseId(event))} catalogQuery={catalogQuery} />
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-8">
          <Recommendations />
          {groupedByCategory.map(({ category, items }) => (
            <section key={category} className="space-y-3">
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                {CATEGORY_META[category].pluralLabel}
              </h2>
              <div className="grid snap-x snap-mandatory auto-cols-[44%] grid-flow-col gap-4 overflow-x-auto py-1 sm:auto-cols-[30%] lg:grid-flow-row lg:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] lg:overflow-visible [&>article]:snap-start">
                {items.map((event) => (
                  <EventCard key={event.id} event={event} bookmark={bookmarks.get(releaseId(event))} catalogQuery={catalogQuery} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
