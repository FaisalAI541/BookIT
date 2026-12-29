"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pricingApi, type PricingReport, type PricingRule } from "@/lib/api";
import { formatEventDate, formatPrice } from "@/lib/format";

const bands = ["over30", "over60", "over80", "over95"] as const;
const money = (paise: number) => formatPrice(paise / 100);
const reasons: Record<string, string> = {
  CONFIGURATION: "Rule updated", BOOKING: "Booking", CANCELLATION: "Cancellation",
};

export default function PricingPanel({ id, token, onSaved }: {
  id: number; token: string; onSaved: (price: number) => void;
}) {
  const [report, setReport] = useState<PricingReport>();
  const [draft, setDraft] = useState<PricingRule>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    pricingApi.get(id, token, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setReport(data);
      setDraft(data.rule);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Unable to load prices. Close and reopen this panel to retry.");
    });
    return () => controller.abort();
  }, [id, token]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaved(false);
    if (bands.some((key, i) => i > 0 && draft[key] < draft[bands[i - 1]])) {
      setError("Each percentage must be at least as high as the previous one.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await pricingApi.save(id, token, draft);
      setReport(updated);
      setDraft(updated.rule);
      onSaved(updated.currentPaise / 100);
      setSaved(true);
    } catch {
      setError("Could not save pricing. Check the percentages and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!report || !draft) return <p role="status">{error || "Loading prices…"}</p>;
  const history = report.history;
  return <div className="mt-3 min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-950">
    <div className="flex flex-wrap gap-x-6 gap-y-2">
      <span>Original {money(report.originalPaise)}</span>
      <strong>Current {money(report.currentPaise)}</strong>
      <span>{report.occupied} of {report.capacity} occupied</span>
    </div>
    <form className="space-y-3" onSubmit={save} onChange={() => { setSaved(false); setError(""); }}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" checked={draft.enabled} onChange={e => setDraft({...draft, enabled:e.target.checked})} />
          Enable demand pricing
        </label>
        <p>Up to 30% occupancy uses the original price. Enter 100–150% of that price for each higher band. Seat tier charges apply afterward.</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {bands.map(key => <label className="space-y-1" key={key}>
            <span className="block text-xs font-medium">Over {key.slice(4)}% full</span>
            <input className="w-full rounded-lg border border-slate-300 bg-white p-2 dark:bg-slate-900"
              type="number" min={100} max={150} step={1} required value={draft[key] || ""}
              onChange={e => setDraft({...draft, [key]:Number(e.target.value)})} />
            <span className="block text-xs">{draft[key] >= 100 && draft[key] <= 150
              ? money(Math.round(report.originalPaise * draft[key] / 100)) : "100–150%"}</span>
          </label>)}
        </div>
        <p className="text-xs">Temporary holds don’t raise occupancy. Existing holds keep their price.</p>
        <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : "Save pricing"}
        </button>
      </fieldset>
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      {saved && <p role="status">Pricing saved.</p>}
    </form>
    <h3 className="font-bold">Base price history</h3>
    {!history.length ? <p>No changes recorded yet.</p> : <>
      <div className="h-44 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={history} margin={{top:8,right:18}}>
            <XAxis dataKey="occurredAt" tickFormatter={v => new Date(v).toLocaleDateString("en-IN",{month:"short",day:"numeric"})} fontSize={11} minTickGap={35}/>
            <YAxis tickFormatter={v => "₹" + v/100} fontSize={11} width={68} domain={["auto","auto"]}/>
            <Tooltip content={({active, payload}) => {
              const change = payload?.[0]?.payload;
              return active && change ? <div className="rounded-lg bg-slate-950 p-2 text-xs text-white">
                <p>{formatEventDate(change.occurredAt)}</p>
                <p>{reasons[change.reason]} · {money(change.currentPaise)}</p>
              </div> : null;
            }}/>
            <Line dataKey="currentPaise" type="stepAfter" stroke="#6366f1" strokeWidth={2} dot={{r:3}} isAnimationActive={false}/>
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ol className="max-h-36 overflow-auto text-xs">
        {history.slice().reverse().map((change, i) => <li key={i} className="flex flex-wrap justify-between gap-1 border-t border-slate-300 py-2">
          <span>{formatEventDate(change.occurredAt)} · {reasons[change.reason]}</span>
          <strong>{money(change.previousPaise)} → {money(change.currentPaise)}</strong>
        </li>)}
      </ol>
    </>}
  </div>;
}
