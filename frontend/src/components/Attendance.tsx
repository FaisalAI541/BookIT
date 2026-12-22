"use client";

import { useEffect, useState } from "react";
import { entryApi, type Attendance } from "@/lib/api";

export function useAttendance(token?: string | null, refresh = 0) {
  const [rows, setRows] = useState<Map<number, Attendance>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const data = await entryApi.attendance(token!);
        if (active) {
          setRows(new Map(data.map(row => [row.eventId, row])));
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) timer = setTimeout(update, 15000);
      }
    }
    update();
    return () => { active = false; clearTimeout(timer); };
  }, [token, refresh]);
  return {rows, failed};
}

export function AttendanceMeter({eventId, data}: {eventId: number; data: ReturnType<typeof useAttendance>}) {
  const row = data.rows?.get(eventId);
  const admitted = row?.admitted ?? 0;
  const confirmed = row?.confirmed ?? 0;
  if (data.failed) return <p className="text-xs">Attendance unavailable · Retrying…</p>;
  if (!data.rows) return <p className="text-xs">Loading attendance…</p>;
  return <div className="mt-2 space-y-1 text-xs tabular-nums">
    <p><strong>{admitted} / {confirmed}</strong> guests checked in · {confirmed - admitted} remaining</p>
    <progress className="block h-1.5 w-full accent-emerald-600" aria-label="Checked-in guests"
      value={admitted} max={Math.max(1, confirmed)} />
  </div>;
}
