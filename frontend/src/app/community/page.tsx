import ICAL from "ical.js";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

const feed =
  "https://fossunited.org/api/method/fossunited.api.chapter.upcoming_events_ics";
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

async function getEvents() {
  "use cache";
  cacheLife("hours");
  const response = await fetch(feed, { signal: AbortSignal.timeout(8000) });
  if (!response.ok)
    throw new Error(`Community calendar returned ${response.status}`);
  const calendar = new ICAL.Component(ICAL.parse(await response.text()));
  if (calendar.name !== "vcalendar")
    throw new Error("Invalid community calendar");

  return calendar
    .getAllSubcomponents("vevent")
    .flatMap((component) => {
      if (
        !component.hasProperty("dtstart") ||
        !component.hasProperty("summary")
      )
        return [];
      if (component.getFirstPropertyValue("status") === "CANCELLED") return [];
      const event = new ICAL.Event(component);
      const link = String(component.getFirstPropertyValue("url") ?? "");
      if (
        !URL.canParse(link) ||
        !["https:", "http:"].includes(new URL(link).protocol)
      )
        return [];
      return [
        {
          id: event.uid || link,
          title: event.summary,
          location: event.location?.split("\n")[0],
          start: event.startDate.toJSDate().getTime(),
          end: event.endDate.toJSDate().getTime(),
          link,
        },
      ];
    })
    .sort((a, b) => a.start - b.start);
}

async function getUpcomingEvents() {
  const events = await getEvents();
  const now = Date.now();
  return events.filter((event) => event.end >= now);
}

async function Listings() {
  await connection();
  let events;
  try {
    events = await getUpcomingEvents();
  } catch (error) {
    console.error("Unable to load FOSS United events", error);
    return (
      <p role="status">
        The calendar is temporarily unavailable.{" "}
        <a className="underline" href="https://fossunited.org/events">
          Browse FOSS United events
        </a>
        .
      </p>
    );
  }
  if (!events.length)
    return <p>No upcoming community events are listed yet.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {events.map((event) => (
        <li
          key={event.id}
          className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <time
            dateTime={new Date(event.start).toISOString()}
            className="text-sm font-medium text-rose-700 dark:text-rose-300"
          >
            {dateFormat.format(event.start)} IST
          </time>
          <h2 className="text-xl font-semibold">{event.title}</h2>
          {event.location && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {event.location}
            </p>
          )}
          <a
            href={event.link}
            className="mt-auto self-start pt-3 text-sm font-semibold underline underline-offset-4"
            aria-label={`Organizer details for ${event.title}`}
          >
            Organizer details ↗
          </a>
        </li>
      ))}
    </ul>
  );
}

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
        <Listings />
      </Suspense>
    </div>
  );
}
