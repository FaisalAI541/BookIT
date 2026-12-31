"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { pricingApi } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { priceComparison, type PriceInsights } from "@/lib/priceInsights";
import { PriceWatch } from "./PriceAlerts";

const PriceChart = dynamic(() => import("./PriceChart"));
const amount = (paise: number) => formatPrice(Math.abs(paise) / 100);

export default function PriceHistory({ eventId, currentPaise }: { eventId: number; currentPaise: number }) {
  const [snapshot, setSnapshot] = useState<{ price: number; history?: PriceInsights }>();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    pricingApi.insights(eventId, controller.signal).then(history => {
      if (!controller.signal.aborted) setSnapshot({ price: currentPaise, history });
    }).catch(() => {
      if (!controller.signal.aborted) setSnapshot({ price: currentPaise });
    });
    return () => controller.abort();
  }, [eventId, currentPaise]);

  const ready = snapshot?.price === currentPaise;
  const history = ready ? snapshot.history : undefined;
  const comparison = history && priceComparison(history, currentPaise);

  return <>
    <section className="space-y-2 rounded-2xl border border-slate-200 p-4 text-sm dark:border-slate-700">
      {!ready ? <p>Loading price history…</p>
        : !comparison || !history ? <p>Price history temporarily unavailable.</p>
        : comparison.lastChange === null ? <p>No base price changes recorded yet.</p>
        : <>
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
            className="flex w-full flex-wrap justify-between gap-1 text-left font-semibold">
            <span>Base price history {expanded ? "▴" : "▾"}</span>
            <span className={comparison.lastChange > 0 ? "text-orange-700 dark:text-orange-300" : "text-emerald-700 dark:text-emerald-300"}>
              {comparison.lastChange > 0 ? "↑ Up" : "↓ Down"} {amount(comparison.lastChange)}
            </span>
          </button>
          <p>Low {amount(history.lowestPaise)} · Average {amount(history.averagePaise)}</p>
          <p>{comparison.difference === 0 ? "At the average" :
            amount(comparison.difference) + (comparison.difference > 0 ? " above" : " below") + " average"}</p>
          {expanded && <>
            <PriceChart points={history.points} />
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Each step marks a price change. The arrow shows the latest change.
              The average gives equal weight to all {history.points.length} fares shown.
            </p>
          </>}
        </>}
    </section>
    <PriceWatch eventId={eventId} currentPaise={currentPaise}
      suggestedPaise={comparison ? history?.suggestedPaise : null} />
  </>;
}
