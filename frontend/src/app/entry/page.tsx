import { Suspense } from "react";
import { EntryScanner } from "@/components/EntryScanner";

export default function EntryPage() {
  return <Suspense fallback={<p>Loading scanner…</p>}><EntryScanner /></Suspense>;
}
