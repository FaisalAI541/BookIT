"use client";

import { EntryPass } from "./EntryPass";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { eventsApi, holdsApi, paymentsApi } from "@/lib/api";
import { getEventPosterImage } from "@/lib/categories";
import { formatCountdown, formatEventDate } from "@/lib/format";
import { downloadTicket, money, openGateway, seats, status } from "@/lib/payment";
import type { EventResponse, Payment } from "@/lib/types";

const primary = "w-full rounded-xl bg-rose-600 px-4 py-3 font-bold text-white hover:bg-rose-700 disabled:opacity-50";
const secondary = "rounded-xl border border-slate-400 px-4 py-2 text-sm font-semibold disabled:opacity-50";

export function Checkout() {
  const {id} = useParams<{id:string}>();
  const {token, loading} = useAuth();
  if (loading) return <p>Loading checkout…</p>;
  if (!token) return <Link href={{pathname:"/login",query:{next:"/checkout/"+id}}}>Sign in to continue</Link>;
  return <Order key={id+token} id={id} token={token}/>;
}

function Order({id, token}: {id:string;token:string}) {
  const router = useRouter();
  const [order,setOrder] = useState<Payment>();
  const [event,setEvent] = useState<EventResponse>();
  const [now,setNow] = useState(Date.now);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [coupon,setCoupon] = useState("");
  useEffect(() => {
    let active = true;
    window.scrollTo(0, 0);
    async function load() {
      const p = await paymentsApi.update(token,id,"quote");
      const e = await eventsApi.getById(p.eventId);
      if (active) {
        setOrder(p);
        setCoupon(p.coupon);
        setEvent(e);
      }
    }
    load().catch(() => {if(active) setError("Could not open checkout. Check your connection or choose seats again.");});
    const tick = setInterval(()=>setNow(Date.now()),1000);
    return ()=>{active = false; clearInterval(tick);};
  },[id,token]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (err) { setError(err instanceof Error ? err.message : "Please retry."); }
    finally { setBusy(false); }
  }

  if (!order || !event) return error ? <div className="space-y-4"><p role="alert">{error}</p>
    <Link className="underline" href="/">Browse shows</Link></div> : <p>Checking your reservation…</p>;

  const p = order;
  const show = event;
  const left = Math.max(0, Date.parse(p.expiresAt)-now);
  const active = ["DRAFT","PENDING","FAILED"].includes(p.state);
  const expired = p.state === "EXPIRED" || (active && !left);
  const confirmed = p.state === "CONFIRMED";
  const enabled = ["demo","razorpay","free"].includes(p.mode);
  const screening = show.screening;
  const reconcile = async () => setOrder(await paymentsApi.update(token,id,"reconcile"));

  async function pay(success: boolean) {
    const started = await paymentsApi.update(token,id,"order?total="+p.total);
    setOrder(started);
    if (!["PENDING","FAILED"].includes(started.state)) return;
    if (started.mode === "razorpay") {
      const result = await openGateway(started,show);
      if (!result) return reconcile();
      setOrder(await paymentsApi.update(token,id,"verify",{
        paymentId:result.razorpay_payment_id, signature:result.razorpay_signature,
      }));
    } else {
      setOrder(await paymentsApi.update(token,id,"simulate?success="+success));
    }
  }

  return <section className="mx-auto max-w-5xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link className="text-sm font-semibold text-rose-600 dark:text-rose-400" href="/payments">← Tickets &amp; payments</Link>
      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
        {p.mode === "demo" ? "Payment simulation" : "Test checkout"} · No real charges
      </span>
    </div>
    <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{expired ? status.EXPIRED : active ? "Review & pay" : status[p.state]}</h1>
    <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
      <div className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="relative isolate flex min-h-60 items-end bg-slate-950 p-6 text-white">
          <Image unoptimized fill alt="" src={getEventPosterImage(show.title,show.category)} className="-z-20 object-cover object-[50%_70%]"/>
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent"/>
          <div><p className="mb-2 text-xs font-bold uppercase tracking-widest">{confirmed ? "Booking #" + p.bookingId : "BookIt · " + show.category}</p>
            <h2 className="text-2xl font-black sm:text-3xl">{show.title}</h2>
            <p className="mt-2 text-sm">{formatEventDate(show.eventDate)}</p></div>
        </div>
        <div className="space-y-2 border-b border-dashed border-slate-300 p-6">
          <p className="font-semibold">{show.venue}</p>
          {screening && <p className="text-sm">{screening.auditorium} · {screening.language} · {screening.projection}</p>}
        </div>
        <div className="space-y-2 p-6">
          <p className="text-xs font-bold uppercase tracking-widest opacity-70">{p.numbers.length} {p.numbers.length===1?"ticket":"tickets"}</p>
          <p className="text-lg font-bold">{seats(show,p)}</p>
          {confirmed && p.transferred && <p>Tickets transferred. Your receipt remains available here.</p>}
          {confirmed && !p.transferred && p.bookingId && <EntryPass id={p.bookingId} seats={p.numbers.length} token={token} />}
          {p.paymentId && <p className="break-all text-xs opacity-70">Payment reference · {p.paymentId}</p>}
        </div>
      </div>
      <div className="filter-panel space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{confirmed?"Receipt":"Order summary"}</h2>
          {active && !expired && <span className="rounded-full bg-rose-100 px-3 py-1 text-sm font-bold tabular-nums text-rose-800">{formatCountdown(left)} left</span>}
        </div>
        {active && !expired && !p.orderId && p.total > 0 && <form className="flex gap-2" onSubmit={e=>{
          e.preventDefault();
          run(async()=>{
            const next = await paymentsApi.update(token,id,"quote?coupon="+encodeURIComponent(p.coupon ? "" : coupon));
            setOrder(next);
            setCoupon(next.coupon);
          });
        }}>
          <input aria-label="Coupon code" placeholder="Try BOOK10" value={coupon} disabled={busy || !!p.coupon}
            onChange={e=>setCoupon(e.target.value)} className="catalog-field min-w-0 flex-1 uppercase"/>
          <button disabled={busy || !coupon.trim()} className={secondary}>{p.coupon?"Remove":"Apply"}</button>
        </form>}
        <dl className="space-y-3 text-sm tabular-nums">
          {[[p.breakdown ?? "Tickets",p.subtotal],["Convenience fee",p.fee],["GST on fee (18%)",p.tax],
            ...(p.discount ? [[p.coupon,-p.discount]] : [])].map(([label,value])=>
              <div className="flex justify-between" key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}
          <div className="flex justify-between border-t border-slate-300 pt-4 text-lg font-bold"><dt>Total</dt><dd>{money(p.total)}</dd></div>
        </dl>
        {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
        {confirmed && <>
          {!p.transferred && <button className={primary} disabled={busy} onClick={()=>run(async()=>{
            const fresh = await paymentsApi.update(token,id,"quote");
            setOrder(fresh);
            if (!fresh.transferred) await downloadTicket(show,fresh,token);
          })}>Download ticket PDF</button>}
          <Link className="block text-center font-semibold" href="/bookings">My bookings →</Link>
        </>}
        {expired && <Link className="block underline" href={"/events/"+show.id}>Choose seats again</Link>}
        {p.state==="PARTIAL_REFUND" && <p>A partial refund was recorded. Contact the organizer to confirm ticket validity.</p>}
        {p.state==="REFUND_REQUIRED" && <p>No active ticket. A refund needs manual review.</p>}
        {active && !expired && <>
          {p.state==="FAILED" && <p role="alert">Payment failed. Retry with this reservation.</p>}
          {p.mode==="razorpay" && <p className="text-sm">Choose UPI, card or net banking in Razorpay test checkout.</p>}
          {!enabled && <p>Payment service is disabled.</p>}
          <button className={primary} disabled={!enabled || busy} onClick={()=>run(()=>pay(true))}>
            {busy ? "Checking…" : p.mode==="free" ? "Confirm free tickets" : (p.mode==="demo" ? "Simulate payment · " : "Pay ") + money(p.total)}
          </button>
          {p.mode==="demo" && <button className={secondary} disabled={busy} onClick={()=>run(()=>pay(false))}>Simulate failure</button>}
          {!p.orderId && <button className="block text-sm underline" disabled={busy} onClick={()=>run(async()=>{
            await holdsApi.release(id,token);
            router.replace("/events/"+show.id);
          })}>Release seats and change selection</button>}
        </>}
        {p.orderId && p.mode==="razorpay" && p.state!=="REFUNDED" &&
          <button disabled={busy} className={secondary} onClick={()=>run(reconcile)}>Check payment status</button>}
      </div>
    </div>
  </section>;
}
