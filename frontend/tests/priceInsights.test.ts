import { strict as assert } from "node:assert";
import { test } from "node:test";
import { priceComparison } from "../src/lib/priceInsights";

const history = {
  currentPaise: 55000, lowestPaise: 50000, averagePaise: 52500, suggestedPaise: 50000,
  points: [{ paise: 50000, occurredAt: null }, { paise: 55000, occurredAt: "2026-12-01T10:00:00Z" }],
};

test("latest movement and comparison with average are independent", () => {
  assert.deepEqual(priceComparison(history, 55000), { lastChange: 5000, difference: 2500 });
  const drop = { ...history, averagePaise: 53000, currentPaise: 54000,
    points: [...history.points, { paise: 54000, occurredAt: "2026-12-02T10:00:00Z" }] };
  assert.deepEqual(priceComparison(drop, 54000), { lastChange: -1000, difference: 1000 });
});

test("stale history is hidden and one observation has no trend", () => {
  assert.equal(priceComparison(history, 50000), null);
  assert.equal(priceComparison({ ...history, currentPaise: 50000 }, 50000), null);
  assert.deepEqual(priceComparison({ ...history, averagePaise: 55000, points: history.points.slice(1) }, 55000),
    { lastChange: null, difference: 0 });
});
