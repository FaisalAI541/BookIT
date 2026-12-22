"use client";

import { useEffect, useRef, useState, useEffectEvent } from "react";
import { seatPositions, zoneColor, type Position } from "@/lib/bowlGeometry";
import { rowLabel } from "@/lib/format";
import type { Block, Bowl } from "@/lib/venue";
import type { createScene } from "@/lib/venueScene";

type Props = {
  layout: Bowl; title: string; blocks: Block[]; selected: number[]; held: number[];
  onSeat: (id: number, code: number) => void; focus?: Position;
  preview: (id:number)=>void; active: number | null; onOpen: (code: number | null) => void; fallback: () => void;
};

const tool = "min-h-9 rounded-lg bg-white/10 px-2 sm:px-3 font-semibold hover:bg-white/20";
const pin = "pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/50 font-bold shadow-md hover:ring-2 hover:ring-white focus-visible:ring-2";

export function Venue3D({layout, title, blocks, selected, held, onSeat, focus, active, preview, onOpen, fallback}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [day, setDay] = useState(layout === "stadium");
  const [hint, setHint] = useState("");
  const [eyeCode, setEyeCode] = useState<number | null>(null);
  const block = blocks.find(b => b.code === active);
  const dense = block && block.plan.width > 10;
  const start = dense && focus ? focus.row * block.plan.width + (focus.col >= 10 ? 10 : 0) : 0;
  const eye = eyeCode === active && focus ? focus.id : null;
  const pick = useEffectEvent((p: Position) => onSeat(p.id, p.code));
  const open = useEffectEvent((code: number) => onOpen(code));
  const initialize = useEffectEvent(() => {
    scene.current?.highlight(selected, held);
    scene.current?.lighting(day);
    scene.current?.view(eye, active, start);
  });
  useEffect(() => {
    const element = canvas.current!;
    const overlay = labels.current!;
    let stopped = false;
    const lost = () => setState("failed");
    element.addEventListener("webglcontextlost", lost);
    import("@/lib/venueScene").then(({createScene}) => {
      if (stopped) return;
      scene.current = createScene(element, overlay, layout, title, blocks, pick, open, setHint);
      initialize();
      setState("ready");
    }).catch(() => { if (!stopped) lost(); });
    return () => {
      stopped = true;
      element.removeEventListener("webglcontextlost", lost);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [layout, title, blocks]);
  useEffect(() => scene.current?.lighting(day),[day]);
  useEffect(() => scene.current?.highlight(selected, held), [selected, held]);
  useEffect(() => scene.current?.view(eye, active, start), [eye, active, start]);
  useEffect(() => scene.current?.draw(), [state, active, selected, eye]);

  const chooseBlock = (code: number | null) => {
    setHint("");
    setEyeCode(null);
    onOpen(code);
  };
  const caption = eye ? "Simulated view · Actual sightlines may vary"
    : block ? "Tap a seat number · Gold marks your selection"
    : "Choose a stand to see seats";
  const stands = Array.from(new Set(blocks.map(b=>b.section))).map(section=>{
    const group = blocks.filter(b=>b.section===section && b.seats.length);
    const entry = group.find(b=>b.free.size && b.block===b.plan.middle) ?? group.find(b=>b.free.size) ?? group[0];
    return {entry,available:group.reduce((sum,b)=>sum+b.free.size,0)};
  });
  const positions = block ? seatPositions(layout, block) : [];
  return (
    <figure className="relative overflow-hidden bg-[#101b30] text-xs text-white">
      {state === "failed" && <div role="alert" className="p-5">
        3D is unavailable on this device. <button type="button" className={tool} onClick={fallback}>Use 2D map</button>
      </div>}
      <div hidden={state === "failed"}>
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-wrap items-center justify-between gap-2 px-3">
          <span className="hidden rounded-full bg-slate-950/75 px-4 py-2 md:inline">{state === "loading" ? "Loading venue…" : eye ? "Estimated sightline" : "Drag to rotate · Scroll or pinch to zoom"}</span>
          <div className="pointer-events-auto ml-auto flex flex-wrap gap-1 rounded-xl max-sm:text-[10px] bg-slate-950/75 p-1 backdrop-blur-sm">
            <button type="button" className={tool} aria-label="Daylight" aria-pressed={day} onClick={()=>setDay(!day)}>{day ? "☀ Day" : "☾ Night"}</button>
            {active !== null && <button type="button" className={tool} onClick={() => chooseBlock(null)}>All stands</button>}
            {!eye && <button type="button" className={tool} onClick={() => scene.current?.view(null, active, start)}>Reset</button>}
            {focus && <button type="button" aria-pressed={!!eye} className="rounded-lg bg-indigo-600 px-3 py-2 font-semibold"
              onClick={() => { setHint(""); setEyeCode(eye ? null : active); }}>
              {eye ? "Overview" : `View from ${focus.code} · ${focus.label}`}
            </button>}
          </div>
        </div>
        <div className="relative isolate overflow-hidden">
          <canvas ref={canvas} aria-label="3D venue model" className="block h-[clamp(370px,83vw,70dvh)] w-full touch-none md:h-[clamp(460px,calc(100dvh-252px),880px)]" />
          <div ref={labels} className="pointer-events-none absolute inset-0">
            {!eye && state === "ready" && (block ? positions.filter(p =>
              (!dense || p.row===focus?.row) && (block.free.has(p.id) || selected.includes(p.id))).sort((a,b) => Number(selected.includes(b.id))-Number(selected.includes(a.id))).slice(0, 160).map(p => {
              const chosen = selected.includes(p.id);
              return <button type="button" key={p.id} data-kind="seat" data-anchor={p.id}
                className={`${pin} min-h-6 min-w-6 px-0.5 text-[10px] sm:min-h-7 sm:min-w-7 sm:text-xs ${chosen ? "bg-amber-300 text-slate-950" : "bg-teal-800"}`}
                aria-label={`Block ${p.code} seat ${p.label}`} aria-pressed={chosen}
                onClick={() => onSeat(p.id, p.code)}>{p.label}</button>;
            }) : <>
              {layout === "concert" && [0, 2].map(id => (
                <button type="button" key={id} data-anchor={id} className={`${pin} bg-slate-900/80 px-2 py-1 text-[10px]`}
                  onClick={() => chooseBlock(id)}>{id === 0 ? "Fan Pit" : "Floor"}</button>
              ))}
              {stands.map(({entry:b,available}) => b && (
                <button type="button" key={b.code} data-anchor={b.code} className={`${pin} bg-white px-2 py-1.5 text-[10px] text-slate-900 sm:px-3 sm:text-xs`}
                  aria-label={`${b.name}, ${available} available`}
                  onClick={() => chooseBlock(b.code)}>
                  <span className="mr-1 inline-block size-2 rounded-full" style={{background:zoneColor(layout,b.section)}}/>
                  {b.name.replace(" Stand","")}
                </button>
              ))}
            </>)}
          </div>
        </div>
        {dense && !eye && (
          <div className="flex items-center justify-center gap-3 bg-slate-900 p-2">
            <select aria-label="Row and seat range" value={start} onChange={e=>preview(block.seats[Number(e.target.value)])}
              className="min-w-0 rounded-lg bg-slate-700 px-2 py-2">
              {Array.from({length: Math.ceil(block.seats.length / 10)}, (_,i)=>{
                const first=i*10;
                const available=block.seats.slice(first,first+10).filter(id=>block.free.has(id)).length;
                return <option key={i} value={first}>Row {rowLabel(Math.floor(first / block.plan.width))} · {first%20+1}–{first%20+Math.min(10,block.seats.length-first)} · {available} left</option>;
              })}
            </select>
            <span className="text-slate-200">Block {block.code}</span>
          </div>
        )}
        <figcaption className={`pointer-events-none flex items-center justify-center gap-2 px-3 ${dense && !eye ? "pb-2" : "absolute inset-x-0 bottom-3"}`}>
          {block && !eye ? (
            <div className="pointer-events-auto flex min-w-0 gap-1 overflow-x-auto rounded-xl bg-slate-950/80 p-1">
              {blocks.filter(b=>b.section===block.section && b.seats.length).sort((a,b)=>a.code-b.code).map(b=>(
                <button key={b.code} type="button" aria-label={`Block ${b.code}, ${b.free.size} available`} aria-pressed={b.code===active}
                  className="rounded-lg px-1 py-2 text-[10px] sm:px-2 sm:text-xs font-semibold aria-pressed:bg-white aria-pressed:text-slate-900" onClick={()=>chooseBlock(b.code)}>{b.code}</button>
              ))}
            </div>
          ) : <span aria-live="polite" className="rounded-full bg-slate-950/75 px-3 py-2">{hint || caption}</span>}
          {!eye && <div className="pointer-events-auto flex gap-1 rounded-xl bg-slate-950/75 p-1 max-sm:mb-0">
            <button type="button" aria-label="Zoom out" className={tool} onClick={() => scene.current?.zoom(1.25)}>−</button>
            <button type="button" aria-label="Zoom in" className={tool} onClick={() => scene.current?.zoom(.8)}>+</button>
          </div>}
        </figcaption>
      </div>
    </figure>
  );
}
