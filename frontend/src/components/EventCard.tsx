import Link from "next/link";
import { extractCity, getCategoryMeta, getPosterMonogram } from "@/lib/categories";
import { formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import type { EventResponse } from "@/lib/types";

export function EventCard({ event }: { event: EventResponse }) {
  const past = isPastDate(event.eventDate);
  const soldOut = !past && event.availableSeats <= 0;
  const percentAvailable =
    event.totalSeats > 0
      ? Math.max(0, Math.min(100, Math.round((event.availableSeats / event.totalSeats) * 100)))
      : 0;
  const fillingFast = !past && !soldOut && percentAvailable <= 25;
  const meta = getCategoryMeta(event.category);
  const city = extractCity(event.venue);
  const monogram = getPosterMonogram(event.title);

  return (
    <Link
      href={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-rose-300 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-rose-700"
    >
      {/* BookMyShow-style vertical poster header */}
      <div
        className={`relative flex aspect-[4/3] flex-col justify-between overflow-hidden bg-gradient-to-br p-4 text-white ${meta.posterGradient}`}
      >
        {/* Decorative ambient glow + watermark monogram */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full blur-2xl ${meta.accentGlow}`}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-3 right-3 select-none text-7xl font-black tracking-tighter text-white/10 transition-transform duration-300 group-hover:scale-110"
        >
          {monogram}
        </span>

        <div className="relative z-10 flex items-start justify-between gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm ${meta.badgeClass}`}
          >
            {meta.tagline}
          </span>

          {past ? (
            <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-200 backdrop-blur-sm">
              Past
            </span>
          ) : soldOut ? (
            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
              Sold Out
            </span>
          ) : fillingFast ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950 shadow-sm">
              Filling Fast
            </span>
          ) : null}
        </div>

        <div className="relative z-10">
          <p className="line-clamp-2 text-lg font-extrabold leading-tight tracking-tight drop-shadow-sm">
            {event.title}
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white/95 backdrop-blur-sm">
            <span>{formatEventDate(event.eventDate)}</span>
          </div>
        </div>
      </div>

      {/* Card metadata */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className="truncate">{event.venue}</span>
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {city}
          </span>
        </div>

        {event.description && (
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {event.description}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {event.availableSeats} / {event.totalSeats} seats left
            </span>
            <span>{percentAvailable}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                past || soldOut
                  ? "bg-slate-400 dark:bg-slate-600"
                  : fillingFast
                    ? "bg-amber-500"
                    : "bg-rose-600"
              }`}
              style={{ width: `${percentAvailable}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
            <div>
              <span className="text-base font-bold text-slate-900 dark:text-white">
                {formatPrice(event.price)}
              </span>
              <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400">onwards</span>
            </div>
            <span className="text-xs font-semibold text-rose-600 transition-transform group-hover:translate-x-0.5 dark:text-rose-400">
              Book &rarr;
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
