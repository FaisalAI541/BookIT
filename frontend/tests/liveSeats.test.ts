import { strict as assert } from "node:assert";
import { test } from "node:test";
import { seatReader, socketUrl } from "../src/lib/liveSeats";
import type { SeatMap } from "../src/lib/types";

const empty: SeatMap = {totalSeats: 10, availableThrough: 10, held: [], booked: []};

test("socket URL uses TLS and preserves the API prefix", () => {
  assert.equal(socketUrl("http://localhost:8080", "http://localhost:3000"), "ws://localhost:8080/ws/seats");
  assert.equal(socketUrl("/bookit", "https://example.org"), "wss://example.org/bookit/ws/seats");
});

test("a burst during a slow read triggers one follow-up with the latest snapshot", async () => {
  let finish!: (map: SeatMap) => void;
  let reads = 0;
  const results: number[][] = [];
  const reader = seatReader(() => {
    reads++;
    if (reads === 1) return new Promise(resolve => { finish = resolve; });
    return Promise.resolve({...empty, held: [2]});
  }, map => results.push(map.held), () => assert.fail(), () => true);
  const first = reader.refresh();
  await Promise.all([reader.refresh(), reader.refresh()]);
  assert.equal(reads, 1);
  finish(empty);
  await first;
  assert.equal(reads, 2);
  assert.deepEqual(results, [[], [2]]);
  reader.stop();
});

test("expiry refreshes even without a socket, and stale expiry timers are cleared", async t => {
  t.mock.timers.enable({apis: ["setTimeout"]});
  let reads = 0;
  const reader = seatReader(async () => {
    reads++;
    return reads === 1 ? {...empty, held: [1], nextExpiryInMs: 950} : empty;
  }, () => {}, () => assert.fail(), () => true);
  reader.scheduleExpiry(100);
  await reader.refresh();
  t.mock.timers.tick(999);
  assert.equal(reads, 1);
  t.mock.timers.tick(1);
  assert.equal(reads, 2);
  reader.stop();
});

test("hidden pages skip reads and disposed readers cannot publish stale maps", async () => {
  let visible = false;
  let reads = 0;
  let failures = 0;
  let updates = 0;
  const reader = seatReader(async () => {
    if (++reads === 1) throw Error("offline");
    return empty;
  }, () => updates++, () => failures++, () => visible);
  await reader.refresh();
  assert.equal(reads, 0);
  visible = true;
  await reader.refresh();
  assert.equal(failures, 1);
  const last = reader.refresh();
  reader.stop();
  await last;
  assert.equal(updates, 0);
  assert.equal(failures, 1);
});
