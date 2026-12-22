"use client";

import { seatBand } from "@/lib/venue";
import { formatPrice, seatLabel, rowLabel, seatsPerRow } from "@/lib/format";
import type { SeatMap } from "@/lib/types";

const states = {
  Available: "text-emerald-700 dark:text-emerald-300",
  Selected: "text-indigo-600 dark:text-indigo-400",
  Held: "text-amber-700 dark:text-amber-400",
  Unavailable: "text-slate-400 dark:text-slate-600",
};

function Chair({ status }: { status: keyof typeof states }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 38" className="h-full w-full" fill="currentColor" stroke="currentColor" strokeWidth="1.5">
      <rect x="6" y="2" width="28" height="28" rx="7"
        fillOpacity={status === "Available" ? 0.06 : status === "Held" ? 0.18 : 1} />
      <path d="M2 19a2.5 2.5 0 0 1 5 0v8h26v-8a2.5 2.5 0 0 1 5 0v11q0 5-5 5H7q-5 0-5-5Z" />
      <path d="M8 27h24" stroke="white" strokeOpacity=".45" />
      {status === "Unavailable" && <path d="m16 10 8 8m0-8-8 8" stroke="white" strokeLinecap="round" />}
    </svg>
  );
}

export function SeatPicker({ front, map, selected, disabled, signedIn, onChange }: {
  front: "screen" | "stage"; map: SeatMap; selected: number[]; disabled: boolean; signedIn: boolean; onChange: (numbers: number[]) => void;
}) {
  const rows = Math.ceil(map.totalSeats / seatsPerRow);
  const held = new Set(map.held);
  const booked = new Set(map.booked);
  return (
    <section id="seats" aria-label="Seat selection" className="scroll-mt-32 lg:scroll-mt-24">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">Choose your seats</h2>
        <span aria-live="polite" className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200">
          {selected.length} / 10
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        {!signedIn ? "Log in to select up to 10 seats." : selected.length === 10 ? "Limit reached. Deselect a seat to change your choice." : `Select up to 10 seats. Row A is closest to the ${front}.`}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-x-2 gap-y-2 text-[10px] sm:gap-x-4 sm:text-xs font-medium">
        {Object.entries(states).map(([status, color]) => (
          <span key={status} className="inline-flex items-center gap-1 sm:gap-1.5">
            <span className={`size-4 ${color}`}><Chair status={status as keyof typeof states} /></span>
            {status}
          </span>
        ))}
      </div>
      <div className="relative mx-auto mt-8 mb-4 h-14 w-4/5 max-w-md text-center">
        <div className="absolute inset-0 rounded-[50%_50%_0_0/40%_40%_0_0] border-t-[3px] border-indigo-500 bg-gradient-to-b from-indigo-400/20 to-transparent dark:border-indigo-300 dark:shadow-[0_-5px_18px_-8px_#818cf8]" />
        <span className="relative top-3 text-[10px] font-bold tracking-[.32em] text-indigo-800 dark:text-indigo-200">{front.toUpperCase()}</span>
      </div>
      <div className="-mx-2 max-w-[34rem] sm:mx-auto">
        {Array.from({ length: rows }, (_, row) => {
          const band = seatBand(map, row * seatsPerRow + 1);
          const label = band && `${band.tier} · ${formatPrice(band.paise / 100)}`;
          return <div key={row}>
          {band?.first === row * seatsPerRow + 1 && (
            <div className="mb-2 mt-5 flex items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="h-px flex-1 bg-current opacity-20" />{label}<span className="h-px flex-1 bg-current opacity-20" />
            </div>
          )}
          <div className={`grid grid-cols-[1.4rem_repeat(4,1fr)_minmax(.75rem,.8fr)_repeat(4,1fr)_1.4rem] items-center text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 ${row && row % 5 === 0 ? "mt-5" : ""}`}>
            <span>{rowLabel(row)}</span>
            {Array.from({ length: Math.min(seatsPerRow, map.totalSeats - row * seatsPerRow) }, (_, col) => {
              const n = row * seatsPerRow + col + 1;
              const chosen = selected.includes(n);
              const status = chosen ? "Selected" : held.has(n) ? "Held" : n > map.availableThrough || booked.has(n) ? "Unavailable" : "Available";
              return (
                <button key={n} type="button" aria-label={`${seatLabel(n)}, ${status}, ${label ?? ""}`} aria-pressed={chosen}
                  disabled={disabled || (!chosen && (status !== "Available" || selected.length >= 10))}
                  onClick={() => onChange(chosen ? selected.filter(id => id !== n) : [...selected, n].sort((a, b) => a - b))}
                  className={`group grid h-10 scroll-mt-32 scroll-mb-28 place-items-center rounded-lg sm:h-12 ${col === 4 ? "col-start-7" : ""} ${states[status]}`}>
                  <span className="relative block aspect-[40/38] w-[90%] max-w-10 motion-safe:transition-transform group-enabled:group-hover:-translate-y-0.5">
                    <Chair status={status} />
                    {status !== "Unavailable" && (
                      <span className={`absolute inset-x-0 top-[38%] -translate-y-1/2 text-[10px] font-bold sm:text-xs ${chosen ? "text-white dark:text-slate-950" : ""}`}>
                        {col + 1}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            <span aria-hidden="true" className="col-start-11">{rowLabel(row)}</span>
          </div>
          </div>;
        })}
      </div>
    </section>
  );
}
