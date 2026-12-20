// Instruments and screens: compass tape, speed/altitude tapes, throttle,
// fuel and hull gauges, artificial horizon, route progress, warnings, and
// the title / pause / debrief panels. Everything a pilot reads at a glance.
import { COLORS, MISSIONS, PLANE } from './config.js';
import { terrainHeight } from './terrain.js';
import { clamp, PHASE } from './world.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function drawHud(ctx, W, H, world, t) {
  const p = world.plane;
  ctx.textBaseline = 'middle';
  compassTape(ctx, W, world);
  speedTape(ctx, W, H, world);
  altitudeTape(ctx, W, H, world);
  missionPanel(ctx, W, world);
  gauges(ctx, W, H, world);
  horizonBall(ctx, W, H, world);
  routeBar(ctx, W, H, world);
  targetArrow(ctx, W, H, world, t);
  warnings(ctx, W, H, world, t);
  if (world.messageT > 0) banner(ctx, W, H, world.message);
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size, color = COLORS.paper, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function compassTape(ctx, W, world) {
  const w = Math.min(460, W * 0.44), x = W / 2 - w / 2, y = 14, h = 40;
  panel(ctx, x, y, w, h, 10);
  const hdg = world.headingDeg;
  const pxPerDeg = w / 90;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = W / 2 + (Math.round(hdg / 5) * 5 + d - hdg) * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = 'rgba(255,247,232,0.8)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(tx, y + h - 8); ctx.lineTo(tx, y + h - (major ? 18 : 13)); ctx.stroke();
    if (major) {
      const name = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10).padStart(2, '0');
      label(ctx, name, tx, y + 13, 13, deg === 90 ? COLORS.goldHot : COLORS.paper, 'center');
    }
  }
  ctx.restore();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 2); ctx.lineTo(W / 2 + 7, y + 2); ctx.lineTo(W / 2, y + 11);
  ctx.closePath(); ctx.fill();
  label(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + h + 15, 14, COLORS.paper, 'center');
}

function tape(ctx, x, y, h, value, step, fmt, title, dangerBelow = null) {
  const w = 86;
  panel(ctx, x, y, w, h, 10);
  label(ctx, title, x + w / 2, y + 15, 11, 'rgba(255,247,232,0.75)', 'center');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 26, w - 6, h - 32, 8); ctx.clip();
  const pxPer = (h - 40) / (step * 4);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 3; v <= base + step * 3; v += step) {
    const ty = y + h / 2 + 8 - (v - value) * pxPer;
    ctx.strokeStyle = dangerBelow !== null && v < dangerBelow ? COLORS.red : 'rgba(255,247,232,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 10, ty); ctx.lineTo(x + 26, ty); ctx.stroke();
    label(ctx, fmt(v), x + w - 10, ty, 12.5, 'rgba(255,247,232,0.85)', 'right', 600);
  }
  ctx.restore();
  // Current-value window in the middle.
  ctx.fillStyle = 'rgba(255,197,61,0.92)';
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 6, w - 12, 30, 7); ctx.fill();
  label(ctx, fmt(value, true), x + w / 2, y + h / 2 + 9, 18, COLORS.ink, 'center', 800);
}

function speedTape(ctx, W, H, world) {
  const knots = world.plane.speed * 1.944;
  tape(ctx, 16, H * 0.30, Math.min(250, H * 0.36), knots, 20,
    (v, exact) => String(Math.max(0, Math.round(exact ? v : v / 10) * (exact ? 1 : 10))), 'SPEED KT',
    PLANE.stallSpeed * 1.944);
}

function altitudeTape(ctx, W, H, world) {
  const feet = world.plane.y * 3.281;
  tape(ctx, W - 102, H * 0.30, Math.min(250, H * 0.36), feet, 200,
    (v, exact) => String(Math.max(0, Math.round(exact ? v : v))), 'ALT FT');
  const vs = Math.round(world.plane.vy * 196.85);
  label(ctx, `VS ${vs >= 0 ? '+' : ''}${vs}`, W - 59, H * 0.30 + Math.min(250, H * 0.36) + 18, 13,
    Math.abs(vs) > 1400 ? COLORS.red : COLORS.paper, 'center');
  const agl = Math.max(0, Math.round((world.plane.y - terrainHeight(world.plane.x, world.plane.z, world.runwayZ)) * 3.281));
  label(ctx, `AGL ${agl} ft`, W - 59, H * 0.30 + Math.min(250, H * 0.36) + 40, 12.5, agl < 160 ? COLORS.goldHot : 'rgba(255,247,232,0.85)', 'center');
}

function missionPanel(ctx, W, world) {
  const w = 252, x = 16, y = 14;
  panel(ctx, x, y, w, 86);
  label(ctx, world.mission.short.toUpperCase(), x + 14, y + 19, 13, COLORS.goldHot);
  label(ctx, `SCORE ${world.score.toLocaleString('en-US')}`, x + w - 14, y + 19, 15, COLORS.paper, 'right', 800);
  const done = world.nextRing >= world.rings.length;
  label(ctx, done ? 'LAND ON RUNWAY 09' : `RINGS ${world.hits}/${world.rings.length} hit · ${world.nextRing} flown`,
    x + 14, y + 44, 14.5, COLORS.paper);
  const mins = Math.floor(world.time / 60), secs = Math.floor(world.time % 60);
  label(ctx, `TIME ${mins}:${String(secs).padStart(2, '0')}  ·  COMBO ×${Math.max(1, world.combo)}`,
    x + 14, y + 67, 13, 'rgba(255,247,232,0.8)', 'left', 600);
}

function bar(ctx, x, y, w, frac, color, text) {
  ctx.fillStyle = 'rgba(255,247,232,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, Math.max(10, w * clamp(frac, 0, 1)), 13, 6); ctx.fill(); }
  label(ctx, text, x + 8, y + 7, 10.5, COLORS.ink, 'left', 800);
}

function gauges(ctx, W, H, world) {
  const p = world.plane;
  const w = 218, x = 16, y = H - 118;
  panel(ctx, x, y, w, 102);
  label(ctx, 'THROTTLE', x + 13, y + 16, 11, 'rgba(255,247,232,0.75)');
  label(ctx, p.flaps ? 'FLAPS ▼' : 'FLAPS —', x + w - 13, y + 16, 11, p.flaps ? COLORS.goldHot : 'rgba(255,247,232,0.55)', 'right');
  bar(ctx, x + 13, y + 26, w - 26, p.throttle, COLORS.teal, `${Math.round(p.throttle * 100)}%`);
  bar(ctx, x + 13, y + 47, w - 26, p.fuel / 100, p.fuel < 22 ? COLORS.red : COLORS.gold, `FUEL ${Math.round(p.fuel)}`);
  bar(ctx, x + 13, y + 68, w - 26, p.hull / 100, p.hull < 40 ? COLORS.red : COLORS.green, `HULL ${Math.round(p.hull)}%`);
  label(ctx, `WIND ${world.windX >= 0 ? '→' : '←'} ${Math.abs(Math.round(world.windX * 1.944))} kt`,
    x + 13, y + 93, 11.5, 'rgba(255,247,232,0.85)', 'left', 600);
}

function horizonBall(ctx, W, H, world) {
  const p = world.plane;
  const cx = W - 74, cy = H - 74, r = 52;
  panel(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2, 16);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-p.bank * 0.7);
  const pitchPx = clamp(p.pitch, -1, 1) * r * 0.55;
  ctx.fillStyle = '#5d9ec4'; ctx.fillRect(-r, -r, r * 2, r + pitchPx);
  ctx.fillStyle = '#8a6b45'; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.strokeStyle = '#fff7e8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.lineWidth = 1.2;
  for (const off of [-24, -12, 12, 24]) {
    ctx.beginPath(); ctx.moveTo(-14, pitchPx + off); ctx.lineTo(14, pitchPx + off); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol over the ball.
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 8, cy); ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx + 8, cy); ctx.lineTo(cx + 26, cy);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
}

function routeBar(ctx, W, H, world) {
  const w = Math.min(560, W * 0.5), x = W / 2 - w / 2, y = H - 34;
  panel(ctx, x, y, w, 22, 11);
  const total = world.runwayZ + 300;
  world.rings.forEach((ring, i) => {
    const rx = x + 16 + (ring.z / total) * (w - 52);
    ctx.fillStyle = ring.state === 'hit' ? COLORS.green
      : ring.state === 'missed' ? COLORS.red
      : ring.state === 'next' ? COLORS.goldHot : 'rgba(255,247,232,0.45)';
    ctx.beginPath(); ctx.arc(rx, y + 11, ring.state === 'next' ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
    if (i === 0) label(ctx, 'RINGS', x + 16, y - 11, 10, 'rgba(255,247,232,0.8)', 'left', 700);
  });
  const rwx = x + 16 + (world.runwayZ / total) * (w - 52);
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(rwx - 2, y + 4, 4, 14);
  label(ctx, 'RWY 09', rwx + 8, y + 11, 10.5, COLORS.paper, 'left', 800);
  const px = x + 16 + clamp(world.plane.z / total, 0, 1) * (w - 52);
  ctx.fillStyle = COLORS.teal;
  ctx.beginPath();
  ctx.moveTo(px, y + 3); ctx.lineTo(px - 5, y - 5); ctx.lineTo(px + 5, y - 5);
  ctx.closePath(); ctx.fill();
}

function targetArrow(ctx, W, H, world, t) {
  const ring = world.rings[world.nextRing];
  const target = ring || { x: 0, y: 24, z: world.runwayZ };
  const dx = target.x - world.plane.x, dy = target.y - world.plane.y;
  const dist = Math.max(0, target.z - world.plane.z);
  if (dist < 40) return;
  const cx = W / 2, cy = H * 0.30;
  const ang = Math.atan2(-dy, dx);
  const off = clamp(Math.hypot(dx, dy) / 240, 0, 1);
  const ax = cx + Math.cos(ang) * off * W * 0.16;
  const ay = cy + Math.sin(ang) * off * H * 0.10 + Math.sin(t * 3) * 2;
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.fillStyle = ring ? COLORS.gold : COLORS.paper;
  ctx.shadowColor = 'rgba(255,180,40,0.8)'; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(15, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  label(ctx, ring ? `${Math.round(dist)} m` : `RWY ${Math.round(dist)} m`,
    ax, ay + 24, 12.5, COLORS.paper, 'center', 800);
}

function warnings(ctx, W, H, world, t) {
  const p = world.plane;
  const ground = terrainHeight(p.x, p.z, world.runwayZ);
  const msgs = [];
  if (p.stalled) msgs.push(['STALL — nose down, add power', COLORS.red]);
  else if (p.y - ground < 42 && p.vy < -4) msgs.push(['TERRAIN — pull up', COLORS.red]);
  if (p.fuel < 18 && !p.engineOut) msgs.push(['LOW FUEL', COLORS.goldHot]);
  if (p.engineOut) msgs.push(['ENGINE OUT — glide to runway 09', COLORS.red]);
  msgs.forEach(([text, color], i) => {
    if (Math.sin(t * 7) < -0.55 && i === 0) return; // blink the worst one
    const w = ctx.measureText(text).width;
    panel(ctx, W / 2 - 170, H * 0.155 + i * 40, 340, 34, 9);
    label(ctx, text, W / 2, H * 0.155 + i * 40 + 18, 16, color, 'center', 800);
    void w;
  });
}

function banner(ctx, W, H, text) {
  ctx.font = `800 21px ${FONT}`;
  const w = ctx.measureText(text).width + 44;
  panel(ctx, W / 2 - w / 2, H * 0.80, w, 42, 12);
  label(ctx, text, W / 2, H * 0.80 + 22, 21, COLORS.goldHot, 'center', 800);
}

// ---------------------------------------------------------------- screens
export function drawTitle(ctx, W, H, world, selected, t) {
  ctx.fillStyle = 'rgba(8,18,30,0.38)';
  ctx.fillRect(0, 0, W, H);
  const x = Math.max(28, W * 0.055), top = H * 0.09;
  label(ctx, 'KESTREL COURIER', x, top, Math.min(64, W * 0.055), COLORS.paper, 'left', 900);
  label(ctx, 'Dawn Ring Run over Kestrel Bay', x + 3, top + Math.min(64, W * 0.055) * 0.78,
    Math.min(25, W * 0.023), COLORS.goldHot, 'left', 700);
  label(ctx, 'Thread the gold rings, mind fuel and crosswind, then land on runway 09.',
    x + 3, top + Math.min(64, W * 0.055) * 1.28, 16.5, 'rgba(255,247,232,0.92)', 'left', 600);

  const cardW = Math.min(430, W * 0.42), cardH = 74;
  MISSIONS.forEach((m, i) => {
    const y = top + H * 0.235 + i * (cardH + 13);
    ctx.fillStyle = i === selected ? 'rgba(255,197,61,0.92)' : COLORS.panel;
    ctx.strokeStyle = i === selected ? COLORS.goldHot : COLORS.panelEdge;
    ctx.lineWidth = i === selected ? 2.4 : 1.2;
    ctx.beginPath(); ctx.roundRect(x, y, cardW, cardH, 14); ctx.fill(); ctx.stroke();
    const ink = i === selected ? COLORS.ink : COLORS.paper;
    label(ctx, m.name, x + 18, y + 24, 19, ink, 'left', 800);
    label(ctx, `${m.rings} rings · wind ${Math.round(m.wind * 1.944)} kt · fuel ${m.fuel}`,
      x + cardW - 18, y + 24, 12.5, ink, 'right', 700);
    label(ctx, m.blurb, x + 18, y + 51, 13.5, i === selected ? 'rgba(16,32,46,0.85)' : 'rgba(255,247,232,0.85)', 'left', 600);
  });

  const y = top + H * 0.235 + 3 * (cardH + 13) + 12;
  label(ctx, 'ENTER  take off      1 / 2 / 3  choose mission', x + 3, y, 16, COLORS.paper, 'left', 800);
  label(ctx, '← → bank · ↑ climb · ↓ dive · W / S throttle · F flaps · drag mouse to steer',
    x + 3, y + 27, 14, 'rgba(255,247,232,0.88)', 'left', 600);
  label(ctx, 'P pause · M sound · R restart sortie', x + 3, y + 51, 14, 'rgba(255,247,232,0.88)', 'left', 600);
  if (Math.sin(t * 2.6) > -0.3)
    label(ctx, '▶  Press ENTER to fly', x + 3, y + 88, 19, COLORS.goldHot, 'left', 900);
  void world;
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(8,18,30,0.45)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 210, H / 2 - 92, 420, 184, 18);
  label(ctx, 'PAUSED', W / 2, H / 2 - 46, 34, COLORS.paper, 'center', 900);
  label(ctx, 'P resume · R restart · ESC title', W / 2, H / 2 + 2, 16, COLORS.paper, 'center', 700);
  label(ctx, '← → bank · ↑ ↓ pitch · W / S throttle · F flaps', W / 2, H / 2 + 36, 14,
    'rgba(255,247,232,0.85)', 'center', 600);
}

export function drawDebrief(ctx, W, H, world) {
  const o = world.outcome;
  if (!o) return;
  ctx.fillStyle = 'rgba(8,18,30,0.42)';
  ctx.fillRect(0, 0, W, H);
  const w = Math.min(560, W * 0.86), h = 330, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  const landed = o.kind === 'landed';
  label(ctx, landed ? 'SORTIE COMPLETE' : 'SORTIE OVER', W / 2, y + 42, 15,
    landed ? COLORS.green : COLORS.red, 'center', 800);
  label(ctx, o.title, W / 2 - 18, y + 82, 29, COLORS.paper, 'center', 900);
  label(ctx, o.detail, W / 2, y + 118, 15, 'rgba(255,247,232,0.9)', 'center', 600);
  const rows = [
    ['Rings hit', `${world.hits} / ${world.rings.length}  (${world.centres} dead centre)`],
    ['Best combo', `×${Math.max(1, world.bestCombo)}`],
    ['Time', `${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}  (par ${Math.floor(world.mission.par / 60)}:${String(world.mission.par % 60).padStart(2, '0')})`],
    ['Fuel / hull left', `${Math.round(world.plane.fuel)} / ${Math.round(world.plane.hull)}%`],
    ['Score', world.score.toLocaleString('en-US')],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, x + 52, y + 158 + i * 30, 15.5, 'rgba(255,247,232,0.8)', 'left', 600);
    label(ctx, v, x + w - 52, y + 158 + i * 30, 15.5, COLORS.paper, 'right', 800);
  });
  if (landed) {
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath(); ctx.arc(x + w - 54, y + 54, 29, 0, Math.PI * 2); ctx.fill();
    label(ctx, o.grade, x + w - 54, y + 56, 33, COLORS.ink, 'center', 900);
  }
  label(ctx, 'ENTER fly again · 1 / 2 / 3 mission · ESC title', W / 2, y + h - 26, 15, COLORS.goldHot, 'center', 800);
  void PHASE;
}
