import { test } from "node:test";
import assert from "node:assert/strict";
import { serveReplay } from "../src/media-range.js";

test("mobile replay probes, seeks and resumes receive the requested media bytes", async () => {
  const film = Uint8Array.from({ length: 32 }, (_, i) => i);
  const assets = {
    fetch(request) {
      assert.equal(request.headers.get("Range"), null);
      return new Response(request.method === "HEAD" ? null : film, {
        headers: {
          "Content-Type": "video/mp4",
          "Content-Length": String(film.length),
          ETag: '"v5"',
        },
      });
    },
  };
  const fetchRange = (range, extra = {}, method = "GET") =>
    serveReplay(
      new Request("https://game.test/media/replay.mp4", {
        method,
        headers: { ...(range && { Range: range }), ...extra },
      }),
      assets,
    );
  for (const [header, start, end] of [
    ["bytes=0-1", 0, 1],
    ["bytes=8-14", 8, 14],
    ["bytes=27-", 27, 31],
    ["bytes=-6", 26, 31],
    ["bytes=30-999", 30, 31],
  ]) {
    const result = await fetchRange(header);
    assert.equal(result.status, 206);
    assert.equal(
      result.headers.get("Content-Range"),
      `bytes ${start}-${end}/32`,
    );
    assert.equal(result.headers.get("Content-Length"), String(end - start + 1));
    assert.deepEqual(
      new Uint8Array(await result.arrayBuffer()),
      film.slice(start, end + 1),
    );
  }
  const invalid = await fetchRange("bytes=48-");
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("Content-Range"), "bytes */32");
  const full = await fetchRange("bytes=4-7", { "If-Range": '"older"' });
  assert.equal(full.status, 200);
  assert.deepEqual(new Uint8Array(await full.arrayBuffer()), film);
  const head = await fetchRange(undefined, {}, "HEAD");
  assert.equal(head.headers.get("Accept-Ranges"), "bytes");
  assert.equal(head.headers.get("Content-Length"), "32");
  assert.equal(head.body, null);
});
