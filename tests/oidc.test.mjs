import assert from "node:assert/strict";
import test from "node:test";
import { claimsFrom } from "../lib/api/oidc.ts";

test("reads names from supported OIDC profile claim formats", () => {
  assert.equal(claimsFrom({ sub: "1", name: "Ada Lovelace" })?.name, "Ada Lovelace");
  assert.equal(claimsFrom({ sub: "1", fullname: "Ada Lovelace" })?.name, "Ada Lovelace");
  assert.equal(claimsFrom({ sub: "1", given_name: "Ada", family_name: "Lovelace" })?.name, "Ada Lovelace");
});

test("does not accept an OIDC profile without a subject", () => {
  assert.equal(claimsFrom({ name: "Ada Lovelace" }), null);
});
