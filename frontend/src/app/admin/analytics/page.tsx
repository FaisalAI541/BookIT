"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/components/AuthProvider";
import { fetchAnalytics, fetchWaitlistDemand, type WaitlistDemand } from "@/lib/api";
import { series, totals, type Interval, type Report } from "@/lib/analytics";
import { formatEventDate, formatPrice } from "@/lib/format";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900";
const muted = "text-sm text-slate-600 dark:text-slate-300";
const toggle = "rounded-lg px-3 py-2 text-sm font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950 aria-pressed:bg-indigo-600 aria-pressed:text-white";
const labels = [
  ["CONFIRMED", "Successful", "bg-emerald-500"],
  ["FAILED", "Failed", "bg-rose-500"],
  ["REFUNDED", "Refunded", "bg-indigo-500"],
  ["REFUND_REQUIRED", "Awaiting refund", "bg-amber-500"],
  ["PARTIAL_REFUND", "Partial refund", "bg-orange-500"],
];
const shortDate = (date: string) => new Date(date).toLocaleDateString("en-IN", {day:"numeric", month:"short", timeZone:"UTC"});
const compact = new Intl.NumberFormat("en-IN", {notation: "compact", maximumFractionDigits: 1});
const money = (n: number) => formatPrice(n / 100);

function Results({report}: {report: Report}) {
  const [interval, setIntervalUnit] = useState<Interval>("Day");
  const [metric, setMetric] = useState<"revenue" | "tickets">("revenue");
  const sum = totals(report.daily);
  const chart = series(report, interval);
  const orders = Object.values(report.payments).reduce((a,b) => a+b, 0);
  const cards = [
    ["Confirmed revenue", money(sum.revenuePaise), "Includes fees and tax"],
    ["Bookings", sum.confirmed, sum.cancelled + " cancelled"],
    ["Tickets sold", sum.tickets, "Confirmed seats"],
    ["Checked in", sum.admitted, sum.tickets ? Math.round(sum.admitted * 100 / sum.tickets) + "% of confirmed guests" : "No confirmed guests"],
  ];
  return <>
    <p className={muted}>{report.from} – {report.to} · {report.zone} · Demo and test transactions</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([label,value,hint]) => <div key={label} className={panel}>
        <p className={muted}>{label}</p>
        <p className="my-2 break-words text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-xs opacity-70">{hint}</p>
      </div>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <section className={panel + " min-w-0"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Sales trend</h2>
          <div>{(["Day","Week","Month"] as const).map(i => <button key={i} className={toggle}
            aria-pressed={interval === i} onClick={() => setIntervalUnit(i)}>{i}</button>)}</div>
        </div>
        <div className="my-3 flex gap-1">
          <button className={toggle} aria-pressed={metric === "revenue"} onClick={() => setMetric("revenue")}>Revenue</button>
          <button className={toggle} aria-pressed={metric === "tickets"} onClick={() => setMetric("tickets")}>Tickets</button>
        </div>
        {chart.some(d => d[metric]) ? <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{top: 10, right: 10}}>
              <CartesianGrid vertical={false} stroke="#94a3b8" opacity={0.25} />
              <XAxis dataKey="start" tickFormatter={shortDate} minTickGap={20} fontSize={11} stroke="currentColor" tickLine={false} />
              <YAxis width={60} fontSize={11} stroke="currentColor" axisLine={false} tickLine={false} allowDecimals={false}
                tickFormatter={v => metric === "revenue" ? "₹" + compact.format(v / 100) : compact.format(v)} />
              <Tooltip cursor={{fill:"#818cf8",opacity:0.12}} content={({active,payload}) => {
                const point = payload?.[0]?.payload;
                return active && point ? <div className="rounded-xl bg-slate-950 p-3 text-sm text-white shadow-lg">
                  <p>{point.start}{point.end !== point.start && " – " + point.end}</p>
                  <strong>{money(point.revenue)} · {point.tickets} tickets</strong>
                </div> : null;
              }} />
              <Bar dataKey={metric} fill="#6366f1" radius={[4,4,0,0]} maxBarSize={64} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div> : <p className={muted + " py-16 text-center"}>No {metric === "revenue" ? "confirmed revenue" : "ticket sales"} in this period.</p>}
        <p className="mt-3 text-xs opacity-70">By booking date. Revenue excludes cancellations, refunds and orders under review.</p>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-bold">Payment outcomes</h2>
        <p className={muted + " mt-1"}>{orders} {orders === 1 ? "order" : "orders"} with a recorded outcome</p>
        <div className="my-5 flex h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          {labels.map(([key,,color]) => <span key={key} className={color} style={{width: (report.payments[key] ?? 0) * 100 / (orders || 1) + "%"}} />)}
        </div>
        <dl className="space-y-4">{labels.map(([key,label,color]) => <div key={key} className="flex items-center justify-between">
          <dt className="flex items-center gap-2 text-sm"><span className={"size-2.5 rounded-full " + color}/>{label}</dt>
          <dd className="font-semibold tabular-nums">{report.payments[key] ?? 0}</dd>
        </div>)}</dl>
        <p className="mt-5 text-xs opacity-70">Latest status by checkout creation date. Free orders are excluded.</p>
      </section>
    </div>
    <section className={panel}>
      <h2 className="text-lg font-bold">Top shows by tickets sold</h2>
      <p className={muted}>Up to 10 shows. Occupancy counts all confirmed seats across all dates.</p>
      {!report.shows.length ? <p className="py-8 text-center">No sales to rank yet.</p> :
        <ol className="mt-4 divide-y divide-slate-200 dark:divide-slate-700">
          {report.shows.map((s,i) => <li key={s.eventId} className="grid items-center gap-3 py-4 sm:grid-cols-[1fr_7rem_12rem]">
            <div><Link href={`/events/${s.eventId}`} className="font-bold hover:underline">{i+1}. {s.title}</Link>
              <p className={muted}>{s.venue} · {formatEventDate(s.eventDate)}</p></div>
            <strong className="tabular-nums">{s.sold} sold</strong>
            <div><p className="text-sm">{s.occupied} / {s.capacity} · {Math.round(s.occupied * 100 / s.capacity)}% full</p>
              <progress aria-label={s.title + " occupancy"} className="h-2 w-full accent-indigo-500" max={s.capacity} value={s.occupied} /></div>
          </li>)}
        </ol>}
    </section>
  </>;
}

function DemandPanel({token}: {token: string}) {
  const [rows, setRows] = useState<WaitlistDemand[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetchWaitlistDemand(token, request.signal).then(data => {
      if (!request.signal.aborted) setRows(data);
    }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [token]);

  return <section className={panel} aria-labelledby="demand-title">
    <h2 id="demand-title" className="text-lg font-bold">Current waitlist demand</h2>
    <p className={muted}>Top 10 upcoming shows by people still waiting for an offer. Sales date filters don’t apply.</p>
    {failed ? <p role="alert" className="mt-4">Could not load waitlists. Use Refresh to retry.</p>
      : !rows ? <p role="status" className="mt-4">Loading waitlists…</p>
      : !rows.length ? <p className="mt-4">Nobody is waiting for an upcoming show.</p>
      : <ol className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
        {rows.map((show, index) => <li key={show.eventId} className="grid gap-2 py-3 sm:grid-cols-[1fr_12rem] sm:items-center">
          <div>
            <Link href={`/events/${show.eventId}`} className="font-bold hover:underline">{index + 1}. {show.title}</Link>
            <p className={muted}>{show.venue} · {formatEventDate(show.eventDate)}</p>
          </div>
          <div className="font-semibold tabular-nums">
            {show.waiting} waiting
            <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-700">
              <div className="h-full rounded-full bg-indigo-500" style={{width: (show.waiting / rows[0].waiting) * 100 + "%"}} />
            </div>
          </div>
        </li>)}
      </ol>}
  </section>;
}

function LoadReport({token, query}: {token: string; query: string}) {
  const [report, setReport] = useState<Report>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetchAnalytics(token, query, request.signal).then(data => {
      if (!request.signal.aborted) setReport(data);
    }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [token, query]);
  if (failed) return <p role="alert">Could not load analytics. Check your connection and refresh.</p>;
  return report ? <Results report={report} /> : <p role="status">Loading analytics…</p>;
}

export default function AnalyticsPage() {
  const {user, token, loading} = useAuth();
  const [query, setQuery] = useState("days=30");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  if (loading) return <p>Checking access…</p>;
  if (!user || !token) return <Link className="underline" href="/login?next=/admin/analytics">Log in to view analytics</Link>;
  if (user.role !== "ADMIN") return <p>Administrator access required.</p>;

  return <div className="space-y-5">
    <Link href="/admin" className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">← Manage events</Link>
    <div className="flex items-center justify-between gap-2">
      <h1 className="text-3xl font-black tracking-tight">Sales analytics</h1>
      <button className={toggle} onClick={() => setRevision(r => r+1)}>Refresh</button>
    </div>
    <div className={panel + " flex flex-wrap items-center justify-between gap-4"}>
      <div className="flex flex-wrap gap-1">{[1,7,30,90].map(n => <button key={n} className={toggle} aria-pressed={query === "days="+n}
        onClick={() => { setQuery("days="+n); setError(""); }}>{n === 1 ? "Today" : n + " days"}</button>)}</div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const from = String(form.get("from")), to = String(form.get("to"));
        const days = (Date.parse(to) - Date.parse(from)) / 86400000;
        if (!(days >= 0 && days < 366)) return setError("Choose 1 to 366 consecutive days.");
        setError("");
        setQuery(new URLSearchParams({from,to}).toString());
      }}>
        {["from","to"].map(key => <label key={key} className="text-xs font-semibold capitalize">{key}
          <input className="catalog-field mt-1 block" name={key} type="date" required /></label>)}
        <button className="rounded-xl border border-indigo-500 px-4 py-2 font-semibold">Apply</button>
      </form>
      {error && <p role="alert" className="w-full text-sm text-rose-600">{error}</p>}
    </div>
    <LoadReport key={[user.id,query,revision].join(":")} query={query} token={token} />
    <DemandPanel key={[user.id,revision].join(":")} token={token} />
  </div>;
}
