import { SaveButton } from "./SavedShows";
import Image from "next/image";
import Link from "next/link";
import { extractCity, getCategoryMeta, getEventPosterImage } from "@/lib/categories";
import { formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import type { EventResponse } from "@/lib/types";

export function EventCard({ event, catalogQuery, bookmark }: { bookmark?: number; event: EventResponse; catalogQuery: string }) {
  const past = isPastDate(event.eventDate);
  const soldOut = !past && event.availableSeats <= 0;
  const percentAvailable =
    event.totalSeats > 0
      ? Math.max(0, Math.min(100, Math.round((event.availableSeats / event.totalSeats) * 100)))
      : 0;
  const fillingFast = !past && !soldOut && percentAvailable <= 25;
  const meta = getCategoryMeta(event.category);
  const city = extractCity(event.venue);
  const posterSrc = getEventPosterImage(event.title, event.category);

  return (
    <article className="show-card relative min-w-0">
      <Link href={{ pathname: `/${event.screening ? "movies" : "events"}/${event.id}`, query: catalogQuery ? { browse: catalogQuery } : {} }} className="group flex flex-col">
        {/* Sleek 4:5 BookMyShow-style poster image */}
        <div className="relative aspect-[4/5] w-full overflow-hidden rounded-t-2xl bg-slate-900 shadow-sm ring-1 ring-slate-200/70 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md dark:ring-slate-800">
          <Image unoptimized
            fill
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 210px"
            src={posterSrc}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />

          {/* Subtle bottom scrim for crisp date strip */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
          />

          {/* Status badge (only when notable) */}
          {(past || soldOut || fillingFast) && (
            <span
              className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow ${
                past
                  ? "bg-black/70 text-slate-200"
                  : soldOut
                    ? "bg-rose-600 text-white"
                    : "bg-amber-400 text-slate-950"
              }`}
            >
              {past ? "Past" : soldOut ? "Sold Out" : "Filling Fast"}
            </span>
          )}

          {/* Date strip pinned inside bottom of poster */}
          <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2 text-[11px] font-medium text-white/95">
            <span className="leading-snug">{event.screening ? "See cinemas & showtimes" : formatEventDate(event.eventDate)}</span>
          </div>
        </div>

        {/* Minimal, non-bulky text below poster */}
        <div className="space-y-1 px-3.5 pt-3 pb-4">
          <h3 className="line-clamp-2 text-base font-semibold text-slate-900 transition-colors group-hover:text-rose-600 dark:text-white dark:group-hover:text-rose-400">
            {event.title}
          </h3>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {meta.label} &middot; {city}
          </p>
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {event.screening && "From "}{formatPrice(event.price)}
          </p>
        </div>
      </Link>
      <SaveButton id={bookmark ?? event.id} title={event.title} />
    </article>
  );
}
