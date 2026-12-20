// Chase-view renderer: projected terrain mesh over Kestrel Bay, gold rings,
// runway 09, clouds, trees and the Kestrel herself, drawn with plain canvas
// polygons. The camera rides behind and above the aircraft and leans with
// her bank so turns read in the horizon, never against the pilot.
import { SKIES, COLORS, PLANE } from './config.js';
import { terrainHeight, terrainColor, hash2 } from './terrain.js';
import { clamp } from './world.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.particles = [];
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Camera + projection for this frame. */
  camera(world, t) {
    const p = world.plane;
    const shake = world.shake * 6;
    return {
      x: p.x * 0.8 + Math.sin(t * 31) * shake,
      y: p.y + 8.5 + Math.cos(t * 37) * shake * 0.6,
      z: p.z - 27,
      horizon: this.H * 0.455 + clamp(p.vy, -16, 16) * 1.6,
      focal: this.H * 1.12,
      roll: -p.bank * 0.16,
    };
  }

  project(cam, x, y, z) {
    const dz = z - cam.z;
    if (dz < 3) return null;
    const s = cam.focal / dz;
    return { x: this.W / 2 + (x - cam.x) * s, y: cam.horizon - (y - cam.y) * s, s, dz };
  }

  draw(world, t, dt) {
    const { ctx, W, H } = this;
    const sky = SKIES[world.mission.sky];
    const cam = this.camera(world, t);
    ctx.save();
    if (cam.roll) { ctx.translate(W / 2, H / 2); ctx.rotate(cam.roll); ctx.translate(-W / 2, -H / 2); }
    this.drawSky(sky, cam, world);
    this.drawTerrain(world, cam, sky);
    this.drawRunway(world, cam, t);
    this.drawTrees(world, cam);
    this.drawRings(world, cam, t);
    this.drawClouds(world, cam, t);
    this.drawParticles(world, cam, dt);
    ctx.restore();
    this.drawPlaneShadow(world, cam);
    this.drawPlane(world, t);
  }

  drawSky(sky, cam, world) {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, -H * 0.1, 0, cam.horizon + H * 0.12);
    g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.mid); g.addColorStop(1, sky.low);
    ctx.fillStyle = g;
    ctx.fillRect(-W * 0.1, -H * 0.1, W * 1.2, cam.horizon + H * 0.22);
    // Sun with a soft halo, drifting slowly against the heading.
    const sx = W * sky.sunX - world.plane.vx * 2.2, sy = H * sky.sunY;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.34);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)');
    halo.addColorStop(0.18, 'rgba(255,214,150,0.45)');
    halo.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - H * 0.34, sy - H * 0.34, H * 0.68, H * 0.68);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.032, 0, Math.PI * 2); ctx.fill();
    // Far headland silhouettes so the horizon is never a bare line.
    ctx.fillStyle = 'rgba(58,84,104,0.55)';
    ctx.beginPath();
    ctx.moveTo(-W * 0.1, cam.horizon + 2);
    for (let i = 0; i <= 24; i++) {
      const x = -W * 0.1 + (W * 1.2 * i) / 24;
      const lift = 14 + 46 * Math.abs(Math.sin(i * 1.7 + world.plane.z * 0.00004)) * (i % 3 ? 1 : 0.45);
      ctx.lineTo(x, cam.horizon - lift);
    }
    ctx.lineTo(W * 1.1, cam.horizon + 2); ctx.closePath(); ctx.fill();
  }

  drawTerrain(world, cam, sky) {
    const { ctx } = this;
    // Ground base so the frame bottom is never bare sky when flying low.
    ctx.fillStyle = sky.fog;
    ctx.fillRect(-this.W * 0.1, cam.horizon, this.W * 1.2, this.H);
    const rows = [];
    for (let dz = 13; dz < 2900; dz *= 1.13) rows.push(cam.z + dz);
    rows.push(cam.z + 3200);
    const stepX = 62;
    const x0 = Math.floor((cam.x - 2000) / stepX) * stepX;
    const cols = [];
    for (let x = x0; x < cam.x + 2050; x += stepX) cols.push(x);
    const grid = rows.map((z) => cols.map((x) => {
      const h = terrainHeight(x, z, world.runwayZ);
      return { x, z, h, pt: this.project(cam, x, Math.max(h, 0.4), z) };
    }));
    for (let r = grid.length - 2; r >= 0; r--) {
      for (let c = 0; c < cols.length - 1; c++) {
        const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
        if (!a.pt || !b.pt || !d.pt || !e.pt) continue;
        const hAvg = (a.h + b.h + d.h + e.h) / 4;
        const slope = Math.abs(b.h - a.h) / stepX + Math.abs(e.h - a.h) / Math.max(30, e.z - a.z);
        const fogT = clamp(((a.z - cam.z) - 650) / 2400, 0, 0.48);
        ctx.fillStyle = fogT > 0.02 ? mixColor(terrainColor(hAvg, slope, a.x, a.z), sky.fog, fogT)
          : terrainColor(hAvg, slope, a.x, a.z);
        ctx.beginPath();
        ctx.moveTo(a.pt.x, a.pt.y); ctx.lineTo(b.pt.x, b.pt.y);
        ctx.lineTo(d.pt.x, d.pt.y); ctx.lineTo(e.pt.x, e.pt.y);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  drawTrees(world, cam) {
    const { ctx } = this;
    const cell = 95;
    const zStart = Math.floor((cam.z + 60) / cell) * cell;
    for (let z = zStart; z < cam.z + 950; z += cell) {
      for (let gx = -9; gx <= 9; gx++) {
        const x = Math.round(cam.x / cell) * cell + gx * cell + (hash2(gx, z / cell) - 0.5) * 60;
        if (Math.abs(x) < 60 && Math.abs(z - world.runwayZ) < 420) continue; // keep the field clear
        const h = terrainHeight(x, z, world.runwayZ);
        if (h < 8 || h > 150 || hash2(z / cell, gx * 3) < 0.45) continue;
        const base = this.project(cam, x, h, z);
        if (!base) continue;
        const size = clamp(11 * base.s, 1.5, 46);
        ctx.fillStyle = 'rgba(34,84,44,0.92)';
        ctx.beginPath();
        ctx.moveTo(base.x, base.y - size * 1.7);
        ctx.lineTo(base.x - size * 0.42, base.y);
        ctx.lineTo(base.x + size * 0.42, base.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(24,62,34,0.9)';
        ctx.beginPath();
        ctx.moveTo(base.x, base.y - size * 2.15);
        ctx.lineTo(base.x - size * 0.3, base.y - size * 0.8);
        ctx.lineTo(base.x + size * 0.3, base.y - size * 0.8);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  drawRunway(world, cam, t) {
    const { ctx } = this;
    const zc = world.runwayZ, half = 260, hw = 17;
    if (zc + half < cam.z || zc - half > cam.z + 3400) return;
    const quad = (x1, z1, x2, z2, y, fill) => {
      const a = this.project(cam, x1, y, z1), b = this.project(cam, x2, y, z1);
      const c = this.project(cam, x2, y, z2), d = this.project(cam, x1, y, z2);
      if (!a || !b || !c || !d) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
      ctx.closePath(); ctx.fill();
    };
    quad(-hw - 9, zc - half, hw + 9, zc + half, 20.4, '#8a8f7a');       // apron shoulder
    quad(-hw, zc - half, hw, zc + half, 20.7, '#3c4148');               // asphalt
    for (let z = zc - half + 26; z < zc + half - 20; z += 52)           // centreline
      quad(-1.1, z, 1.1, z + 26, 20.9, '#f4ecd8');
    for (let i = -3; i <= 3; i++)                                       // threshold piano keys
      if (i !== 0) quad(i * 4.4 - 1.4, zc - half + 6, i * 4.4 + 1.4, zc - half + 34, 20.9, '#f4ecd8');
    // Edge lights, blinking in sequence toward the threshold.
    for (let z = zc - half; z <= zc + half; z += 65) {
      for (const side of [-hw - 3, hw + 3]) {
        const pt = this.project(cam, side, 21.6, z);
        if (!pt) continue;
        const on = Math.sin(t * 4 - (z - zc) * 0.02) > -0.2;
        ctx.fillStyle = on ? '#ffd76a' : 'rgba(255,215,106,0.35)';
        ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(1.5 * pt.s, 1, 5), 0, Math.PI * 2); ctx.fill();
      }
    }
    // Tower and hangar beside the strip.
    this.drawBuilding(cam, 64, zc - 120, 16, 34, '#e8e0cc', '#b5533c');
    this.drawBuilding(cam, -78, zc + 40, 44, 15, '#cfd6d2', '#5d7d8a');
    this.drawBuilding(cam, 92, zc + 150, 30, 12, '#e3d7bd', '#7a6a4f');
  }

  drawBuilding(cam, x, z, w, h, wall, roof) {
    const { ctx } = this;
    const base = 20;
    const pts = [
      this.project(cam, x - w / 2, base, z), this.project(cam, x + w / 2, base, z),
      this.project(cam, x + w / 2, base + h, z), this.project(cam, x - w / 2, base + h, z),
      this.project(cam, x, base + h + w * 0.22, z),
    ];
    if (pts.some((p) => !p)) return;
    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y); ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(pts[3].x, pts[3].y); ctx.lineTo(pts[2].x, pts[2].y); ctx.lineTo(pts[4].x, pts[4].y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(30,50,70,0.85)';
    const ww = Math.max(1.5, (pts[1].x - pts[0].x) * 0.16);
    for (let i = 0; i < 3; i++)
      ctx.fillRect(pts[0].x + (pts[1].x - pts[0].x) * (0.18 + i * 0.3), pts[3].y + (pts[0].y - pts[3].y) * 0.3, ww, ww * 1.3);
  }

  drawRings(world, cam, t) {
    const { ctx } = this;
    const sorted = [...world.rings].sort((a, b) => b.z - a.z);
    for (const ring of sorted) {
      if (ring.z < cam.z + 6 || ring.z > cam.z + 3200) continue;
      const isNext = ring.state === 'next';
      const pulse = isNext ? 1 + Math.sin(t * 4.2) * 0.035 : 1;
      const R = PLANE.ringRadius * pulse;
      const centre = this.project(cam, ring.x, ring.y, ring.z);
      if (!centre) continue;
      if (isNext) { // light pillar so the target reads from far off
        const foot = this.project(cam, ring.x, terrainHeight(ring.x, ring.z, world.runwayZ), ring.z);
        if (foot) {
          const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
          grad.addColorStop(0, 'rgba(255,197,61,0.30)');
          grad.addColorStop(1, 'rgba(255,197,61,0)');
          ctx.fillStyle = grad;
          const w = Math.max(3, R * centre.s * 0.5);
          ctx.fillRect(centre.x - w / 2, centre.y, w, foot.y - centre.y);
        }
      }
      const style = ring.state === 'hit' ? 'rgba(70,196,106,0.55)'
        : ring.state === 'missed' ? 'rgba(229,72,77,0.4)'
        : isNext ? COLORS.gold : 'rgba(255,197,61,0.55)';
      ctx.strokeStyle = style;
      ctx.lineWidth = clamp(R * centre.s * 0.11, 2, 15);
      ctx.shadowColor = isNext ? 'rgba(255,180,40,0.9)' : 'transparent';
      ctx.shadowBlur = isNext ? 18 : 0;
      ctx.beginPath();
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const pt = this.project(cam, ring.x + Math.cos(a) * R, ring.y + Math.sin(a) * R, ring.z);
        if (!pt) continue;
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Chevron markers at the ring's cardinal points.
      if (isNext && centre.dz < 1400) {
        ctx.fillStyle = COLORS.goldHot;
        for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          const pt = this.project(cam, ring.x + Math.cos(a) * R, ring.y + Math.sin(a) * R, ring.z);
          if (!pt) continue;
          const s = clamp(3.2 * pt.s, 3, 13);
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(a + Math.PI / 4);
          ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
        }
      }
    }
  }

  drawClouds(world, cam, t) {
    const { ctx } = this;
    const cell = 520;
    const zStart = Math.floor(cam.z / cell) * cell;
    for (let z = zStart; z < cam.z + 3200; z += cell) {
      for (let gx = -3; gx <= 3; gx++) {
        const h1 = hash2(gx * 7, z / cell), h2 = hash2(z / cell, gx * 11);
        if (h1 < 0.42) continue;
        const x = gx * 480 + (h2 - 0.5) * 300 + Math.sin(t * 0.05 + gx) * 12;
        const y = 330 + h1 * 240;
        const pt = this.project(cam, x, y, z + h2 * 260);
        if (!pt) continue;
        const w = clamp(150 * pt.s, 8, 340), hh = w * 0.24;
        ctx.fillStyle = world.mission.sky === 'storm' ? 'rgba(96,108,120,0.72)' : 'rgba(255,250,240,0.82)';
        for (const [ox, oy, s] of [[0, 0, 1], [-0.42, 0.16, 0.66], [0.44, 0.14, 0.72], [0.1, -0.24, 0.6]]) {
          ctx.beginPath();
          ctx.ellipse(pt.x + ox * w, pt.y + oy * hh, w * 0.5 * s, hh * s, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  spawnBurst(x, y, z, color, n = 26, spread = 15) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * spread;
      this.particles.push({
        x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (Math.random() - 0.5) * 8,
        life: 0.9 + Math.random() * 0.7, age: 0, color, size: 1.6 + Math.random() * 2.4,
      });
    }
  }

  drawParticles(world, cam, dt) {
    const { ctx } = this;
    const p = world.plane;
    // Exhaust puffs and wingtip vapour when she works hard.
    if (world.phase === 'fly' && Math.random() < 0.75) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 2, y: p.y - 1.4, z: p.z - 6,
        vx: -p.vx * 0.2, vy: -1.5, vz: -6, life: 0.65, age: 0,
        color: 'rgba(240,240,235,0.5)', size: 1.1,
      });
    }
    if (Math.abs(p.bank) > 0.55 && Math.random() < 0.8) {
      for (const side of [-11, 11]) this.particles.push({
        x: p.x + side, y: p.y + side * p.bank * 0.35, z: p.z - 2,
        vx: 0, vy: 0.4, vz: -4, life: 0.8, age: 0,
        color: 'rgba(255,255,255,0.55)', size: 1.3,
      });
    }
    this.particles = this.particles.filter((q) => (q.age += dt) < q.life);
    for (const q of this.particles) {
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const pt = this.project(cam, q.x, q.y, q.z);
      if (!pt) continue;
      ctx.globalAlpha = Math.max(0, 1 - q.age / q.life);
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, clamp(q.size * pt.s, 1, 16), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPlaneShadow(world, cam) {
    const p = world.plane;
    const ground = terrainHeight(p.x, p.z, world.runwayZ);
    const pt = this.project(cam, p.x, Math.max(ground, 0.5) + 0.6, p.z);
    if (!pt) return;
    const agl = p.y - ground;
    const alpha = clamp(0.42 - agl / 700, 0, 0.42);
    if (alpha <= 0.01) return;
    const { ctx } = this;
    ctx.fillStyle = `rgba(8,20,28,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, clamp(13 * pt.s, 4, 84), clamp(3.4 * pt.s, 1.5, 22), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The Kestrel from chase view: built, striped, lit, banking with intent. */
  drawPlane(world, t) {
    const { ctx, W, H } = this;
    const p = world.plane;
    const u = Math.min(W, H) / 100;              // one design unit
    const cx = W / 2 + p.bank * u * 2.2;
    const cy = H * 0.665 - p.pitch * u * 1.7 + Math.sin(t * 2.1) * u * 0.14;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.bank * 0.52);
    const body = '#f2e7d3', stripe = '#c94f36', teal = '#177e89', dark = '#22303c';

    // Main wing with aileron split and teal tips.
    const wing = (side) => {
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(side * u * 1.2, -u * 0.4);
      ctx.lineTo(side * u * 17.5, u * 1.7);
      ctx.lineTo(side * u * 17.5, u * 3.0);
      ctx.lineTo(side * u * 1.2, u * 2.1);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = teal;
      ctx.beginPath();
      ctx.moveTo(side * u * 14.6, u * 1.42);
      ctx.lineTo(side * u * 17.5, u * 1.7);
      ctx.lineTo(side * u * 17.5, u * 3.0);
      ctx.lineTo(side * u * 14.6, u * 2.82);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(34,48,60,0.35)'; ctx.lineWidth = Math.max(1, u * 0.14);
      ctx.beginPath();
      ctx.moveTo(side * u * 9.5, u * 0.32); ctx.lineTo(side * u * 9.5, u * 2.24);
      ctx.stroke();
      // Flap deflection shows on the inner trailing edge.
      if (p.flaps) {
        ctx.fillStyle = stripe;
        ctx.beginPath();
        ctx.moveTo(side * u * 2.2, u * 2.0); ctx.lineTo(side * u * 8.8, u * 2.28);
        ctx.lineTo(side * u * 8.8, u * 3.1); ctx.lineTo(side * u * 2.2, u * 2.85);
        ctx.closePath(); ctx.fill();
      }
    };
    wing(-1); wing(1);

    // Fuselage: tapered body with a warm gradient and cheatline.
    const grad = ctx.createLinearGradient(0, -u * 4.6, 0, u * 7);
    grad.addColorStop(0, '#fffaf0'); grad.addColorStop(0.55, body); grad.addColorStop(1, '#d8c6a4');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -u * 5.2);
    ctx.quadraticCurveTo(u * 2.5, -u * 3.4, u * 2.35, u * 0.6);
    ctx.quadraticCurveTo(u * 2.0, u * 4.6, u * 0.85, u * 7.0);
    ctx.lineTo(-u * 0.85, u * 7.0);
    ctx.quadraticCurveTo(-u * 2.0, u * 4.6, -u * 2.35, u * 0.6);
    ctx.quadraticCurveTo(-u * 2.5, -u * 3.4, 0, -u * 5.2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = stripe;
    ctx.beginPath();
    ctx.moveTo(-u * 2.32, u * 0.9); ctx.lineTo(u * 2.32, u * 0.9);
    ctx.lineTo(u * 2.05, u * 2.0); ctx.lineTo(-u * 2.05, u * 2.0);
    ctx.closePath(); ctx.fill();

    // Tailplane and fin.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-u * 6.4, u * 6.35); ctx.lineTo(u * 6.4, u * 6.35);
    ctx.lineTo(u * 5.4, u * 7.55); ctx.lineTo(-u * 5.4, u * 7.55);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = stripe;
    ctx.beginPath();
    ctx.moveTo(-u * 0.72, u * 6.9); ctx.lineTo(-u * 0.72, u * 3.6);
    ctx.quadraticCurveTo(0, u * 2.7, u * 0.72, u * 3.6);
    ctx.lineTo(u * 0.72, u * 6.9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.font = `700 ${Math.max(9, u * 1.15)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('KC', 0, u * 5.5);

    // Canopy glass with a sky reflection streak.
    const glass = ctx.createLinearGradient(0, -u * 4.4, 0, -u * 0.6);
    glass.addColorStop(0, '#bfe6f2'); glass.addColorStop(0.5, '#4d84a6'); glass.addColorStop(1, '#274b63');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(0, -u * 4.5);
    ctx.quadraticCurveTo(u * 1.55, -u * 3.5, u * 1.5, -u * 0.9);
    ctx.quadraticCurveTo(0, -u * 0.25, -u * 1.5, -u * 0.9);
    ctx.quadraticCurveTo(-u * 1.55, -u * 3.5, 0, -u * 4.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, u * 0.22);
    ctx.beginPath();
    ctx.moveTo(-u * 0.8, -u * 3.9); ctx.quadraticCurveTo(-u * 1.15, -u * 2.4, -u * 0.95, -u * 1.2);
    ctx.stroke();

    // Propeller blur arc ahead of the nose, faster with throttle.
    if (!p.engineOut) {
      ctx.strokeStyle = `rgba(34,48,60,${0.16 + p.throttle * 0.22})`;
      ctx.lineWidth = Math.max(2, u * 0.55);
      const spin = t * (14 + p.throttle * 40);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(0, -u * 5.35, u * 4.6, u * 0.85, 0, spin + i * 2.1, spin + i * 2.1 + 1.5);
        ctx.stroke();
      }
    }
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(0, -u * 5.3, u * 0.62, u * 0.5, 0, 0, Math.PI * 2); ctx.fill();

    // Navigation lights: red port, green starboard, white strobe on the tail.
    const blink = Math.sin(t * 5.2) > 0.55;
    const light = (x, y, color, on = true) => {
      if (!on) return;
      ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, y, Math.max(2, u * 0.34), 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    };
    light(-u * 17.4, u * 2.35, '#ff4d4d');
    light(u * 17.4, u * 2.35, '#3dff7a');
    light(0, u * 7.15, '#ffffff', blink);
    ctx.restore();
  }
}

function mixColor(color, fogHex, t) {
  const parse = (c) => c.startsWith('#')
    ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]
    : c.match(/\d+/g).map(Number);
  const a = parse(color), b = parse(fogHex);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}

function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
