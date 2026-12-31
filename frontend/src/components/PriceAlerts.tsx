"use client";

import { Client } from "@stomp/stompjs";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { API_BASE_URL, ApiError, priceAlertsApi } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { socketUrl } from "@/lib/liveSeats";
import { parseTarget, unreadCount, type AlertDashboard } from "@/lib/priceAlerts";
import { useAuth } from "./AuthProvider";

const Alerts = createContext<{
  data?: AlertDashboard;
  failed: boolean;
  refresh: () => void;
}>({ failed: false, refresh: () => {} });

export const usePriceAlerts = () => useContext(Alerts);

export function AlertProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [snapshot, setSnapshot] = useState<{ token: string; data?: AlertDashboard; failed: boolean }>();
  const [revision, setRevision] = useState(0);
  const data = snapshot?.token === token ? snapshot?.data : undefined;
  const subscriptions = data?.items.filter(item => !item.matchedAt).map(item => item.eventId).join(",") ?? "";

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let pending = false;
    let again = false;
    async function refresh() {
      if (!token || signal.aborted || document.hidden) return;
      if (pending) { again = true; return; }
      pending = true;
      try {
        const next = await priceAlertsApi.mine(token, signal);
        if (!signal.aborted) setSnapshot({ token, data: next, failed: false });
      } catch {
        if (!signal.aborted) setSnapshot(previous => ({
          token, failed: true, data: previous?.token === token ? previous.data : undefined,
        }));
      } finally {
        pending = false;
        if (again) { again = false; void refresh(); }
      }
    }

    // Public sockets carry only inventory invalidations. Fetch private matches using the JWT.
    const client = subscriptions ? new Client({
      brokerURL: socketUrl(API_BASE_URL, window.location.origin),
      reconnectDelay: 5000,
      onConnect: () => {
        if (signal.aborted) return;
        for (const id of subscriptions.split(",")) {
          client?.subscribe(`/topic/events/${id}/seats`, () => void refresh());
        }
        void refresh();
      },
    }) : undefined;
    client?.activate();
    void refresh();
    const poll = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
      void client?.deactivate({ force: true });
    };
  }, [token, subscriptions, revision]);

  return <Alerts.Provider value={{ data, failed: snapshot?.token === token && !!snapshot?.failed,
    refresh: () => setRevision(r => r + 1) }}>{children}</Alerts.Provider>;
}

export function AlertBell() {
  const { data } = usePriceAlerts();
  const count = unreadCount(data?.items ?? []);
  return <Link href="/alerts" aria-label={`My price alerts, ${count} unread`} title="My price alerts"
    className="relative rounded-full p-2 hover:bg-indigo-50 dark:hover:bg-indigo-950">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M5 10a7 7 0 0 1 14 0c0 4 2 5 2 7H3c0-2 2-3 2-7ZM10 21h4M12 2v1"/>
    </svg>
    {count > 0 && <span aria-live="polite" className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[11px] font-bold text-white">
      {count > 99 ? "99+" : count}
    </span>}
  </Link>;
}

export function PriceWatch({ eventId, currentPaise, suggestedPaise }: {
  eventId: number; currentPaise: number; suggestedPaise?: number | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { token } = useAuth();
  const { data, refresh } = usePriceAlerts();
  const active = data?.items.find(item => item.eventId === eventId && !item.matchedAt);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    const target = parseTarget(String(new FormData(e.currentTarget).get("amount")), currentPaise);
    if (!target) {
      setError("Enter a positive amount below the current base price, with up to two decimal places.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await priceAlertsApi.watch(eventId, target, token);
      refresh();
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409
        ? "The price or show changed. Refresh the show and choose a lower target."
        : "Unable to save this alert. Please retry.");
    } finally { setBusy(false); }
  }

  if (!token || !data || currentPaise <= 1) return null;
  return <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-100">
    {!editing ? <div className="flex flex-wrap items-center justify-between gap-2">
      <button className="font-semibold hover:underline" onClick={() => {setEditing(true); setError("");}}>
        {active ? "Edit alert · " + formatPrice(active.targetPaise / 100) : "Set a price alert"}
      </button>
      <Link href="/alerts" className="underline">My alerts</Link>
    </div> : <form className="space-y-3" onSubmit={submit}>
      <label className="block font-semibold">Target base price (₹)
        <input ref={input} name="amount" inputMode="decimal" required placeholder="Enter amount"
          defaultValue={active ? (active.targetPaise / 100).toFixed(2) : ""}
          className="mt-2 block w-full rounded-lg border border-indigo-300 bg-white p-2 dark:bg-slate-900"/>
      </label>
      {suggestedPaise != null && <button type="button" disabled={busy} className="font-semibold underline"
        onClick={() => {
          if (!input.current) return;
          input.current.value = (suggestedPaise / 100).toFixed(2);
          input.current.focus();
          setError("");
        }}>Use original fare · {formatPrice(suggestedPaise / 100)}</button>}
      <p>Get one notification {data.emailEnabled ? "in BookIt and by email" : "in BookIt"} when the base price drops to your target or below. Seat upgrades and fees are extra.</p>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-4">
        <button className="rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white" disabled={busy}>{busy ? "Saving…" : "Save alert"}</button>
        <button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </form>}
  </div>;
}
