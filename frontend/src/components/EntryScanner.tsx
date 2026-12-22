"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAuth } from "./AuthProvider";
import { AttendanceMeter, useAttendance } from "./Attendance";
import { entryApi, eventsApi, type ScanResult } from "@/lib/api";
import { entryCode, passMessages } from "@/lib/entry";
import { formatEventDate } from "@/lib/format";
import type { EventResponse } from "@/lib/types";

const action = "rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50";
const panel = "rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900";

async function decode(source: HTMLVideoElement | ImageBitmap, canvas: HTMLCanvasElement) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!width || !height) return;
  const scale = Math.min(1, 1280 / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d", {willReadFrequently: true})!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const {default: jsQR} = await import("jsqr");
  return jsQR(frame.data, frame.width, frame.height, {inversionAttempts: "dontInvert"})?.data;
}

function Camera({onRead, onError}: {onRead: (value: string) => void; onError: () => void}) {
  const video = useRef<HTMLVideoElement>(null);
  const read = useEffectEvent(onRead);
  const fail = useEffectEvent(onError);
  useEffect(() => {
    const element = video.current!;
    const canvas = document.createElement("canvas");
    let stream: MediaStream | undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    function stop() {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      element.srcObject = null;
    }
    async function frame() {
      try {
        const value = await decode(element, canvas);
        if (!active) return;
        if (value) {
          stop();
          read(value);
        } else {
          timer = setTimeout(frame, 180);
        }
      } catch {
        if (active) fail();
      }
    }
    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}}, audio: false});
      if (!active) return stop();
      element.srcObject = stream;
      await element.play();
      if (active) await frame();
    }
    start().catch(() => { if (active) fail(); });
    return stop;
  }, []);
  return <video className="aspect-[4/3] w-full rounded-2xl bg-slate-950 object-contain" ref={video} playsInline muted />;
}

const denials = {...passMessages, INVALID: "Unrecognized ticket.", WRONG_EVENT: "This ticket belongs to another show."};

function Gate({eventId, token, onAdmit, onBusy}: {
  eventId: number; token: string; onAdmit: () => void; onBusy: (value: boolean) => void;
}) {
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScanResult>();
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  function start() {
    setError("");
    setResult(undefined);
    setCamera(true);
  }

  async function check(input: string | File) {
    setCamera(false);
    setError("");
    setResult(undefined);
    setBusy(true);
    onBusy(true);
    let image: ImageBitmap | undefined;
    try {
      let raw: string | undefined;
      if (typeof input === "string") raw = input;
      else {
        image = await createImageBitmap(input);
        raw = await decode(image, document.createElement("canvas"));
      }
      const code = raw && entryCode(raw);
      if (!code) return setError("No BookIt QR found. Try a clear image of the entire code.");
      const response = await entryApi.scan(eventId, code, token);
      setResult(response);
      if (response.state === "ADMITTED") onAdmit();
    } catch {
      setError("Check-in could not be verified. Keep the group at the gate and retry.");
    } finally {
      image?.close();
      setBusy(false);
      onBusy(false);
    }
  }

  return <section className={panel + " space-y-5"}>
    <h2 className="text-lg font-bold">Scan a ticket</h2>
    {camera && <Camera onRead={check} onError={() => {
      setCamera(false);
      setError("Camera unavailable. Allow camera access on HTTPS or localhost, or use a QR image.");
    }} />}
    <div aria-live="polite">
      {busy && <p>Checking ticket…</p>}
      {error && <p className="rounded-xl bg-amber-100 p-4 text-amber-950">{error}</p>}
      {result && <div className={"space-y-1 rounded-2xl p-5 " + (result.state === "ADMITTED"
        ? "bg-emerald-100 text-emerald-950" : "bg-rose-100 text-rose-950")}>
        <h3 className="text-2xl font-black">{result.state === "ADMITTED"
          ? `Admit ${result.seats} ${result.seats === 1 ? "guest" : "guests"}` : "Do not admit"}</h3>
        {result.state !== "ADMITTED" && <p>{denials[result.state]}</p>}
        {result.bookingId && result.checkedInAt && <p className="text-sm">
          Booking #{result.bookingId} · Checked in {formatEventDate(result.checkedInAt)}
        </p>}
      </div>}
    </div>
    <p className="text-sm text-slate-600 dark:text-slate-300">One scan checks in the entire group immediately. Wait until everyone is present.</p>
    <div className="flex flex-wrap gap-3">
      <button className={action} disabled={busy} onClick={() => camera ? setCamera(false) : start()}>
        {camera ? "Stop camera" : result ? "Scan next ticket" : "Start camera"}
      </button>
      <input type="file" ref={file} accept="image/*" hidden onChange={e => {
        const image = e.target.files?.[0];
        e.target.value = "";
        if (image) void check(image);
      }} />
      <button className="rounded-xl border border-slate-400 px-4 py-3 text-sm font-semibold disabled:opacity-50"
        disabled={busy || camera} onClick={() => file.current?.click()}>Use QR image</button>
    </div>
    <p className="text-xs opacity-70">Images stay on this device. Only the ticket code and show ID go to BookIt.</p>
  </section>;
}

function Scanner({token}: {token: string}) {
  const params = useSearchParams();
  const [id, setId] = useState(Number(params.get("event")));
  const [shows, setShows] = useState<EventResponse[]>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const attendance = useAttendance(token, revision);
  useEffect(() => {
    let active = true;
    eventsApi.list().then(data => {
      if (active) setShows(data.sort((a,b) => a.eventDate.localeCompare(b.eventDate)));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  const selected = shows?.find(show => show.id === id);
  return <div className="mx-auto max-w-xl space-y-5">
    <div>
      <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-300">Staff · Demo entry</p>
      <h1 className="mt-1 text-3xl font-black">Event check-in</h1>
    </div>
    <section className={panel}>
      <label htmlFor="event" className="text-sm font-bold">Select the show at this gate</label>
      {error ? <p role="alert">Unable to load events. Reload to retry.</p> :
        <select id="event" className="catalog-field mt-2 w-full" value={selected?.id ?? ""} disabled={busy || !shows}
          onChange={e => setId(Number(e.target.value))}>
          <option value="">{shows ? "Choose a show" : "Loading…"}</option>
          {shows?.map(show => <option key={show.id} value={show.id}>
            {show.title} · {formatEventDate(show.eventDate)} · {show.venue} {show.screening?.auditorium} (#{show.id})
          </option>)}
        </select>}
      {selected && <div className="mt-4 space-y-1">
        <h2 className="font-bold">{selected.title}</h2>
        <p className="text-sm">{selected.venue} {selected.screening?.auditorium} · {formatEventDate(selected.eventDate)}</p>
        <AttendanceMeter eventId={id} data={attendance} />
      </div>}
    </section>
    {selected && <Gate key={id} eventId={id} token={token} onBusy={setBusy} onAdmit={() => setRevision(r => r+1)} />}
  </div>;
}

export function EntryScanner() {
  const {user, token, loading} = useAuth();
  if (loading) return <p>Checking access…</p>;
  if (!user || !token) return <Link href="/login?next=/entry" className="underline">Sign in to check in guests</Link>;
  if (user.role !== "ADMIN" && user.role !== "STAFF") return <p>Staff access required.</p>;
  return <Scanner token={token} />;
}
