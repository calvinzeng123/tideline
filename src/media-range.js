// Browsers request the first two bytes to probe a video, then open a range near the seek point.
export function mediaRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || !(match[1] || match[2]) || size < 1) return null;
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!Number.isSafeInteger(start) || start < 0 || end < start) return null;
  return { start, end };
}

export async function serveReplay(request, assets) {
  const sourceHeaders = new Headers(request.headers);
  const range = sourceHeaders.get("Range");
  const validator = sourceHeaders.get("If-Range");
  sourceHeaders.delete("Range");
  sourceHeaders.delete("If-Range");
  const asset = await assets.fetch(
    new Request(request, { headers: sourceHeaders }),
  );
  if (asset.status !== 200) return asset;
  const headers = new Headers(asset.headers);
  headers.set("Accept-Ranges", "bytes");
  if (
    !range ||
    request.method === "HEAD" ||
    (validator &&
      validator !== headers.get("ETag") &&
      validator !== headers.get("Last-Modified"))
  )
    return new Response(asset.body, { status: 200, headers });

  const file = await asset.blob();
  const bytes = mediaRange(range, file.size);
  if (!bytes) {
    headers.set("Content-Range", "bytes */" + file.size);
    headers.set("Content-Length", "0");
    return new Response(null, { status: 416, headers });
  }
  const { start, end } = bytes;
  headers.set("Content-Range", `bytes ${start}-${end}/${file.size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
