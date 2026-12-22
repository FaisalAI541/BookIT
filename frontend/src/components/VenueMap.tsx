"use client";

import { blockShape, point, seatPositions, zoneColor } from "@/lib/bowlGeometry";
import { useMemo, useRef, useState } from "react";
import type { Block, Bowl } from "@/lib/venue";

function Field({ title }: { title: string }) {
  const indoor = /kabaddi|basketball|badminton/i.test(title);
  const cricket = /cricket|t20|ipl|odi|kkr|sunrisers/i.test(title);
  return (
    <g stroke="#ffffffa0" strokeWidth="1.5">
      {cricket ? (
        <>
          <defs>
            <pattern id="field-stripes" width="28" height="20" patternUnits="userSpaceOnUse" stroke="none">
              <rect width="28" height="20" fill="#72b876" />
              <rect width="14" height="20" fill="#83c581" />
            </pattern>
          </defs>
          <ellipse cx="220" cy="150" rx="116" ry="73" fill="url(#field-stripes)" />
          <ellipse cx="220" cy="150" rx="104" ry="63" fill="none" strokeDasharray="4 3" />
          <rect x="215" y="130" width="10" height="40" rx="2" fill="#c2ad78" />
          <path d="M214 134h12m-12 32h12" />
        </>
      ) : (
        <g fill="none">
          <rect x="115" y="95" width="210" height="110" rx="4" fill={indoor ? "#7749ae" : "#147454"} />
          <path d="M220 95v110" />
          {indoor ? <path d="M141 95v110m22-110v110m114-110v110m22-110v110" />
            : <><circle cx="220" cy="150" r="20" /><path d="M115 120h30v60h-30m210-60h-30v60h30" /></>}
        </g>
      )}
    </g>
  );
}

function arc(start: number, end: number, level: number) {
  return `${point(start, level)} A ${181 + 76 * level} ${113 + 58 * level} 0 0 ${end > start ? 1 : 0} ${point(end, level)}`;
}

const base = { x: 0, y: 0, zoom: 1 };

export function VenueMap({ layout, title, blocks, active, zones, onOpen, prices, selected, held, onSeat, preview }: {
  selected: number[]; held: number[]; onSeat: (id: number, code: number) => void;
  preview: (id: number) => void;
  layout: Bowl; title: string; blocks: Block[]; active: number | null;
  zones: { name: string; available: number }[]; onOpen: (id: number) => void; prices: string[];
}) {
  // Batch seat dots by state. A 36k-seat plan needs only three paths per block.
  const dots = useMemo(() => {
    const busy = new Set(held);
    return blocks.map(block => {
      const paths = ["", "", ""];
      if (block.plan.width > 10) for (const p of seatPositions(layout,block)) {
        const state = busy.has(p.id) ? 2 : block.free.has(p.id) ? 0 : 1;
        paths[state] += `M${p.x.toFixed(2)} ${p.y.toFixed(2)}h.01`;
      }
      return paths;
    });
  }, [blocks, held, layout]);
  const [view, setView] = useState(base);
  const [hint, setHint] = useState("");
  const drag = useRef({ x: 0, y: 0, moved: false, start: base });
  const heldSet = new Set(held);
  const sports = layout === "stadium";
  const width = 700 / view.zoom;
  const height = 490 / view.zoom;
  function focusBlock(id: number) {
    onOpen(id);
    const block = blocks.find(b => b.code === id);
    if (!block || block.plan.width > 10) { setView(base); return; }
    const { center, tier } = blockShape(layout, block);
    const [x,y] = point(center, tier + .5);
    const zoom = layout === "stadium" ? 4 : 2.5;
    setView({ zoom, x: Math.max(0, Math.min(700 - 700/zoom, x - 350/zoom)),
      y: Math.max(0, Math.min(490 - 490/zoom, y - 245/zoom)) });
  }
  function zoom(step: number) {
    const next = view.zoom + step;
    setView({ zoom: next, x: Math.max(0, Math.min(700 - 700/next, view.x + width/2 - 350/next)),
      y: Math.max(0, Math.min(490 - 490/next, view.y + height/2 - 245/next)) });
  }
  function target(id: number, label: string) {
    return {
      role: "button", tabIndex: 0, "aria-label": label, "aria-pressed": id === active,
      className: "cursor-pointer hover:brightness-125 focus-visible:brightness-125",
      onPointerEnter: () => setHint(label), onPointerLeave: () => setHint(""),
      onFocus: () => setHint(label), onBlur: () => setHint(""),
      onClick: () => { if (!drag.current.moved) focusBlock(id); },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); focusBlock(id); }
      },
    };
  }
  return (
    <figure className="relative overflow-hidden bg-[#f8f9fb] py-2 dark:bg-slate-950">
      <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex items-center justify-between gap-1 px-4 text-xs font-semibold">
        <span className="rounded-full bg-white/90 px-3 py-2 shadow-sm dark:bg-slate-800">{active && active>2 ? "Block " + active : sports ? "Stadium" : "Arena"} · {Math.round(view.zoom * 100)}%</span>
        <div className="pointer-events-auto flex items-center rounded-full border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <button type="button" aria-label="Zoom out" className="size-9 text-lg disabled:opacity-30" disabled={view.zoom <= 1} onClick={() => zoom(-0.5)}>−</button>
          <button type="button" className="px-2 py-2" onClick={() => setView(base)}>Fit map</button>
          <button type="button" aria-label="Zoom in" className="size-9 text-lg disabled:opacity-30" disabled={view.zoom >= 8} onClick={() => zoom(0.5)}>+</button>
        </div>
      </div>
      <svg viewBox={`${view.x} ${view.y} ${width} ${height}`} aria-label="Interactive venue map"
        className={`mx-auto mt-10 h-[clamp(280px,66vw,72dvh)] w-full select-none md:mt-0 md:h-[clamp(420px,calc(100dvh-304px),850px)] ${view.zoom > 1 ? "touch-none cursor-grab" : ""}`}
        onPointerDown={e => {
          drag.current = { x: e.clientX, y: e.clientY, moved: false, start: view };
        }}
        onPointerMove={e => {
          if (view.zoom === 1 || !e.buttons) return;
          const d = drag.current;
          const dx = d.x - e.clientX, dy = d.y - e.clientY;
          if (Math.hypot(dx, dy) < 5 && !d.moved) return;
          d.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const unit = Math.max(width/e.currentTarget.clientWidth, height/e.currentTarget.clientHeight);
          setView({ zoom: view.zoom, x: Math.max(0, Math.min(700 - width, d.start.x + dx * unit)),
            y: Math.max(0, Math.min(490 - height, d.start.y + dy * unit)) });
        }}>
        {sports ? <g transform="translate(42 35) scale(1.4)"><Field title={title} /></g> : (
          <>
            <rect x="239" y="42" width="222" height="87" rx="14" fill="#28354e" />
            <path d="M251 125H449" stroke="#a5b4fc" strokeWidth="6" />
            <text x="350" y="94" fill="white" fontSize="22" fontWeight="700" letterSpacing="6" textAnchor="middle">STAGE</text>
            {[0, 2].map(i => (
              <g key={i} {...target(i, `${zones[i].name}, ${zones[i].available} available · ${prices[i]}`)}>
                <path d={i === 0 ? "M263 144H437L504 221H196Z" : "M194 230H506Q506 336 350 343Q194 336 194 230Z"}
                  fill={!zones[i].available ? "#64748b" : zoneColor(layout, i)} stroke={active === i ? "#facc15" : "none"} strokeWidth="6"/>
                <text x="350" y={i === 0 ? 192 : 288} textAnchor="middle" fontWeight="700" fontSize="23" fill="white">{zones[i].name}</text>
              </g>
            ))}
          </>
        )}
        {blocks.map((block, index) => {
          const { section, code, name, free, seats } = block;
          const { a, b, center, tier } = blockShape(layout, block);
          const [x, y] = point(center, tier + .5);
          const label = `${name} ${code}, ${free.size ? free.size + " available" : "sold out"} · ${prices[section]}`;
          const large = block.plan.width > 10;
          const color = large && tier ? ["#4263c9", "#047a58", "#bd5725", "#93378c"][section] : zoneColor(layout, section);
          const marked = large && selected.some(id=>seats.includes(id));
          const detailed = !large && view.zoom >= 2;
          const showSeats = !large && (seats.length <= 240 || detailed);
          const radius = Math.min(3.7, 19 / Math.ceil(seats.length / block.plan.width));
          return (
            <g key={code}>
              <g {...target(code, label)}>
                <path d={`M${arc(a, b, tier + .045)} L${arc(b, a, tier + .95)} Z`}
                  stroke={active === code ? "#eab308" : color} strokeWidth={active === code ? 1.8 : .7}
                  strokeOpacity={free.size ? 1 : .45}
                  fill={color} fillOpacity={large ? .17 : detailed ? .045 : free.size ? .36 : .095} />
                {large && dots[index].map((d, group) => d && (
                  <path key={group} d={d} strokeLinecap="round" strokeWidth={tier ? 1.35 : 1.05}
                    stroke={group===2 ? "#f5a524" : color} opacity={group===1 ? .29 : 1} />
                ))}
                {!detailed && <g transform={large ? `translate(${x} ${y}) scale(${view.zoom>1.5 ? .43 : .61}) translate(${-x} ${-y})` : undefined}>
                  <rect x={x - 17} y={y - 9} width="34" height="18" rx="5" fill={active === code || marked ? "#facc15" : free.size ? color : "#64748b"} />
                  <text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={active === code || marked ? "#172033" : "white"}>{seats.length ? code : "–"}</text>
                </g>}
              </g>
              {showSeats && seatPositions(layout, block).map(p => {
                const chosen = selected.includes(p.id);
                const available = free.has(p.id);
                const busy = heldSet.has(p.id);
                if (!detailed && !chosen && Math.abs(p.x-x)<20 && Math.abs(p.y-y)<11) return null;
                const status = chosen ? "Selected" : busy ? "Held" : available ? "Available" : "Unavailable";
                const info = `Block ${code} · ${p.label} · ${status} · ${prices[section]}`;
                return (
                  <g key={p.id} transform={`translate(${p.x} ${p.y})`} pointerEvents={detailed ? "auto" : "none"}
                    className={detailed ? "cursor-pointer hover:brightness-125" : ""}
                    onPointerEnter={() => { setHint(info); preview(p.id); }} onPointerLeave={() => setHint("")}
                    onClick={() => { if (!drag.current.moved) onSeat(p.id, code); }}>
                    <circle r={detailed ? radius : chosen ? 3.5 : Math.min(2.55, radius)}
                      fill={chosen ? "#facc15" : busy ? "#fb923c" : available ? color : "#a5afbd"}
                      stroke={detailed ? "#fff" : "none"} strokeWidth=".35" />
                    {detailed && radius > 2.4 && <text y="1.05" textAnchor="middle" fontWeight="700" fontSize="3"
                      fill={chosen ? "#172033" : "white"}>{p.label}</text>}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <figcaption className="mx-auto w-fit rounded-full bg-white/90 px-4 py-2 text-center text-xs font-medium shadow-sm dark:bg-slate-800">
        {hint || (view.zoom > 1 ? "Drag to pan · Choose a block or labeled seat" : "Illustrative map · Select a block to explore")}
      </figcaption>
    </figure>
  );
}
