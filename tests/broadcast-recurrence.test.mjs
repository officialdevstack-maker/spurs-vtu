import assert from "node:assert/strict";
import test from "node:test";
import { nextBroadcastOccurrence } from "../lib/broadcast-recurrence.ts";

test("daily recurrences keep local send time across daylight saving changes", () => {
  const next = nextBroadcastOccurrence(
    new Date("2026-03-07T14:30:00.000Z"),
    1,
    "days",
    7,
    "America/New_York",
  );
  assert.equal(next.toISOString(), "2026-03-08T13:30:00.000Z");
});

test("monthly recurrences retain their original day after shorter months", () => {
  const february = nextBroadcastOccurrence(
    new Date("2026-01-31T09:30:00.000Z"),
    1,
    "months",
    31,
    "UTC",
  );
  const march = nextBroadcastOccurrence(february, 1, "months", 31, "UTC");
  assert.equal(february.toISOString(), "2026-02-28T09:30:00.000Z");
  assert.equal(march.toISOString(), "2026-03-31T09:30:00.000Z");
});
