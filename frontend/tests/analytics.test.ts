import { test } from "node:test";
import { strict as assert } from "node:assert";
import { series, totals } from "../src/lib/analytics";

const day = {confirmed: 1, cancelled: 1, admitted: 2, tickets: 3, revenuePaise: 99999};
const sample = {from: "2024-02-28", to: "2024-03-04",
  daily: [{...day, date: "2024-02-28"}, {...day, date: "2024-03-04"}]};

test("report includes empty days, leap day and both date boundaries", () => {
  assert.deepEqual(series(sample,"Day").map(p => p.revenue), [99999,0,0,0,0,99999]);
  assert.equal(series({...sample, daily: []}, "Day").length, 6);
  assert.equal(totals([]).tickets, 0);
});

test("monthly and Monday weekly groups preserve integer paise and partial intervals", () => {
  assert.deepEqual(series(sample, "Week").map(p => p.start), ["2024-02-28","2024-03-04"]);
  assert.deepEqual(series(sample, "Month").map(p => p.end), ["2024-02-29","2024-03-04"]);
  assert.deepEqual(totals(sample.daily), {confirmed: 2, cancelled: 2, admitted: 4, tickets: 6, revenuePaise: 199998});
});
