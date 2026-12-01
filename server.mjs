import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { Room, ROOM_PATH, roomCode, roomSecret } from "./src/room.js";
import { mediaRange } from "./src/media-range.js";

import { MatchDirectory, MatchSeats } from "./src/match-pool.js";
const matchDirectory = new MatchDirectory();
const root = fileURLToPath(new URL("./dist/", import.meta.url));
const roomMap = new Map();
const ws = new WebSocketServer({ noServer: true, maxPayload: 1024 });
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".avif": "image/avif",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".ktx2": "image/ktx2",
  ".hdr": "application/octet-stream",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".glb": "model/gltf-binary",
};
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "Content-Type",
  "cache-control": "no-store",
  "content-type": "application/json",
};

function createRoom(publicMatch) {
  let code;
  do {
    code = roomCode();
  } while (roomMap.has(code));
  const ownerKey = roomSecret();
  const room = new Room(code, ownerKey, () => roomMap.delete(code));
  room.game.publicMatch = publicMatch;
  if (publicMatch) room.matchSeats = new MatchSeats();
  roomMap.set(code, room);
  const expiry = setTimeout(() => {
    if (!room.peers.size && roomMap.get(code) === room) roomMap.delete(code);
  }, 60000);
  expiry.unref();
  return { code, ownerKey, capacity: room.game.capacity };
}
function claimRoom(code) {
  const room = roomMap.get(code);
  if (!room?.game.publicMatch) return { exists: false };
  return {
    exists: true,
    slot: room.matchSeats.take(room.peers.size, room.game.capacity)
      ? { code, ownerKey: room.ownerKey, capacity: room.game.capacity }
      : null,
  };
}
const http = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (
      url.pathname === "/api/lan" &&
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        request.socket.remoteAddress,
      )
    ) {
      const interfaces = Object.entries(networkInterfaces()).sort(
        ([a], [b]) => Number(b === "en0") - Number(a === "en0"),
      );
      const addresses = interfaces.flatMap(([, list]) =>
        (list || [])
          .filter((ip) => ip.family === "IPv4" && !ip.internal)
          .map((ip) => ip.address),
      );
      const local =
        addresses.find((ip) =>
          /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip),
        ) || addresses[0];
      response
        .writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify({ address: local || null }));
      return;
    }
    if (url.pathname === "/api/health") {
      response.writeHead(200, headers).end('{"ok":true}');
      return;
    }
    if (
      ["/api/rooms", "/api/match"].includes(url.pathname) &&
      request.method === "OPTIONS"
    ) {
      response.writeHead(204, headers).end();
      return;
    }
    if (url.pathname === "/api/match" && request.method === "POST") {
      const slot = await matchDirectory.find(
        claimRoom,
        () => claimRoom(createRoom(true).code).slot,
      );
      response.writeHead(201, headers).end(JSON.stringify(slot));
      return;
    }
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const allocation = createRoom(false);
      response.writeHead(201, headers).end(JSON.stringify(allocation));
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405).end();
      return;
    }
    const pathname = decodeURIComponent(url.pathname);
    const file = resolve(
      root,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (!file.startsWith(resolve(root) + sep)) {
      response.writeHead(404).end();
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const fileHeaders = {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": pathname.startsWith("/assets/")
        ? "public,max-age=31536000,immutable"
        : "no-cache",
    };
    let selection;
    if (extname(file) === ".mp4") {
      fileHeaders["Accept-Ranges"] = "bytes";
      const range = request.headers.range;
      if (range) {
        selection = mediaRange(range, info.size);
        if (!selection) {
          response.writeHead(416, { "Content-Range": "bytes */" + info.size }).end();
          return;
        }
        const { start, end } = selection;
        fileHeaders["Content-Range"] = "bytes " + start + "-" + end + "/" + info.size;
        fileHeaders["Content-Length"] = end - start + 1;
      }
    }
    response.writeHead(selection ? 206 : 200, fileHeaders);
    if (request.method === "HEAD") response.end();
    else
      createReadStream(file, selection)
        .on("error", () => response.destroy())
        .pipe(response);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
});

http.on("upgrade", (request, socket, head) => {
  const match = ROOM_PATH.exec((request.url || "").split("?")[0]);
  const room = match && roomMap.get(match[1]);
  if (!room) {
    socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
    return;
  }
  ws.handleUpgrade(request, socket, head, (peer) => room.attach(peer));
});

const port = Number(process.env.PORT || 4173);
http.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("TIDELINE listening on port " + http.address().port),
);
