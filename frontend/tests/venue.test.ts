import { test } from "node:test";
import { strict as assert } from "node:assert";
import { seatBand, ticketSubtotal, ticketSubtotalPaise, bestGroup, blockInventory, sectionInventory, ticketLabels, venueLayout } from "../src/lib/venue";
import { seatPositions } from "../src/lib/bowlGeometry";

test("venue routing respects cinema, stadium, indoor and open-air events", () => {
  for (const [category, venue, expected] of [
    ["SPORTS", "Indoor Stadium", "stadium"], ["CONCERT", "City Arena", "concert"],
    ["CONCERT", "Palace Grounds", "grounds"], ["MOVIE", "Cinema", "screen"],
    ["COMEDY", "Auditorium", "stage"], ["TECH", "Conference Centre", "admission"],
  ]) assert.equal(venueLayout({ category, venue }), expected);
});

for (const layout of ["stadium","concert"] as const) {
  test(layout + " seat IDs, coordinates, admission counts and booking labels agree", () => {
    for (const totalSeats of [1, 38, 603, 800, 2200, 5001, 8000, 32000, 36000, 40000]) {
      const map = {totalSeats, availableThrough:Math.ceil(totalSeats * .73), held:[1,5], booked:[2,9]};
      const blocked = new Set([...map.held,...map.booked]);
      const ids = new Set<number>();
      const blocks = blockInventory(layout,map);
      const inventory = sectionInventory(layout,map);
      for (const block of blocks) {
        const positions = seatPositions(layout,block);
        for (const p of positions) {
          assert(!ids.has(p.id));
          ids.add(p.id);
          assert.equal(block.free.has(p.id),p.id<=map.availableThrough && !blocked.has(p.id));
          assert.equal(ticketLabels(layout,[p.id],totalSeats),block.name + " " + p.code + " · " + p.label);
          assert(p.x>=0 && p.x<=700 && p.y>=0 && p.y<=490 && p.elevation>0);
        }
      }
      assert.equal(ids.size,layout==="concert" ? Math.floor(totalSeats/2) : totalSeats);
      for (const [i,zone] of inventory.entries()) {
        const expected = Array.from({length:map.availableThrough},(_,n)=>n+1)
          .filter(id=>(id-1)%4===i && !blocked.has(id));
        assert.equal(zone.available, expected.length);
        assert.deepEqual(zone.numbers, expected.slice(0,10));
      }
    }
  });
}

test("group selection avoids blocked seats, row boundaries and partial rows", () => {
  const map = {totalSeats:600, availableThrough:600, held:[17], booked:[21]};
  const block = blockInventory("stadium",map).find(b=>b.code===102)!;
  assert.deepEqual(bestGroup([block],4)?.seats,[1,5,9,13]);
  assert.deepEqual(bestGroup([block],5)?.seats,[249,253,257,261,265]);
  block.free = new Set([33,37,241,245]);
  assert.equal(bestGroup([block],3),undefined);
  assert.equal(bestGroup([block],11),undefined);
});

test("section prices follow seat IDs across holds and both premium wings", () => {
  const map = {totalSeats: 100, availableThrough: 80, held: [1], booked: [2],
    pricing: {layout: "concert" as const, bands: [
      {tier: "VIP", first: 1, last: 100, stride: 4, paise: 15002},
      {tier: "Premium", first: 2, last: 100, stride: 2, paise: 12501},
      {tier: "Regular", first: 3, last: 100, stride: 4, paise: 10001},
    ]}};
  const ids = sectionInventory("concert", map).map(zone => zone.numbers[0]);
  assert.deepEqual(ids.map(n => seatBand(map, n)?.tier), ["VIP", "Premium", "Regular", "Premium"]);
  assert.equal(ticketSubtotal(map, ids, 100.01), 500.05);
  assert.equal(ticketSubtotalPaise(map, ids, 100.01), 50005);
  assert.equal(ticketSubtotal(map, [], 100.01), 0);
});
