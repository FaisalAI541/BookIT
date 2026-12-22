import { Suspense } from "react";
import Link from "next/link";
import { Catalog } from "@/components/Catalog";
import { CommunityListings } from "@/components/CommunityListings";

export default function HomePage() {
  return (
    <Suspense fallback={<p role="status">Loading events…</p>}>
      <Catalog live={
        <aside className="live-panel">
          <p className="live-source"><span /> Live from FOSS United</p>
          <h2>Community calendar</h2>
          <Suspense fallback={<p role="status">Loading live events…</p>}>
            <CommunityListings preview />
          </Suspense>
          <Link href="/community" className="live-more">All community events <span>→</span></Link>
        </aside>
      } />
    </Suspense>
  );
}
