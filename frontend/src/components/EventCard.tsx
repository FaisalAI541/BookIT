import Link from "next/link";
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

  return (
    <Link
      href={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
    >
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {formatEventDate(event.eventDate)}
          </span>
          {past ? (
            <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              Past
            </span>
          ) : soldOut ? (
            <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              Sold out
            </span>
          ) : fillingFast ? (
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              Filling fast
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Available
            </span>
          )}
        </div>

        <h2 className="text-lg font-semibold text-slate-900 transition-colors group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
          {event.title}
        </h2>
        <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">
          {event.venue}
        </p>
        {event.description && (
          <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
            {event.description}
          </p>
        )}

        <div className="mt-auto pt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {event.availableSeats} of {event.totalSeats} seats left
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
                    : "bg-indigo-600"
              }`}
              style={{ width: `${percentAvailable}%` }}
            />
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
            <div>
              <span className="text-lg font-bold text-slate-900 dark:text-white">
                {formatPrice(event.price)}
              </span>
              <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">/ seat</span>
            </div>
            <span className="text-sm font-semibold text-indigo-600 transition-transform group-hover:translate-x-0.5 dark:text-indigo-400">
              View &amp; book &rarr;
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
