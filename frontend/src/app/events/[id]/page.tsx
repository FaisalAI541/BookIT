import { Suspense } from "react";
import { EventDetailClient } from "@/components/EventDetailClient";

export default function EventDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="h-80 animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      }
    >
      <EventDetailClient />
    </Suspense>
  );
}
