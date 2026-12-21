import type { EventResponse } from "./types";
import { extractCity } from "./categories";

export function releaseId(event: EventResponse) {
  return event.screening ? JSON.stringify([event.title, event.screening.releaseKey]) : String(event.id);
}

// Keep one stable bookmark across date, city and price filters.
export function bookmarkIds(events: EventResponse[]) {
  const result = new Map<string, number>();
  for (const event of events) {
    const key = releaseId(event);
    result.set(key, Math.min(event.id, result.get(key) ?? Infinity));
  }
  return result;
}

export function catalogCards(events: EventResponse[], now: number) {
  const groups = new Map<string, EventResponse[]>();
  for (const event of events) {
    const key = releaseId(event);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }
  return Array.from(groups.values(), group => {
    if (!group[0].screening) return group[0];
    const future = group.filter(show => Date.parse(show.eventDate) > now);
    const open = future.filter(show => show.availableSeats > 0);
    const options = open.length ? open : future.length ? future : group;
    const first = options.reduce((a,b) => a.eventDate < b.eventDate ? a : b);
    // Quote a fare visible on the city and date the card actually opens.
    const day = first.eventDate.slice(0, 10);
    const city = extractCity(first.venue);
    const local = options.filter(show => show.eventDate.startsWith(day) && extractCity(show.venue) === city);
    return { ...first, price: Math.min(...local.map(show => show.price)) };
  });
}

const centres: Record<string, [number, number]> = {
  Bengaluru: [12.972,77.595], Mumbai: [19.076,72.878], Delhi: [28.614,77.209],
  "New Delhi": [28.614,77.209], Hyderabad: [17.385,78.487], Chennai: [13.083,80.271],
  Pune: [18.52,73.857], Kolkata: [22.573,88.364], Ahmedabad: [23.023,72.571],
  Jaipur: [26.912,75.787], Goa: [15.49,73.83], Gurugram: [28.46,77.03],
};

export function nearbyCity(cities: string[], latitude: number, longitude: number) {
  let best = 60;
  let match = "";
  for (const city of cities) {
    if (!Object.hasOwn(centres, city)) continue;
    const [lat, lon] = centres[city];
    const km = 111 * Math.hypot(latitude - lat, (longitude - lon) * Math.cos(lat * Math.PI / 180));
    if (km < best) { best = km; match = city; }
  }
  return match;
}

export function movieSchedule(events: EventResponse[], id: number, now: number) {
  const movie = events.find(e => e.id === id);
  if (!movie?.screening) return [];
  return events.filter(e => releaseId(e) === releaseId(movie) && Date.parse(e.eventDate) > now)
    .sort((a,b) => a.eventDate.localeCompare(b.eventDate));
}

export function cinemaGroups(shows: EventResponse[], city: string, day: string, language: string, format: string) {
  const venues = new Map<string, EventResponse[]>();
  for (const show of shows) {
    if (extractCity(show.venue) !== city || !show.eventDate.startsWith(day)) continue;
    if (language && show.screening?.language !== language) continue;
    if (format && show.screening?.projection !== format) continue;
    const row = venues.get(show.venue);
    if (row) row.push(show);
    else venues.set(show.venue, [show]);
  }
  return venues;
}
