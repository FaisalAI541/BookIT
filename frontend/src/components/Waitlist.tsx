"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, waitlistApi, type WaitlistStatus } from "@/lib/api";
import { formatCountdown } from "@/lib/format";

function Offer({ holdId, expiresAt }: { holdId: string; expiresAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const remaining = Date.parse(expiresAt) - now;
  if (remaining <= 0) return <p>Your offer expired. This ticket has been released.</p>;
  return <>
    <p>One ticket held for you · <strong className="tabular-nums">{formatCountdown(remaining)}</strong> left</p>
    <Link href={"/checkout/" + holdId} className="block rounded-xl bg-indigo-600 px-4 py-3 text-center font-semibold text-white hover:bg-indigo-500">
      Review ticket and check out →
    </Link>
  </>;
}

type Props = { token: string; eventId?: number; soldOut?: boolean };

export function Waitlist({ token, eventId, soldOut }: Props) {
  const [rows, setRows] = useState<WaitlistStatus[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (busy) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const data = await waitlistApi.mine(token);
        if (!active) return;
        setRows(data.filter(row => eventId === undefined || row.eventId === eventId));
        setOffline(false);
        if (eventId && !soldOut && !data.some(row => row.eventId === eventId)) return;
      } catch {
        if (active) setOffline(true);
      }
      if (active) timer = setTimeout(refresh, 5000);
    }
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [busy, eventId, token, soldOut]);

  async function change(id: number, join: boolean) {
    setBusy(true);
    setFailure("");
    try {
      if (join) {
        setRows([await waitlistApi.join(id, token)]);
      } else {
        await waitlistApi.leave(id, token);
        setRows(current => current?.filter(row => row.eventId !== id) ?? []);
      }
    } catch (error) {
      setFailure(error instanceof ApiError && error.status === 409
        ? "Availability changed. Refresh the show and check your holds."
        : "Could not update your waitlist. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!rows?.length && !offline && !failure && (!soldOut || !eventId)) return null;
  return <section aria-label="Waitlist" className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-100">
    <h2 className="font-bold">Waitlist</h2>
    {offline && <p role="status">Unable to refresh the waitlist. Retrying…</p>}
    {failure && <p role="alert">{failure}</p>}
    {soldOut && eventId && !rows?.length && <>
      <p>Join for one ticket. If a seat opens up, you’ll have up to 10 minutes to pay. Track your place in My Bookings.</p>
      <button disabled={busy || !rows} onClick={() => change(eventId, true)}
        className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
        {busy ? "Updating…" : rows ? "Join waitlist" : "Checking waitlist…"}
      </button>
    </>}
    {rows?.map(row => <div key={row.eventId} className="space-y-3 border-t border-indigo-200 pt-3 dark:border-indigo-800">
      {!eventId && <Link className="font-semibold underline" href={"/events/" + row.eventId}>{row.title}</Link>}
      {row.holdId && row.expiresAt
        ? <Offer holdId={row.holdId} expiresAt={row.expiresAt} />
        : <p role="status">You’re <strong>#{row.position}</strong> in line for one ticket. Check back for your 10-minute offer.</p>}
      <button disabled={busy} className="font-medium underline disabled:opacity-50" onClick={() => change(row.eventId, false)}>
        {row.holdId ? "Release ticket and leave" : "Leave waitlist"}
      </button>
    </div>)}
  </section>;
}
