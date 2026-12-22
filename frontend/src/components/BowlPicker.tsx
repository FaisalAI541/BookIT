"use client";

import { useMemo, useRef, useState } from "react";
import { bestGroup, blockInventory, sectionInventory, type Bowl } from "@/lib/venue";
import { seatBand, ticketSubtotal } from "@/lib/venue";
import { formatPrice, rowLabel } from "@/lib/format";
import type { SeatMap } from "@/lib/types";
import { Venue3D } from "./Venue3D";
import { seatPositions, zoneColor } from "@/lib/bowlGeometry";
import { VenueMap } from "./VenueMap";

export function BowlPicker({ layout, title, price, map, selected, signedIn, disabled, onChange }: {
  layout: Bowl; title: string; price: number; map: SeatMap; selected: number[];
  signedIn: boolean; disabled: boolean; onChange: (numbers: number[]) => void;
}) {
  const [threeD, setThreeD] = useState(false);
  const [previewId, preview] = useState<number | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const venue = useRef<HTMLElement>(null);
  function switchView(next: boolean) {
    setThreeD(next);
    requestAnimationFrame(() => {
      const element=venue.current;
      if (element && element.getBoundingClientRect().top < 60) element.scrollIntoView({block:"start"});
    });
  }
  function openBlock(code: number | null) {
    setActive(code);
    requestAnimationFrame(() => controls.current?.scrollIntoView({ block: "nearest" }));
  }
  const [active, setActive] = useState<number | null>(null);
  const [count, setCount] = useState(2);
  const [filter, setFilter] = useState(-1);
  const blocks = useMemo(() => blockInventory(layout, map), [layout, map]);
  const zones = useMemo(() => sectionInventory(layout, map), [layout, map]);
  const block = blocks.find(b => b.code === active);
  const rowWidth = block?.plan.width ?? 10;
  const dense = blocks[0]?.plan.width > 10;
  const positions = block ? seatPositions(layout,block) : [];
  const focus = positions.find(p=>p.id===previewId) ?? positions.find(p=>selected.includes(p.id)) ?? positions[0];
  const standing = active === 0 || active === 2 ? zones[active] : undefined;
  const candidates = block ? [block] : blocks.filter(b => filter === -1 || b.section === filter);
  const best = standing ? undefined : bestGroup(candidates, count);
  const enough = standing ? standing.numbers.length >= count : !!best;
  const zonePrices = zones.map((_, i) => {
    const band = seatBand(map, i + 1);
    return band ? `${band.tier} · ${formatPrice(band.paise / 100)}` : formatPrice(price);
  });
  function onSeat(id: number, code: number) {
    preview(id);
    setActive(code);
    if (disabled) return;
    if (selected.includes(id)) onChange(selected.filter(n => n !== id));
    else if (selected.length < 10 && blocks.find(b => b.code === code)?.free.has(id)) {
      onChange([...selected, id].sort((a,b) => a-b));
    }
  }
  function choose() {
    if (standing) onChange(standing.numbers.slice(0, count));
    else if (best) {
      preview(best.seats[0]);
      setActive(best.code);
      onChange(best.seats);
    }
  }
  return (
    <section ref={venue} id="seats" className="scroll-mt-28 sm:scroll-mt-16" aria-label="Ticket selection">
      <div className="sticky top-[7rem] z-20 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 text-xs backdrop-blur-md sm:top-16 sm:px-6 sm:text-sm dark:border-slate-700 dark:bg-slate-900/95">
        <div className="flex items-center gap-4">
          <div className="flex rounded-full bg-slate-100 p-1 dark:bg-slate-800">
            {["2D map","3D view"].map((name,i)=>(
              <button key={name} type="button" aria-pressed={threeD===!!i} onClick={()=>switchView(!!i)}
                className="rounded-full px-2 sm:px-3 py-2 font-semibold aria-pressed:bg-slate-900 aria-pressed:text-white dark:aria-pressed:bg-white dark:aria-pressed:text-slate-900">{name}</button>
            ))}
          </div>
          <span className="hidden text-slate-500 md:inline dark:text-slate-300">From {formatPrice(price)}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={()=>{setActive(null);setFilter(-1);controls.current?.scrollIntoView({block:"center"});}}
            className="rounded-full border border-slate-300 px-2 sm:px-3 py-2 font-semibold hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800">
            Best<span className="hidden sm:inline"> available</span><span className="sm:hidden"> seats</span>
          </button>
          <a href="#checkout" className="rounded-full bg-rose-600 px-3 py-2 font-semibold text-white hover:bg-rose-700">
            {signedIn ? selected.length ? `Tickets (${selected.length})` : "Tickets" : "Log in"}
            {selected.length>0 && <span className="hidden sm:inline"> · {formatPrice(ticketSubtotal(map, selected, price))}</span>}
          </a>
        </div>
      </div>
      {threeD ? <Venue3D {...{layout,title,blocks,selected,onSeat,focus,active,preview}} onOpen={setActive} fallback={() => setThreeD(false)} held={map.held} /> :
      dense && block ? null : <VenueMap {...{ layout, title, blocks, active, zones, selected, onSeat, preview }} held={map.held} prices={zonePrices} onOpen={setActive} />}
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 border-y border-slate-200 px-3 py-3 text-xs font-medium dark:border-slate-700">
        {zones.map((zone, i) => (
          <button key={zone.name} type="button" className="flex items-center gap-1.5 hover:underline"
            onClick={() => {
              if (layout === "concert" && i % 2 === 0) openBlock(i);
              else { setFilter(i); openBlock(null); }
            }}>
            <span className="size-3 rounded-sm" style={{background: zoneColor(layout, i)}} />
            {zone.name} ({zone.available.toLocaleString("en-IN")}) · {zonePrices[i]}
          </button>
        ))}
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-slate-400" />Sold out</span>
      </div>
      <div ref={controls} className="mx-auto mt-5 max-w-2xl scroll-mt-44 scroll-mb-36 lg:scroll-mb-6 px-5 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 aria-live="polite" className="font-bold">{block ? `${block.name} · Block ${block.code}` : standing?.name ?? "Best available"}</h3>
          {active !== null && (
            <button type="button" className="text-xs font-semibold text-indigo-600 dark:text-indigo-300"
              onClick={() => { setActive(null); setFilter(-1); venue.current?.scrollIntoView({block:"start"}); }}>All blocks</button>
          )}
        </div>
        {(threeD || dense) && (
          <select aria-label="Explore a block" value={active ?? ""} className="my-3 w-full rounded-lg border border-slate-300 p-2 text-sm dark:bg-slate-900"
            onChange={e=>setActive(e.target.value ? Number(e.target.value) : null)}>
            <option value="">All blocks</option>
            {layout==="concert" && [0,2].map(i=><option value={i} key={i}>{zones[i].name}</option>)}
            {blocks.map(b=><option value={b.code} key={b.code}>{b.name} {b.code} · {b.free.size} left</option>)}
          </select>
        )}
        {block ? (
          <>
            <p className="mt-1 text-xs">{block.free.size} available · Row A faces the {layout === "stadium" ? "field" : "stage"}{dense && " · 20 seats per full row"}</p>
            <div key={block.code} className="my-4 max-h-[48dvh] space-y-1 overflow-auto py-1">
              {Array.from({length: Math.ceil(block.seats.length / rowWidth)}, (_, r) => (
                <div key={r} className="mx-auto grid items-center text-xs" style={{minWidth:dense ? "38.5rem" : undefined,gridTemplateColumns:`1.5rem repeat(${rowWidth}, minmax(${dense?"1.85rem":"1.5rem"},1fr))`}}>
                  <span className="sticky left-0 z-10 bg-white py-2 font-semibold dark:bg-slate-900">{rowLabel(r)}</span>
                  {block.seats.slice(r * rowWidth, (r + 1) * rowWidth).map((id, c) => {
                    const chosen = selected.includes(id);
                    const free = block.free.has(id);
                    const status = chosen ? "Selected" : free ? "Available" : map.held.includes(id) ? "Held" : "Unavailable";
                    const label = `${rowLabel(r)}${c + 1}, ${status}`;
                    return (
                      <button type="button" key={id} aria-label={label} title={label} aria-pressed={chosen}
                        disabled={disabled || (!chosen && (!free || selected.length >= 10))}
                        className={`grid min-h-8 place-items-center rounded-full ${previewId === id ? "ring-2 ring-indigo-400" : ""}`}
                        onClick={() => onSeat(id, block.code)} onFocus={() => preview(id)}>
                        <span className={`grid aspect-square w-[90%] max-w-9 place-items-center rounded-full text-[10px] font-semibold sm:text-xs ${chosen ? "bg-indigo-600 text-white" : free ? "bg-teal-100 text-teal-900 hover:bg-teal-300" : status === "Held" ? "bg-amber-200 text-amber-950" : "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
                          {free || chosen ? c + 1 : status === "Held" ? "H" : "×"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </>
        ) : standing ? (
          <p className="my-3 text-sm">Standing admission · {standing.available} left</p>
        ) : (
          <select aria-label="Preferred stand" value={filter} onChange={e => setFilter(Number(e.target.value))}
            className="my-3 w-full rounded-lg border border-slate-300 bg-transparent p-2 text-sm dark:border-slate-600 dark:bg-slate-900">
            <option value={-1}>All seated stands</option>
            {zones.map((zone, i) => blocks.some(b => b.section === i) &&
              <option key={i} value={i}>{zone.name} · {zone.available} left</option>)}
          </select>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Number of tickets" value={count} onChange={e => setCount(Number(e.target.value))}
            className="h-11 rounded-lg border border-slate-300 bg-transparent px-2 text-sm dark:border-slate-600 dark:bg-slate-900">
            {Array.from({length:10}, (_, i) => <option key={i} value={i+1}>{i+1} ticket{i ? "s" : ""}</option>)}
          </select>
          <button type="button" onClick={choose} disabled={disabled || !enough}
            className="min-h-11 flex-1 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
            {standing ? "Select tickets" : "Select best seats"}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400" role="status">
          {!signedIn ? "Log in to select up to 10 tickets." : !enough ? standing ? "Too few tickets left in this zone." : "No group of this size together. Try another block or fewer tickets."
            : selected.length ? "Automatic selection replaces your current tickets."
            : standing ? "No assigned seats." : "Find seats together in one row, starting near the front."}
        </p>
      </div>
    </section>
  );
}
