import Link from "next/link";
import { Suspense } from "react";
import { CommunityListings } from "@/components/CommunityListings";

export default function CommunityPage() {
  return (
    <div className="space-y-6">
      <Link href="/" className="text-sm font-medium underline">
        ← BookIt events
      </Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Community tech events</h1>
        <p>
          Upcoming events from{" "}
          <a href="https://fossunited.org/events" className="underline">
            FOSS United
          </a>
          . Visit the organizer for details and registration.
        </p>
      </header>
      <Suspense fallback={<p role="status">Loading community events…</p>}>
        <CommunityListings />
      </Suspense>
    </div>
  );
}
