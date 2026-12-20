import { test } from "node:test";
import { strict as assert } from "node:assert";
import { bookmarkIds, catalogCards, cinemaGroups, movieSchedule, nearbyCity, releaseId } from "../src/lib/cinema";
import type { EventResponse } from "../src/lib/types";

const now = Date.parse("2030-01-01T12:00");
const movie: EventResponse = {
  id: 1, title: "Orbit", description: null, category: "MOVIE", createdAt: "",
  venue: "Lumen, Bengaluru", eventDate: "2030-01-01T11:00", totalSeats: 80, availableSeats: 40, price: 100,
  screening: { releaseKey: "orbit", auditorium: "1", language: "Hindi", projection: "2D" },
};
const sold = {...movie, id: 2, eventDate: "2030-01-01T13:00", availableSeats: 0};
const open = {...movie, id: 3, eventDate: "2030-01-01T15:00", price: 300};
const other = {...movie, id: 4, eventDate: "2030-01-01T16:00", screening: {...movie.screening!, releaseKey: "remake"}};
const events = [open, movie, sold, other];

test("catalog groups by release, bookmarks consistently and quotes only bookable prices", () => {
  const cards = catalogCards(events, now);
  assert.deepEqual(cards.map(e => e.id), [3,4]);
  assert.equal(cards[0].price, 300);
  assert.equal(bookmarkIds(events).get(releaseId(open)), 1);
});

test("schedule separates releases, skips past shows and retains sold-out times", () => {
  const shows = movieSchedule(events, 1, now);
  assert.deepEqual(shows, [sold, open]);
  assert.equal(cinemaGroups(shows, "Mumbai", "2030-01-01", "", "").size, 0);
  assert.equal(cinemaGroups(shows, "Bengaluru", "2030-01-01", "", "IMAX").size, 0);
  assert.deepEqual(cinemaGroups(shows, "Bengaluru", "2030-01-01", "Hindi", "2D").get(movie.venue), shows);
});

test("nearby search falls back to manual choice outside covered cities", () => {
  assert.equal(nearbyCity(["Bengaluru", "Mumbai"],12.97,77.6), "Bengaluru");
  assert.equal(nearbyCity(["Mumbai"],12.97,77.6), "");
});

test("starting price is available on the city and date opened by the movie card", () => {
  const later = {...open, id: 5, eventDate: "2030-01-01T20:00", price: 250};
  const elsewhere = {...later, id: 6, venue: "Arcade, Mumbai", price: 120};
  const tomorrow = {...later, id: 7, eventDate: "2030-01-02T16:00", price: 110};
  const [card] = catalogCards([sold, open, elsewhere, tomorrow, later], now);
  assert.equal(card.id, open.id);
  assert.equal(card.price, later.price);
});
