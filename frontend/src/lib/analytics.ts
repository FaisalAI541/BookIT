export type Day = {
  date: string;
  confirmed: number;
  cancelled: number;
  tickets: number;
  admitted: number;
  revenuePaise: number;
};

export type Report = {
  from: string;
  to: string;
  zone: string;
  daily: Day[];
  payments: Record<string, number>;
  shows: {
    eventId: number;
    title: string;
    venue: string;
    eventDate: string;
    capacity: number;
    sold: number;
    occupied: number;
  }[];
};

export type Interval = "Day" | "Week" | "Month";

export function totals(days: Day[]) {
  return days.reduce((sum, d) => ({
    confirmed: sum.confirmed + d.confirmed,
    cancelled: sum.cancelled + d.cancelled,
    revenuePaise: sum.revenuePaise + d.revenuePaise,
    admitted: sum.admitted + d.admitted,
    tickets: sum.tickets + d.tickets,
  }), {confirmed: 0, cancelled: 0, revenuePaise: 0, admitted: 0, tickets: 0});
}

export function series(report: Pick<Report, "from" | "to" | "daily">, interval: Interval) {
  const days = new Map(report.daily.map(d => [d.date, d]));
  const result: {start: string; end: string; revenue: number; tickets: number}[] = [];
  // Calendar labels have no time component. UTC arithmetic avoids DST and browser timezone shifts.
  const cursor = new Date(report.from);
  const end = new Date(report.to);
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    const day = days.get(key);
    if (!result.length || interval === "Day" || (interval === "Week" ? cursor.getUTCDay() === 1 : cursor.getUTCDate() === 1)) {
      result.push({start: key, end: key, revenue: 0, tickets: 0});
    }
    const bucket = result[result.length - 1];
    bucket.end = key;
    bucket.revenue += day?.revenuePaise ?? 0;
    bucket.tickets += day?.tickets ?? 0;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}
