import ICAL from "ical.js";
import { cacheLife } from "next/cache";
import { connection } from "next/server";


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

const month = new Intl.DateTimeFormat("en-IN", {month: "short", timeZone: "Asia/Kolkata"});
const day = new Intl.DateTimeFormat("en-IN", {day: "2-digit", timeZone: "Asia/Kolkata"});

export async function CommunityListings({ preview = false }: { preview?: boolean }) {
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
  if (preview) {
    return (
      <ul className="live-agenda">
        {events.slice(0, 3).map(event => (
          <li key={event.id}>
            <a href={event.link}>
              <time dateTime={new Date(event.start).toISOString()}>
                <span>{month.format(event.start)}</span><strong>{day.format(event.start)}</strong>
              </time>
              <span className="min-w-0"><strong className="line-clamp-2">{event.title}</strong>
                {event.location && <small className="line-clamp-1">{event.location}</small>}
              </span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {events.map((event) => (
        <li
          key={event.id}
          className="community-card flex flex-col gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="community-art" aria-hidden="true" />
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

