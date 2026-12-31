import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseTarget, unreadCount } from "../src/lib/priceAlerts";

test("targets convert rupees to exact paise and must undercut the current fare", () => {
  assert.equal(parseTarget("0.29", 30), 29);
  assert.equal(parseTarget(" 500.5 ", 50100), 50050);
  assert.equal(parseTarget("500", 50001), 50000);
  for (const value of ["500", "501", "0", "-1", "5.001", "1e2", "", "5,0"]) {
    assert.equal(parseTarget(value, 50000), null);
  }
});

test("only unseen matches count toward the bell", () => {
  const item = { id:1, eventId:2, title:"Film", venue:"Hall", eventDate:"2030-01-01",
    currentPaise:100, targetPaise:80, matchedPaise:80, matchedAt:"2026-01-01", seen:false };
  assert.equal(unreadCount([item, {...item,seen:true}, {...item,matchedPaise:null,matchedAt:null}]), 1);
});
