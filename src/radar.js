import { flightTime } from "./pressure.js";
import {drawCabinRadar} from "./cabin-radar.js";
import { drawCourseRadar } from "./course-radar.js";
import { isCourse } from "./course.js";
import {CABIN_ID, isCabinRide} from "./cabin.js";
import {flightFrame,FLIGHT_SECTIONS} from "./flight.js";
import {localWeather} from "./evolving-hazards.js";
import {
  CELL,
  visibleGround,
  CRACK_LEAD,
  faultShift,
} from "./ground-collapse.js";
import { getMap } from "./terrain.js";
import { hazardFor } from "./hazard-view.js";
import { createRadarExposure } from "./radar-exposure.js";

const shades = {
  safe: [75, 96, 73],
  harbor: [79, 93, 96],
  farm: [98, 108, 69],
  quarry: [90, 85, 83],
  freight: [87, 91, 80],
  research: [78, 93, 85],
  gorge: [110, 89, 70],
  forest: [58, 84, 62],
  downtown: [95, 101, 104],
  oldtown: [109, 90, 78],
  tramway: [84, 96, 94],
  shipyard: [83,96,101],
  hillside: [108,96,76],
};
export function radar(canvas) {
  const size = canvas.width,
    mid = size / 2,
    large = size > 300;
  const ctx = canvas.getContext("2d"),
    base = document.createElement("canvas");
  base.width = base.height = size;
  const overlay = document.createElement("canvas");
  let map,
    currentKey,
    exposure,
    scale,
    lastTileTick = -1,
    lastRevision = -1,
    pixels,
    dry,
    remainingLand = Infinity,
    zoom = 1;
  function prepareFailures(state) {
    const plan = visibleGround(map, state),
      tick = Math.floor(state.collapse.t * 6);
    if (!plan) return;
    if (lastTileTick !== tick || lastRevision !== plan.revision) {
      lastRevision = plan.revision;
      lastTileTick = tick;
      if (overlay.width !== plan.side) {
        overlay.width = overlay.height = plan.side;
        pixels = overlay.getContext("2d").createImageData(plan.side, plan.side);
      }
      if (!dry) {
        dry = Array.from(plan.fails, (_, i) => {
          const z = (Math.floor(i / plan.side) - plan.half + 0.5) * CELL;
          const x = ((i % plan.side) - plan.half + 0.5) * CELL + faultShift(z);
          return map.groundHeight(x, z) > -0.9;
        });
      }
      remainingLand = 0;
      for (let i = 0; i < plan.fails.length; i++) {
        const left = plan.fails[i] - state.collapse.t,
          o = i * 4;
        const failed = left <= 0;
        if (dry[i] && !failed) remainingLand++;
        pixels.data[o] = failed ? 18 : 255;
        pixels.data[o + 1] = failed ? 48 : 175;
        pixels.data[o + 2] = failed ? 57 : 68;
        pixels.data[o + 3] = failed
          ? 255
          : dry[i] && left <= CRACK_LEAD
            ? 229
            : 0;
      }
      overlay.getContext("2d").putImageData(pixels, 0, 0);
    }
    return plan;
  }
  function drawFailures(plan) {
    ctx.imageSmoothingEnabled = false;
    for (let row = 0; row < plan.side; row++) {
      const z = (row - plan.half) * CELL,
        x = -plan.half * CELL + faultShift(z);
      ctx.save();
      ctx.translate(screen(x), screen(z));
      ctx.transform(
        1,
        0,
        (faultShift(z + CELL) - faultShift(z)) / CELL,
        1,
        0,
        0,
      );
      ctx.drawImage(
        overlay,
        0,
        row,
        plan.side,
        1,
        0,
        0,
        plan.side * CELL * scale,
        CELL * scale + 0.2,
      );
      ctx.restore();
    }
    ctx.imageSmoothingEnabled = true;
  }
  const screen = (n) => mid + n * scale;
  // Coarse ground heights for painting the rising sea of a cycle round.
  let heights = null;
  const FLOOD_RES = 64;
  function floodGrid() {
    heights = new Float32Array(FLOOD_RES * FLOOD_RES);
    for (let j = 0; j < FLOOD_RES; j++)
      for (let i = 0; i < FLOOD_RES; i++)
        heights[j * FLOOD_RES + i] = map.groundHeight(((i + 0.5) * size / FLOOD_RES - mid) / scale, ((j + 0.5) * size / FLOOD_RES - mid) / scale);
  }
  function drawLivingMap(state) {
    const rise = state.phase === "impact" ? state.hazard?.seaRise || 0 : 0;
    if (rise > 0) {
      if (!heights) floodGrid();
      const cell = size / FLOOD_RES;
      ctx.fillStyle = "#1d6f8ccc";
      for (let j = 0; j < FLOOD_RES; j++)
        for (let i = 0; i < FLOOD_RES; i++)
          if (heights[j * FLOOD_RES + i] < rise) ctx.fillRect(i * cell, j * cell, cell + 0.4, cell + 0.4);
    }
    for (const s of state.sinkholes ?? []) {
      const open = state.elapsed >= s.at;
      ctx.beginPath();
      ctx.arc(screen(s.x), screen(s.z), Math.max(2, s.r * scale), 0, Math.PI * 2);
      if (open) {
        ctx.fillStyle = "#050607";
        ctx.fill();
      }
      ctx.strokeStyle = open ? "#7b5a45" : "#ffa23a";
      ctx.lineWidth = open ? 1 : 1.6;
      ctx.stroke();
    }
  }
  function build(state, key) {
    currentKey = key;
    heights = null;
    lastTileTick = -1;
    dry = null;
    map = getMap(state.seed, state.flight ? "flight" : state.mapKind);
    scale = mid / (map.radius + 4);
    const g = base.getContext("2d"),
      res = large ? 192 : 96,
      image = g.createImageData(res, res);
    exposure = createRadarExposure(map, large ? 148 : 90);
    const color = shades[map.id] || shades[map.styleId] || shades.freight;
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const x = ((i * size) / res - mid) / scale,
          z = ((j * size) / res - mid) / scale,
          h = map.groundHeight(x, z),
          p = (j * res + i) * 4;
        const shadow = Math.min(38, Math.max(-9, h * 1.3));
        const line = h > 0 && h % 4 < 0.37 ? 18 : 0;
        for (let ch = 0; ch < 3; ch++)
          image.data[p + ch] =
            h <= 0 ? [20, 48, 56][ch] : color[ch] + shadow + line;
        image.data[p + 3] = 255;
      }
    }
    const half = document.createElement("canvas");
    half.width = half.height = res;
    half.getContext("2d").putImageData(image, 0, 0);
    g.drawImage(half, 0, 0, size, size);
    g.strokeStyle = "#d4cba178";
    g.lineCap = "round";
    for (const s of map.roads || []) {
      g.lineWidth = Math.max(1, s.width * scale);
      g.beginPath();
      g.moveTo(screen(s.a.x), screen(s.a.z));
      g.lineTo(screen(s.b.x), screen(s.b.z));
      g.stroke();
    }
  }
  function hazardMark(x, z, color, symbol) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    ctx.save();
    ctx.translate(screen(x), screen(z));
    ctx.scale(1 / zoom, 1 / zoom);
    ctx.fillStyle = color;
    ctx.font = "bold " + (large ? 17 : 12) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(symbol, 0, 0);
    ctx.restore();
  }
  function trace(ax, az, bx, bz, color, width) {
    ctx.strokeStyle=color;
    ctx.lineWidth=width / zoom;
    ctx.beginPath();
    ctx.moveTo(screen(ax),screen(az));
    ctx.lineTo(screen(bx),screen(bz));
    ctx.stroke();
  }
  return (state, selfId, yaw) => {
    if (isCabinRide(state.flight)) return drawCabinRadar(ctx,size,state,selfId,yaw);
    if (isCourse(state.flight)) return drawCourseRadar(ctx,size,state,selfId,yaw,large,state.course?.warden===selfId ? radar.focus : null);
    const key = (state.flight || state.mapKind) + "/" + state.seed;
    if (key !== currentKey) build(state, key);
    const collapse = state.mapKind === "field" ? state.collapse : null,
      self = state.players.find((p) => p.id === selfId);
    const plan = collapse && prepareFailures(state);
    ctx.save();
    ctx.fillStyle = "#123039";
    ctx.fillRect(0, 0, size, size);
    zoom = 1;
    if (collapse && !large && self) {
      const halfWidth = Math.min(37, 13 + 3 * Math.sqrt(remainingLand));
      zoom = (map.radius + 4) / halfWidth;
      ctx.translate(mid - screen(self.x) * zoom, mid - screen(self.z) * zoom);
      ctx.scale(zoom, zoom);
    }
    ctx.drawImage(base, 0, 0);
    if (state.mapKind === "field" && !state.flight) drawLivingMap(state);
    for (const b of map.buildings || []) {
      const lost = state.destroyed?.[b.propId] || state.destroyed?.[b.id],
        w = b.w * scale,
        d = b.d * scale;
      ctx.save();
      ctx.translate(screen(b.x), screen(b.z));
      ctx.rotate(-b.rot);
      ctx.fillStyle = lost ? "#524742" : "#d5dbcbba";
      ctx.fillRect(-w / 2, -d / 2, w, d);
      if (large) {
        ctx.strokeStyle = lost ? "#d67b58" : "#48554e";
        ctx.lineWidth = 1;
        ctx.strokeRect(-w / 2, -d / 2, w, d);
      }
      ctx.restore();
      if (large && !lost) {
        const door = b.door;
        ctx.fillStyle = state.doors?.[door.id] ? "#a1e2b2" : "#8d6339";
        ctx.fillRect(screen(door.x) - 2, screen(door.z) - 2, 4, 4);
      }
    }
    if (plan) drawFailures(plan);
    if (state.flight) {
      const frame=flightFrame(state.flight,state.seed,state.phase==="impact"?flightTime(state,state.elapsed):-1);
      ctx.save();
      ctx.beginPath();
      for (const section of FLIGHT_SECTIONS) {
        const polygon=section.slice();
        const signed=polygon.reduce((a,[x,z],i)=>{const q=polygon[(i+1)%polygon.length];return a+x*q[1]-q[0]*z},0);
        if(signed<0) polygon.reverse();
        polygon.forEach(([x,z],i)=>i?ctx.lineTo(screen(x),screen(z)):ctx.moveTo(screen(x),screen(z)));
        ctx.closePath();
      }
      ctx.clip();
      for (const w of frame.warnings) {
        ctx.fillStyle=w.style==="mint"?"#78eab8aa":"#ff973f88";
        ctx.fillRect(screen(w.x-w.w/2),screen(w.z-w.d/2),w.w*scale,w.d*scale);
      }
      for (const b of frame.bodies) {
        ctx.strokeStyle="#ffda78"; ctx.lineWidth=1.8;
        ctx.fillStyle="#ffb561";
        if (b.shape==="ring" || b.shape==="sphere") {
          ctx.beginPath();ctx.arc(screen(b.x),screen(b.z),b.r*scale,0,2*Math.PI);
          if(b.shape==="sphere")ctx.fill();else ctx.stroke();
        } else if (b.shape==="bar") {
          const dx=Math.cos(b.angle)*b.length/2, dz=Math.sin(b.angle)*b.length/2;
          trace(b.x-dx,b.z-dz,b.x+dx,b.z+dz,"#ffce64",2.1);
        } else ctx.fillRect(screen(b.x-b.w/2),screen(b.z-b.d/2),b.w*scale,b.d*scale);
      }
      if (frame.wind) {
        const {dx,dz}=frame.wind;
        for(const x of [-12,0,12]) for(const z of [-8,3,14]) {
          trace(x-2*dx,z-2*dz,x+2*dx,z+2*dz,"#a7eff4",2);
          trace(x+2*dx,z+2*dz,x+.7*dx-dz,z+.7*dz+dx,"#a7eff4",1.5);
        }
      }
      ctx.restore();
    }
    const layer=exposure.paint(state);
    if (layer) ctx.drawImage(layer,0,0,size,size);
    const wind=hazardFor(state,"tornado"), electric=hazardFor(state,"lightning"),
      slide=hazardFor(state,"landslide"), quake=hazardFor(state,"quake");
    if (wind) {
      hazardMark(wind.twisterX,wind.twisterZ,"#ffb77c","≋");
      if(wind.satellite) hazardMark(wind.satellite.x,wind.satellite.z,"#f8ddb9","≋");
    }
    if (electric?.strike && electric.strike.time < .75) {
      const bolt=electric.strike;
      hazardMark(bolt.x,bolt.z,bolt.time<0?"#d7baff":"#ffffff","ϟ");
    }
    if (slide?.slide) {
      const source=slide.slide;
      if(source.branch) {
        for(const [index,chute] of [source,source.branch].entries()){
          const tint=index===source.activeLane?"#ffb268":"#af9885";
          trace(chute.x,chute.z,chute.x+chute.dx*(chute.run||17),chute.z+chute.dz*(chute.run||17),tint,large?2.2:1.3);
          hazardMark(chute.x,chute.z,tint,"◈");
        }
      } else {
        const run = source.run || 18;
        trace(source.x,source.z,source.x+source.dx*run,source.z+source.dz*run,"#d99b65",large?2:1.3);
        hazardMark(source.x,source.z,"#ffbb75","◈");
      }
      for (const rock of state.debris || []) {
        if (rock.kind !== "slide") continue;
        trace(rock.x-rock.vx*.48,rock.z-rock.vz*.48,rock.x,rock.z,"#d2996b",large?2:1.2);
        const r=Math.max(1.15/zoom, Math.min(3.8/zoom,rock.radius*scale));
        ctx.fillStyle="#ffc17e";ctx.beginPath();ctx.arc(screen(rock.x),screen(rock.z),r,0,Math.PI*2);ctx.fill();
      }
    }
    if (quake?.quake) {
      hazardMark(quake.quake.x,quake.quake.z,"#e9bf88","⌁");
      if (state.phase === "warning" && quake.quake.runout) {
        const source = quake.quake.runout;
        for (const lane of [source,source.branch].filter(Boolean)) {
          trace(lane.x,lane.z,lane.x+lane.dx*lane.run,lane.z+lane.dz*lane.run,"#c99565",large?1.8:1.1);
          hazardMark(lane.x,lane.z,"#c99565","◈");
        }
      }
      for (const e of quake.events || []) {
        if (e.type !== "rock" || e.time > .35) continue;
        trace(e.sourceX,e.sourceZ,e.x,e.z,"#f3b177",large?2:1.3);
        hazardMark(e.sourceX,e.sourceZ,"#f3b177","◈");
      }
      const a=quake.quake.aftershock;
      if(a && state.phase==="impact" && state.elapsed>=a.onset && state.elapsed<a.onset+4.4){
        trace(a.x,a.z,a.x+a.dx*19,a.z+a.dz*19,"#ef9a67",large?2.4:1.4);
        hazardMark(a.x,a.z,"#ff925c","⌁");
      }
    }
    if (state.phase==="impact") {
      for (const h of [state.hazard,state.secondaryHazard]) for (const e of h?.localEvents || []) {
        const def=localWeather[e.kind];
        if (!def) continue;
        const dx=e.dx*e.length,dz=e.dz*e.length;
        trace(e.x-dx,e.z-dz,e.x+dx,e.z+dz,def.color,large?2.2:1.4);
        hazardMark(e.x,e.z,def.color,def.symbol);
      }
    }
    if (large && state.phase==="impact")
      for (const body of state.debris || []) {
        if (body.kind === "slide") continue;
        ctx.fillStyle="#d5c9ba";ctx.fillRect(screen(body.x)-1,screen(body.z)-1,2,2);
      }
    for (const signal of state.signals || []) {
      const x = screen(signal.x),
        y = screen(signal.z);
      ctx.save();
      ctx.strokeStyle = signal.kind === "danger" ? "#ff8b69" : "#dfff88";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, large ? 8 : 5.5, 0, Math.PI * 2);
      ctx.moveTo(x, y - 3);
      ctx.lineTo(x, y + 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of state.players) {
      if (p.spectating && state.mapKind === "field") continue;
      ctx.save();
      ctx.translate(screen(p.x), screen(p.z));
      ctx.scale(1 / zoom, 1 / zoom);
      ctx.fillStyle = !p.alive
        ? "#ff9f7e"
        : p.id === selfId
          ? "#f2ffe3"
          : "#73deff";
      ctx.beginPath();
      if (p.id === selfId) {
        ctx.rotate(-yaw);
        ctx.moveTo(0, -7);
        ctx.lineTo(5, 5);
        ctx.lineTo(0, 3);
        ctx.lineTo(-5, 5);
        ctx.closePath();
      } else ctx.arc(0, 0, 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#eff7e7";
    ctx.fillText("N", mid, 17);
  };
}
