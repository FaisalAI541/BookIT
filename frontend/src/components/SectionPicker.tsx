"use client";

import { BowlPicker } from "./BowlPicker";
import { formatPrice } from "@/lib/format";
import { seatBand, sectionInventory, type SectionLayout } from "@/lib/venue";
import type { SeatMap } from "@/lib/types";

const wing = "M105 33 C-24 82 -24 218 105 267 L145 237 C76 218 77 108 124 76 Z";
const pit = "M136 81 H304 Q330 94 336 133 H104 Q110 94 136 81 Z";
const floor = "M104 141 H336 Q340 219 278 233 H162 Q100 219 104 141 Z";

export function SectionPicker({ layout, title, price, map, selected, disabled, signedIn, onChange }: {
  layout: SectionLayout; title: string; price: number; map: SeatMap; selected: number[];
  disabled: boolean; signedIn: boolean; onChange: (numbers: number[]) => void;
}) {
  if (layout === "stadium" || layout === "concert") {
    return <BowlPicker {...{layout, title, price, map, selected, disabled, signedIn, onChange}} />;
  }
  const inventory = sectionInventory(layout, map);
  const single = layout === "admission";
  const active = selected.length ? (selected[0] - 1) % inventory.length : -1;
  const current = inventory[active];
  const max = current?.numbers.length ?? 0;
  const paths = [pit, wing, floor, wing];
  const positions = [[220, 106], [53, 150], [220, 183], [53, 150]];
  const heading = single ? "General admission" : "Choose a zone";

  return (
    <section id="seats" aria-label="Ticket selection" className="scroll-mt-32 lg:scroll-mt-24">
      <h2 className="text-xl font-bold tracking-tight">{heading}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        {!signedIn ? "Log in to select tickets." : "Up to 10 tickets per booking."}
        {!single && " Choose one section for your group."}
      </p>
      {!single && (
        <figure className="my-5 rounded-2xl bg-slate-50 p-2 dark:bg-slate-950/50">
          <svg viewBox="0 0 440 300" className="mx-auto w-full max-w-lg text-sm font-bold" aria-label="Stage and audience zones">
            <rect x="131" y="20" width="178" height="43" rx="8" fill="#334155" />
            <path d="M138 61H302" stroke="#a5b4fc" strokeWidth="4" />
            <text x="220" y="46" fill="white" textAnchor="middle" letterSpacing="4">STAGE</text>

            {inventory.map(({ name, available, numbers }, i) => {
              const chosen = active === i;
              const locked = disabled || !available || available < selected.length;
              const [x, y] = positions[i];
              const band = seatBand(map, i + 1);
              const rate = band ? `${band.tier} · ${formatPrice(band.paise / 100)}` : formatPrice(price);
              const flip = i === 1 ? "translate(440 0) scale(-1 1)" : undefined;
              function choose() {
                if (!locked && !chosen) onChange(numbers.slice(0, selected.length || 1));
              }
              return (
                <g key={name} role="button" tabIndex={locked ? -1 : 0} aria-disabled={locked}
                  aria-label={`${name}, ${available} available · ${rate}`} aria-pressed={chosen}
                  onClick={choose} onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); }
                  }}
                  className={!disabled && locked ? "opacity-50" : locked ? "" : "cursor-pointer hover:brightness-110"}>
                  <path d={paths[i]} transform={flip} strokeWidth="2"
                    className={chosen ? "fill-indigo-600 stroke-indigo-400" : available ? "fill-teal-100 stroke-teal-500 dark:fill-teal-950" : "fill-slate-200 stroke-slate-400 dark:fill-slate-800"} />
                  <text textAnchor="middle" transform={`translate(${i === 1 ? 440 - x : x} ${y}) rotate(${i === 1 ? 90 : i === 3 ? -90 : 0})`}
                    className={chosen ? "fill-white" : "fill-slate-800 dark:fill-slate-100"}>
                    <tspan x="0" y="-2">{name}</tspan>
                    <tspan x="0" y="15" className="text-xs font-medium">{available ? available + " left" : "Sold out"}</tspan>
                  </text>
                </g>
              );
            })}
          </svg>
          <figcaption className="pb-2 text-center text-xs text-slate-500 dark:text-slate-400">{inventory.map(({name}, i) => {
            const band = seatBand(map, i + 1);
            return band && <span key={name} className="inline-block px-2 py-1">{name} · {band.tier} {formatPrice(band.paise / 100)}</span>;
          })}</figcaption>
        </figure>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <div aria-live="polite">
          <p className="font-semibold">{current?.name ?? (single ? "Tickets" : "Select a zone")}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{selected.length} of 10 tickets</p>
        </div>
        <div className="flex items-center gap-4 text-lg font-bold">
          <button type="button" aria-label="Remove ticket" disabled={disabled || !selected.length}
            onClick={() => onChange(selected.slice(0, -1))}
            className="size-10 rounded-full border border-slate-400 disabled:opacity-35">−</button>
          {selected.length}
          <button type="button" aria-label="Add ticket" disabled={disabled || (single ? selected.length >= inventory[0].numbers.length : selected.length >= max)}
            onClick={() => onChange((current ?? inventory[0]).numbers.slice(0, selected.length + 1))}
            className="size-10 rounded-full bg-indigo-600 text-white disabled:opacity-35">+</button>
        </div>
      </div>
    </section>
  );
}
