"use client";

import { useState } from "react";
import { seatLabel, rowLabel, seatsPerRow } from "@/lib/format";
import type { SeatMap } from "@/lib/types";

const rowsPerSection = 6;

export function SeatPicker({ map, selected, disabled, onChange }: {
  map: SeatMap; selected: number[]; disabled: boolean; onChange: (numbers: number[]) => void;
}) {
  const [section, setSection] = useState(0);
  const rows = Math.ceil(map.totalSeats / seatsPerRow);
  const firstRow = section * rowsPerSection;
  return (
    <section aria-label="Seat selection" className="space-y-4">
      <h2 className="text-xl font-bold">Choose your seats</h2>
      <p className="text-sm">Pick up to 10 seats. Rows run from the front of the venue.</p>
      <div className="rounded-t-full border-t-4 border-indigo-400 bg-indigo-100 py-1 text-center text-xs font-semibold text-indigo-900">Front of venue</div>
      <div className="space-y-2">
        {Array.from({ length: Math.min(rowsPerSection, rows - firstRow) }, (_, offset) => {
          const row = firstRow + offset;
          return <div key={row} className="grid grid-cols-[1.5rem_repeat(8,minmax(0,1fr))] items-center gap-1">
            <span className="text-xs font-bold">{rowLabel(row)}</span>
            {Array.from({ length: Math.min(seatsPerRow, map.totalSeats - row * seatsPerRow) }, (_, col) => {
              const n = row * seatsPerRow + col + 1;
              const chosen = selected.includes(n);
              const held = map.held.includes(n);
              const unavailable = n > map.availableThrough || map.booked.includes(n);
              const status = chosen ? "Selected" : held ? "Held" : unavailable ? "Unavailable" : "Available";
              return <button key={n} type="button" aria-label={`${seatLabel(n)}, ${status}`} aria-pressed={chosen}
                disabled={disabled || !chosen && (held || unavailable || selected.length >= 10)}
                onClick={() => onChange(chosen ? selected.filter(id => id !== n) : [...selected, n].sort((a, b) => a - b))}
                className={`h-9 rounded-md border text-xs font-semibold ${chosen ? "bg-indigo-600 text-white" : held ? "border-amber-400 bg-amber-100 text-amber-900" : unavailable ? "border-transparent bg-slate-200 text-slate-500 dark:bg-slate-800" : "border-emerald-500 text-emerald-800 dark:text-emerald-300"}`}>
                {col + 1}
              </button>;
            })}
          </div>;
        })}
      </div>
      {rows > rowsPerSection && <div className="flex items-center justify-between text-sm">
        <button disabled={!section} onClick={() => setSection(section - 1)} className="p-2 disabled:opacity-35">← Previous</button>
        <span>Rows {rowLabel(firstRow)}–{rowLabel(Math.min(firstRow + rowsPerSection, rows) - 1)}</span>
        <button disabled={firstRow + rowsPerSection >= rows} onClick={() => setSection(section + 1)} className="p-2 disabled:opacity-35">Next →</button>
      </div>}
      <p className="flex flex-wrap gap-3 text-xs"><span className="text-emerald-700 dark:text-emerald-300">□ Available</span><span className="text-indigo-700 dark:text-indigo-300">■ Selected</span><span className="text-amber-700 dark:text-amber-300">■ Held</span><span>▪ Unavailable</span></p>
    </section>
  );
}
