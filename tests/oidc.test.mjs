import assert from "node:assert/strict";
import test from "node:test";
import { claimsFrom, mergeOidcClaims } from "../lib/api/oidc-claims.ts";

test("reads names from supported OIDC profile claim formats", () => {
  assert.equal(claimsFrom({ sub: "1", name: "Ada Lovelace" })?.name, "Ada Lovelace");
  assert.equal(claimsFrom({ sub: "1", fullname: "Ada Lovelace" })?.name, "Ada Lovelace");
  assert.equal(claimsFrom({ sub: "1", given_name: "Ada", family_name: "Lovelace" })?.name, "Ada Lovelace");
});

test("does not accept an OIDC profile without a subject", () => {
  assert.equal(claimsFrom({ name: "Ada Lovelace" }), null);
});

test("enriches access-token claims with matching UserInfo profile details", () => {
  assert.deepEqual(
    mergeOidcClaims({ sub: "1" }, { sub: "1", name: "Ada Lovelace", email: "ada@example.com" }),
    { sub: "1", name: "Ada Lovelace", username: undefined, email: "ada@example.com", phone: undefined },
  );
});

test("rejects UserInfo claims for a different subject", () => {
  assert.equal(mergeOidcClaims({ sub: "1" }, { sub: "2", name: "Ada Lovelace" }), null);
});
