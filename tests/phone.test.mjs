import assert from "node:assert/strict";
import test from "node:test";
import { normalizePhone, PHONE_PATTERN } from "../lib/phone.ts";

test("normalizes local and international Nigerian phone numbers for providers", () => {
  for (const input of ["0803 123 4567", "+234 803 123 4567", "234-803-123-4567"]) {
    const normalized = normalizePhone(input);
    assert.equal(normalized, "08031234567");
    assert.equal(PHONE_PATTERN.test(normalized), true);
  }
});

test("does not accept incomplete Nigerian phone numbers after normalization", () => {
  assert.equal(PHONE_PATTERN.test(normalizePhone("803 123 4567")), false);
  assert.equal(PHONE_PATTERN.test(normalizePhone("0703 123 456")), false);
});
