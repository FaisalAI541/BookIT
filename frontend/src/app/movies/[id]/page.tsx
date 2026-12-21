import { Suspense } from "react";
import { MovieSchedule } from "@/components/MovieSchedule";

export default function MoviePage() {
  return <Suspense fallback={<p>Loading cinemas…</p>}><MovieSchedule /></Suspense>;
}
