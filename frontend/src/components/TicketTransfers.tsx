"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiError, transfersApi } from "@/lib/api";
import { formatEventDate } from "@/lib/format";
import { transferActions, transferState, type Transfer, type TransferAction } from "@/lib/transfers";

const primary = "rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50";
const secondary = "rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-700";

export function SendTickets({ bookingId, token, refresh }: {
  bookingId: number; token: string; refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setError("");
    try {
      await transfersApi.invite(token, bookingId, email);
      setOpen(false);
      refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400
        ? "Use the email of another registered BookIt account."
        : "Could not send the invitation. Refresh to check availability and pending transfers.");
    } finally {
      setBusy(false);
    }
  }

  return open ? <form onSubmit={invite} className="mt-3 max-w-md space-y-3 rounded-2xl bg-indigo-50 p-4 text-sm dark:bg-indigo-950">
    <label className="block font-semibold">Recipient’s BookIt email
      <input type="email" autoComplete="off" name="email" required maxLength={254}
        className="mt-2 block w-full rounded-lg border border-indigo-300 bg-white p-2 dark:bg-slate-900" />
    </label>
    <p>Check the address carefully. Once accepted, all tickets move to this account and your QR stops working.
      The payment stays with you. Invitations expire after 24 hours or at showtime, whichever comes first.</p>
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button className={primary} disabled={busy}>Send invitation</button>
      <button type="button" className={secondary} disabled={busy} onClick={() => setOpen(false)}>Close</button>
    </div>
  </form> : <button className={secondary + " mt-2"} onClick={() => { setError(""); setOpen(true); }}>
    Transfer tickets
  </button>;
}

const labels = { ACCEPT: "Accept", DECLINE: "Decline", WITHDRAW: "Withdraw" };

export function TicketTransfers({ token, refresh, revision, onPending }: {
  token: string; refresh: () => void; revision: number; onPending: (ids: number[]) => void;
}) {
  const [items, setItems] = useState<Transfer[]>([]);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    transfersApi.list(token).then(data => {
      if (!active) return;
      setItems(data);
      setNow(Date.now());
      setFailed(false);
    }).catch(() => { if (active) setFailed(true); });
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => { active = false; clearInterval(timer); };
  }, [token, revision]);

  useEffect(() => {
    onPending(items.filter(t => !t.incoming && transferState(t, now) === "PENDING").map(t => t.bookingId));
  }, [items, now, onPending]);

  async function decide(id: number, action: TransferAction) {
    setBusy(true);
    setError("");
    try {
      await transfersApi.decide(token, id, action);
    } catch {
      setError("Could not update the transfer. Check its latest status before trying again.");
    } finally {
      setBusy(false);
      refresh();
    }
  }

  if (failed) return <p role="alert">Ticket transfers unavailable. Use Refresh to retry.</p>;
  if (!items.length) return null;
  const pending = items.filter(t => transferState(t, now) === "PENDING");
  const history = items.filter(t => transferState(t, now) !== "PENDING");

  function row(t: Transfer) {
    const actions = transferActions(t, now);
    return <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{t.title} · {t.seats} {t.seats === 1 ? "ticket" : "tickets"}</p>
        <p>{formatEventDate(t.eventDate)} · Booking #{t.bookingId}</p>
        <p className="break-words">{t.incoming ? "From " : "To "}{t.counterpart}</p>
        <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
          {actions.length ? "Expires " + formatEventDate(t.expiresAt)
            : transferState(t, now) + " · " + formatEventDate(t.resolvedAt ?? t.expiresAt)}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.map(action => <button key={action} className={action === "ACCEPT" ? primary : secondary}
          disabled={busy} onClick={() => decide(t.id, action)}>{labels[action]}</button>)}
      </div>
    </li>;
  }

  return <section className="rounded-2xl border border-indigo-200 bg-white p-5 dark:border-indigo-900 dark:bg-slate-900">
    <h2 className="text-lg font-bold">Ticket transfers</h2>
    {error && <p role="alert">{error}</p>}
    <ul className="divide-y divide-slate-200 dark:divide-slate-700">{pending.map(row)}</ul>
    {history.length > 0 && <details className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold">Transfer history ({history.length})</summary>
      <ul className="divide-y divide-slate-200 dark:divide-slate-700">{history.map(row)}</ul>
    </details>}
  </section>;
}
