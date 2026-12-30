"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { usePriceAlerts } from "@/components/PriceAlerts";
import { priceAlertsApi } from "@/lib/api";
import { formatEventDate, formatPrice, isPastDate } from "@/lib/format";
import { unreadCount, type PriceAlert } from "@/lib/priceAlerts";

function AlertRow({ item, token }: { item: PriceAlert; token: string }) {
  const { refresh } = usePriceAlerts();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function change(action: "read" | "remove") {
    setBusy(true);
    setFailed(false);
    try {
      await priceAlertsApi[action](item.id, token);
      refresh();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  const hit = item.matchedPaise !== null;
  return <li className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
    <div className="flex flex-wrap items-center gap-3">
      {hit && !item.seen && <span className="rounded-full bg-rose-600 px-2 py-1 text-xs font-bold text-white">New</span>}
      <h3 className="font-bold">{item.title}</h3>
    </div>
    <p className="text-sm opacity-80">{item.venue} · {formatEventDate(item.eventDate)}</p>
    {item.matchedPaise !== null && item.matchedAt && <p className="font-semibold text-emerald-700 dark:text-emerald-300">
      Reached {formatPrice(item.matchedPaise / 100)} · {formatEventDate(item.matchedAt)}
    </p>}
    <p className="text-sm">Target {formatPrice(item.targetPaise / 100)}
      {!isPastDate(item.eventDate) && <> · Current base price {formatPrice(item.currentPaise / 100)}</>}
    </p>
    <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
      {!isPastDate(item.eventDate) && <Link className="text-indigo-700 hover:underline dark:text-indigo-300" href={"/events/" + item.eventId}>
        {hit ? "View tickets" : "View show or edit target"} →
      </Link>}
      {hit && !item.seen && <button disabled={busy} onClick={() => change("read")}>Mark as read</button>}
      <button className="text-rose-700 dark:text-rose-300" disabled={busy} onClick={() => change("remove")}>
        {hit ? "Dismiss" : "Stop tracking"}
      </button>
    </div>
    {failed && <p role="alert">Unable to update this alert. Refresh and retry.</p>}
  </li>;
}

export default function AlertsPage() {
  const { token, user, loading } = useAuth();
  const { data, failed, refresh } = usePriceAlerts();
  if (loading) return <p>Loading…</p>;
  if (!token || !user) return <Link className="underline" href="/login?next=/alerts">Sign in to manage price alerts</Link>;
  const active = data?.items.filter(item => !item.matchedAt) ?? [];
  const matches = data?.items.filter(item => item.matchedAt) ?? [];
  return <div className="mx-auto max-w-4xl space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl font-bold tracking-tight">My price alerts</h1>
      <button className="rounded-lg border px-3 py-2 text-sm font-medium" onClick={refresh}>Refresh</button>
    </header>
    <p>Track a show’s base price from its booking summary. Each alert fires once. Prices may change and seats are not reserved.</p>
    {failed && <p role="alert">Could not refresh your alerts. Please retry.</p>}
    {!data && !failed && <p role="status">Loading alerts…</p>}
    {data && <>
      <p className="text-sm" role="status">{unreadCount(matches)} unread · {active.length} tracking · {data.emailEnabled ? "In-app and email notifications" : "In-app notifications"}</p>
      {!data.items.length && <p className="rounded-2xl border border-dashed p-8 text-center">No price alerts yet. <Link className="font-semibold underline" href="/">Find a show</Link></p>}
      {[{ label: "Price drops", rows: matches }, { label: "Tracking", rows: active }].map(group =>
        group.rows.length > 0 && <section key={group.label} className="space-y-3">
          <h2 className="text-lg font-bold">{group.label}</h2>
          <ul className="space-y-3">{group.rows.map(item => <AlertRow key={item.id} item={item} token={token}/>)}</ul>
        </section>)}
    </>}
  </div>;
}
