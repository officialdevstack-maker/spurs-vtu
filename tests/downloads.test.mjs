import assert from "node:assert/strict";
import test from "node:test";
import { extractYoutubeId, formatBytes } from "../lib/downloads.ts";

test("extracts YouTube IDs from supported URL forms and bare IDs", () => {
  const id = "abcdefghijk";
  assert.equal(extractYoutubeId(id), id);
  assert.equal(extractYoutubeId(`https://youtu.be/${id}`), id);
  assert.equal(extractYoutubeId(`https://www.youtube.com/watch?v=${id}`), id);
  assert.equal(extractYoutubeId(`https://youtube.com/shorts/${id}`), id);
  assert.equal(extractYoutubeId(`https://youtube-nocookie.com/embed/${id}`), id);
});

test("rejects malformed or lookalike YouTube URLs", () => {
  assert.equal(extractYoutubeId("https://youtube.com.evil.example/watch?v=abcdefghijk"), null);
  assert.equal(extractYoutubeId("https://youtu.be.evil.example/abcdefghijk"), null);
  assert.equal(extractYoutubeId("ftp://youtube.com/watch?v=abcdefghijk"), null);
  assert.equal(extractYoutubeId("https://youtu.be/short"), null);
});

test("formats APK file sizes for the public download page", () => {
  assert.equal(formatBytes(1024), "1 KB");
  assert.equal(formatBytes(1024 * 1024), "1.0 MB");
  assert.equal(formatBytes(12 * 1024 * 1024), "12.0 MB");
});
