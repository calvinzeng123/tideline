import { DurableObject } from "cloudflare:workers";
import { Room, ROOM_PATH, roomCode, roomSecret } from "./src/room.js";
import { serveReplay } from "./src/media-range.js";

import { MatchDirectory, MatchSeats } from "./src/match-pool.js";
import { MAX_PLAYERS } from "./src/sim.js";
const apiHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/media/") && pathname.endsWith(".mp4") && ["GET", "HEAD"].includes(request.method))
      return serveReplay(request, env.ASSETS);
    if (pathname === "/api/health")
      return Response.json({ ok: true }, { headers: apiHeaders });
    if (
      ["/api/rooms", "/api/match"].includes(pathname) &&
      request.method === "OPTIONS"
    )
      return new Response(null, { status: 204, headers: apiHeaders });
    if (pathname === "/api/match" && request.method === "POST") {
      const slot = await env.ROOMS.getByName(
        "public-match-directory-v3",
      ).findMatch();
      return Response.json(slot, { status: 201, headers: apiHeaders });
    }
    if (pathname === "/api/rooms" && request.method === "POST") {
      for (let i = 0; i < 4; i++) {
        const code = roomCode(),
          ownerKey = roomSecret();
        if (await env.ROOMS.getByName(code).reserve(code, ownerKey)) {
          return Response.json(
            { code, ownerKey, capacity: MAX_PLAYERS },
            { status: 201, headers: apiHeaders },
          );
        }
      }
      return Response.json(
        { error: "创建失败，请重试" },
        { status: 503, headers: apiHeaders },
      );
    }
    const room = ROOM_PATH.exec(pathname);
    if (room) return env.ROOMS.getByName(room[1]).fetch(request);
    return env.ASSETS.fetch(request);
  },
};

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    this.reservation = null;
    this.matchSeats = new MatchSeats();
    this.directory = null;
    ctx.blockConcurrencyWhile(async () => {
      this.reservation = await ctx.storage.get("reservation");
      if (this.reservation?.publicMatch)
        this.publicMeta = {
          code: this.reservation.code,
          ownerKey: this.reservation.ownerKey,
        };
    });
  }

  async findMatch() {
    if (!this.directory) {
      this.directory = Promise.resolve(
        this.ctx.storage.get("publicRooms"),
      ).then((codes) => new MatchDirectory(codes));
    }
    const dir = await this.directory;
    const claim = (code) => this.env.ROOMS.getByName(code).claimMatch();
    const create = async () => {
      for (let i = 0; i < 8; i++) {
        const code = roomCode(),
          room = this.env.ROOMS.getByName(code);
        if (await room.reserve(code, roomSecret(), true))
          return (await room.claimMatch()).slot;
      }
      throw new Error("无法分配房间");
    };
    return dir.find(claim, create, (codes) =>
      this.ctx.storage.put("publicRooms", codes),
    );
  }

  claimMatch() {
    if (
      !this.publicMeta ||
      (!this.room && !(this.reservation?.expires > Date.now()))
    )
      return { exists: false };
    return {
      exists: true,
      slot: this.matchSeats.take(
        this.room?.peers.size || 0,
        this.room?.game.capacity ?? MAX_PLAYERS,
      )
        ? {
            ...this.publicMeta,
            capacity: this.room?.game.capacity ?? MAX_PLAYERS,
          }
        : null,
    };
  }

  async reserve(code, ownerKey, publicMatch = false) {
    if (this.room || this.reservation?.expires > Date.now()) return false;
    const reservation = {
      code,
      ownerKey,
      publicMatch,
      expires: Date.now() + 60000,
    };
    await this.ctx.storage.put("reservation", reservation);
    await this.ctx.storage.setAlarm(reservation.expires);
    this.reservation = reservation;
    if (publicMatch) this.publicMeta = { code, ownerKey };
    return true;
  }

  async alarm() {
    await this.ctx.storage.delete("reservation");
    this.reservation = null;
    if (this.room && !this.room.peers.size) this.room = null;
  }

  fetch(request) {
    if (
      request.method !== "GET" ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket"
    ) {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    if (!this.room) {
      if (!this.reservation || this.reservation.expires <= Date.now())
        return new Response("Room expired", { status: 404 });
      const { code, ownerKey } = this.reservation;
      this.room = new Room(code, ownerKey, () => {
        this.room = null;
        this.publicMeta = null;
        this.reservation = null;
        this.ctx.waitUntil(this.ctx.storage.delete("reservation"));
      });
      this.room.game.publicMatch = Boolean(this.publicMeta);
    }
    // Standard WebSockets keep this transient simulation in memory until the last player leaves.
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.room.attach(server);
    return new Response(null, { status: 101, webSocket: client });
  }
}
