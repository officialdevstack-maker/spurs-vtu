import assert from "node:assert/strict";
import test from "node:test";
import { backblazeRegionFromEndpoint } from "../lib/storage-region.ts";

test("infers the Backblaze region from regional and bucket-specific endpoints", () => {
  assert.equal(backblazeRegionFromEndpoint("https://s3.us-east-005.backblazeb2.com"), "us-east-005");
  assert.equal(
    backblazeRegionFromEndpoint("https://app-1.s3.us-east-005.backblazeb2.com"),
    "us-east-005",
  );
});

test("does not infer a Backblaze region from other S3-compatible endpoints", () => {
  assert.equal(backblazeRegionFromEndpoint("https://account.r2.cloudflarestorage.com"), null);
});
