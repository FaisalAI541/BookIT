"use client";

import { useEffect, useRef, useState } from "react";
import { entryApi } from "@/lib/api";
import { drawPass, passMessages } from "@/lib/entry";

export function EntryPass({id, seats, token}: {id: number; seats: number; token: string}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    entryApi.pass(id, token).then(pass => {
      if (!active || !canvas.current) return;
      if (!pass.code) return setError(passMessages[pass.state]);
      drawPass(canvas.current, pass.code);
      setReady(true);
    }).catch(() => {
      if (active) setError("Could not load this pass. Close and reopen to retry.");
    });
    return () => { active = false; };
  }, [id, open, token]);

  return <div className="mt-3">
    <button type="button" aria-expanded={open}
      onClick={() => { setReady(false); setError(""); setOpen(!open); }}
      className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
      {open ? "Hide entry QR" : "Show entry QR"}
    </button>
    {open && <div className="mt-3 w-fit max-w-full rounded-2xl border border-slate-200 bg-white p-3 text-center text-slate-950">
      {!ready && <p role="status" className="text-sm">{error || "Loading pass…"}</p>}
      <canvas ref={canvas} hidden={!ready} className="mx-auto max-w-full" role="img" aria-label={`Entry QR for booking ${id}`} />
      {ready && <>
        <p className="font-bold">Booking #{id} · {seats} {seats === 1 ? "guest" : "guests"}</p>
        <p className="mt-1 text-xs text-slate-600">Demo entry · One scan checks in the whole group.</p>
      </>}
    </div>}
  </div>;
}
