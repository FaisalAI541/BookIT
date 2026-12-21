"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { eventsApi, paymentsApi } from "@/lib/api";
import { money, status } from "@/lib/payment";
import { formatEventDate } from "@/lib/format";
import type { Payment } from "@/lib/types";

export default function PaymentsPage() {
  const {token,loading} = useAuth();
  const [items,setItems] = useState<Payment[]>();
  const [titles,setTitles] = useState(new Map<number,string>());
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([paymentsApi.list(token),eventsApi.list()]).then(([history,events]) => {
      if (active) {
        setItems(history);
        setTitles(new Map(events.map(e=>[e.id,e.title])));
      }
    }).catch(()=>{if (active) setFailed(true);});
    return () => {active = false;};
  },[token]);
  if (!loading && !token) return <Link href="/login?next=/payments">Sign in to see your tickets</Link>;
  return <section className="mx-auto max-w-3xl space-y-5">
    <Link className="text-sm font-semibold text-rose-600" href="/bookings">← My bookings</Link>
    <h1 className="text-3xl font-bold">Tickets &amp; payments</h1>
    {failed ? <p role="alert">History unavailable. Reload to try again.</p> : !items ? <p>Loading…</p> :
      items.length === 0 ? <p>No checkouts yet.</p> :
      items.map(p=><Link key={p.holdId} href={"/checkout/"+p.holdId}
        className="filter-panel flex flex-wrap items-center justify-between gap-3 hover:border-rose-500">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{titles.get(p.eventId) ?? "Event #" + p.eventId}</h2>
          <p className="text-sm">{formatEventDate(p.createdAt)} · {p.mode === "demo" ? "Simulation" : "Test"}</p>
          <p className="mt-2 break-all text-xs opacity-70">{p.paymentId ?? p.orderId}</p>
        </div>
        <div><p className="font-bold">{money(p.total)}</p><p className="text-sm">{status[p.state]} →</p></div>
      </Link>)}
  </section>;
}
