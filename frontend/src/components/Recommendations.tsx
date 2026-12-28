"use client";

import { useEffect, useState } from "react";
import { discoveryApi, type RecommendationFeed } from "@/lib/api";
import { useAuth } from "./AuthProvider";
import { EventCard } from "./EventCard";

export function Recommendations({ similarTo, browse = "" }: { similarTo?: number; browse?: string }) {
  const { user, token, loading } = useAuth();
  useEffect(() => {
    if (!similarTo || !token || loading) return;
    // Ignore quick navigation and development effect replays.
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible") {
        discoveryApi.viewed(similarTo, token).catch(() => {});
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [similarTo, token, loading]);

  if (loading) return null;
  return <Picks key={`${user?.id ?? "guest"}-${similarTo ?? "home"}`} token={token} similarTo={similarTo} browse={browse} />;
}

function Picks({ token, similarTo, browse }: { token: string | null; similarTo?: number; browse: string }) {
  const [feed, setFeed] = useState<RecommendationFeed>();
  const [trends, setTrends] = useState<RecommendationFeed>();
  const [popular, setPopular] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    discoveryApi.feed(token, request.signal, similarTo, popular).then(data => {
      if (!request.signal.aborted) {
        if (popular) setTrends(data);
        else setFeed(data);
      }
    }).catch(() => {
      if (!request.signal.aborted && popular) setFailed(true);
    });
    return () => request.abort();
  }, [token, similarTo, popular]);

  if (!feed?.picks.length) return null;
  const current = popular ? trends : feed;
  const title = similarTo ? "Similar shows" : current?.personalized ? "Recommended for you"
    : current?.trending ? "Trending this week" : "Coming up";
  return <section className="space-y-3" aria-label="Event suggestions">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-lg font-bold tracking-tight">{current ? title : "Trending this week"}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {similarTo ? "Related by category or city" : current?.personalized ? "Based on your bookings and recently viewed shows"
            : current?.trending ? "Ranked by confirmed tickets in the past seven days" : current ? "Upcoming shows with tickets available" : ""}
        </p>
      </div>
      {feed.personalized && feed.trending && <button type="button" className="rounded-full border border-indigo-400 px-4 py-2 text-sm font-semibold"
        onClick={() => { setFailed(false); setPopular(!popular); }}>
        {popular ? "Back to your picks" : "See trending"}
      </button>}
    </div>
    {popular && failed ? <p role="status">Trending shows are temporarily unavailable.</p> : !current ?
      <p role="status">Loading shows…</p> :
      <div className="grid snap-x auto-cols-[44%] grid-flow-col gap-4 overflow-x-auto py-1 sm:auto-cols-[30%] lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible [&>article]:snap-start">
        {current.picks.map(({ event, bookmark }) =>
          <EventCard key={event.id} event={event} bookmark={bookmark} catalogQuery={browse} />)}
      </div>}
  </section>;
}
