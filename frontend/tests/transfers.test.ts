import { strict as assert } from "node:assert";
import { test } from "node:test";
import { transferActions, transferState, type Transfer } from "../src/lib/transfers";

const invitation: Transfer = {
  id: 1, bookingId: 9, title: "Live", eventDate: "2027-02-02T12:00:00", seats: 2,
  incoming: true, counterpart: "Guest", state: "PENDING", createdAt: "2027-01-31T12:00:00Z",
  expiresAt: "2027-02-01T12:00:00Z", resolvedAt: null,
};
const deadline = Date.parse(invitation.expiresAt);

test("transfer controls follow the signed-in party", () => {
  assert.deepEqual(transferActions(invitation, deadline - 1), ["ACCEPT", "DECLINE"]);
  assert.deepEqual(transferActions({ ...invitation, incoming: false }, deadline - 1), ["WITHDRAW"]);
});

test("the deadline closes the invitation even before the scheduler runs", () => {
  assert.equal(transferState(invitation, deadline), "EXPIRED");
  assert.deepEqual(transferActions(invitation, deadline), []);
  for (const state of ["DECLINED", "ACCEPTED", "WITHDRAWN", "INVALIDATED"] as const) {
    assert.deepEqual(transferActions({ ...invitation, state }, deadline - 1), []);
    assert.equal(transferState({ ...invitation, state }, deadline), state);
  }
});
