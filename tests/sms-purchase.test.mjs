import assert from "node:assert/strict";
import test from "node:test";
import {
  chunk,
  normalizeSmsNumber,
  parseSmsRecipients,
  smsPages,
  smsPrice,
  toInternational,
} from "../lib/sms-purchase.ts";

test("prices GSM and non-GSM message pages at their multipart boundaries", () => {
  assert.equal(smsPages("a".repeat(160)), 1);
  assert.equal(smsPages("a".repeat(161)), 2);
  assert.equal(smsPages("{".repeat(80)), 1);
  assert.equal(smsPages("{".repeat(81)), 2);
  assert.equal(smsPages("😊".repeat(35)), 1);
  assert.equal(smsPages("😊".repeat(36)), 2);
});

test("normalizes Nigerian numbers and deduplicates equivalent formats", () => {
  assert.equal(normalizeSmsNumber("+234 803 123 4567"), "08031234567");
  assert.equal(toInternational("08031234567"), "2348031234567");
  assert.throws(() => toInternational("8031234567"));
  assert.deepEqual(parseSmsRecipients(["0803 123 4567", "+2348031234567"]), {
    numbers: ["08031234567"],
    invalid: false,
  });
});

test("rejects malformed recipients and chunks without dropping items", () => {
  assert.deepEqual(parseSmsRecipients("08031234567, not-a-number"), {
    numbers: ["08031234567"],
    invalid: true,
  });
  assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]);
  assert.equal(smsPrice(3, 2, 1.25), 7.5);
});
