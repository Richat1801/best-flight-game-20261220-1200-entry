// Flight model and sortie rules: throttle, pitch, bank, stall, wind, fuel,
// hull, ring scoring and the landing judgement. No DOM, no canvas — the
// renderer reads this state, input writes intents into step().
import { PLANE, MISSIONS } from './config.js';
import { terrainHeight } from './terrain.js';

export const PHASE = { TITLE: 'title', FLY: 'fly', PAUSED: 'paused', DONE: 'done' };

function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export class World {
  constructor() { this.reset(0, 1); this.phase = PHASE.TITLE; }

  reset(missionIndex = 0, seed = 1) {
    const m = MISSIONS[missionIndex];
    const rnd = seeded(seed * 7919 + missionIndex * 131);
    this.mission = m;
    this.missionIndex = missionIndex;
    this.phase = PHASE.FLY;
    this.time = 0;
    this.plane = {
      x: 0, y: 165, z: 0, vx: 0, vy: 0, speed: 46,
      throttle: PLANE.cruiseThrottle, bank: 0, pitch: 0,
      fuel: m.fuel, hull: 100, flaps: false, stalled: false, engineOut: false,
    };
    this.rings = [];
    let px = 0, py = m.altBase;
    for (let i = 0; i < m.rings; i++) {
      // Each ring is reachable from the last: bounded lateral/vertical steps.
      px = clamp(px * 0.68 + (rnd() * 2 - 1) * m.latSwing, -430, 430);
      py = clamp(m.altBase + (py - m.altBase) * 0.55 + (rnd() * 2 - 1) * m.altSwing, 64, 380);
      this.rings.push({
        x: px, y: py, z: m.firstRing + i * m.spacing,
        state: 'waiting', // waiting | next | hit | missed
        quality: 0,
      });
    }
    this.rings[0].state = 'next';
    this.nextRing = 0;
    this.runwayZ = m.firstRing + m.rings * m.spacing + 650;
    this.score = 0; this.combo = 0; this.bestCombo = 0;
    this.hits = 0; this.centres = 0;
    this.windX = 0; this.gust = 0;
    this.events = [];
    this.outcome = null; // {kind:'landed'|'crashed'|'ditched', title, detail, grade}
    this.message = ''; this.messageT = 0;
    this.shake = 0;
  }

  get headingDeg() {
    const deg = 90 + Math.atan2(this.plane.vx, Math.max(10, this.plane.speed)) * 180 / Math.PI;
    return ((deg % 360) + 360) % 360;
  }

  /** Advance one fixed step. intent: {pitch:-1..1, roll:-1..1, throttleDelta, flapsToggle} */
  step(dt, intent) {
    if (this.phase !== PHASE.FLY) return;
    const p = this.plane, m = this.mission;
    this.time += dt;
    if (this.messageT > 0) this.messageT -= dt;
    this.shake = Math.max(0, this.shake - dt * 2.2);

    // --- controls: bank and pitch ease toward the pilot's intent ---------
    p.bank = approach(p.bank, intent.roll, dt * 2.6);
    p.pitch = approach(p.pitch, intent.pitch, dt * 2.2);
    if (intent.flapsToggle) { p.flaps = !p.flaps; this.say(p.flaps ? 'Flaps down — slower, liftier' : 'Flaps up'); }
    p.throttle = clamp(p.throttle + intent.throttleDelta * dt, 0, 1);
    if (p.fuel <= 0) { p.throttle = 0; if (!p.engineOut) { p.engineOut = true; this.say('Fuel empty — glide her home!'); } }

    // --- airspeed: thrust vs drag, gravity helping or hindering ----------
    const target = p.engineOut ? 0 : 14 + p.throttle * (PLANE.maxSpeed - 14);
    p.speed += (target - p.speed) * Math.min(1, dt * (p.engineOut ? 0.12 : 0.55));
    p.speed -= p.pitch * dt * 4.5;                       // climbing bleeds speed
    if (p.flaps) p.speed -= dt * 3.2;
    p.speed = clamp(p.speed, 8, PLANE.maxSpeed + 12);

    const stallAt = PLANE.stallSpeed - (p.flaps ? 6 : 0);
    p.stalled = p.speed < stallAt;
    const lift = p.stalled ? 0.25 : Math.min(1, p.speed / 42) * (p.flaps ? 1.18 : 1);

    // --- wind: steady crosswind plus slow gusts, worst on Storm Mail -----
    this.gust = Math.sin(this.time * 0.45) * 0.6 + Math.sin(this.time * 1.7 + 2) * 0.4;
    this.windX = m.wind * (0.55 + this.gust);

    // --- motion ------------------------------------------------------------
    const prevZ = p.z;
    p.vx = approach(p.vx, p.bank * PLANE.maxLateral * lift + this.windX, dt * 36);
    let vy = p.pitch * PLANE.maxClimb * lift;
    if (p.stalled) vy -= 13;                             // nose drops, wing quits
    if (p.engineOut) vy -= 4.5;                          // glide sink
    if (p.y > PLANE.ceiling) vy -= (p.y - PLANE.ceiling) * 0.05;
    p.vy = approach(p.vy, vy, dt * 34);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.speed * dt;
    p.x = clamp(p.x, -950, 950);
    p.y = Math.min(p.y, PLANE.ceiling + 90);

    // --- fuel burn follows throttle ---------------------------------------
    if (!p.engineOut) p.fuel = Math.max(0, p.fuel - dt * (0.13 + p.throttle * 0.40));

    // --- rings -------------------------------------------------------------
    const ring = this.rings[this.nextRing];
    if (ring && prevZ < ring.z && p.z >= ring.z) {
      const d = Math.hypot(p.x - ring.x, p.y - ring.y);
      if (d <= PLANE.ringRadius) {
        ring.state = 'hit';
        ring.quality = 1 - d / PLANE.ringRadius;
        this.hits++; this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
        const centre = d < 8;
        if (centre) this.centres++;
        const gained = 100 + Math.round(ring.quality * 60) + (this.combo - 1) * 15 + (centre ? 50 : 0);
        this.score += gained;
        this.say(centre ? `Dead centre! +${gained}` : `Ring ${this.hits}/${m.rings}  +${gained}`);
        this.events.push({ type: 'ring', x: ring.x, y: ring.y, z: ring.z, quality: ring.quality });
      } else {
        ring.state = 'missed'; this.combo = 0;
        this.say('Missed that ring — next one!');
        this.events.push({ type: 'miss', x: ring.x, y: ring.y, z: ring.z });
      }
      this.nextRing++;
      if (this.rings[this.nextRing]) this.rings[this.nextRing].state = 'next';
      else this.say('All rings done — runway 09 ahead, land her gently');
    }

    // --- ground contact: runway judgement or terrain ----------------------
    const ground = terrainHeight(p.x, p.z, this.runwayZ);
    const onRunway = Math.abs(p.x) < 17 && Math.abs(p.z - this.runwayZ) < 260;
    if (p.y <= ground + 3.4) {
      if (onRunway && this.nextRing >= this.rings.length) this.touchdown(ground);
      else if (onRunway) { // touched early: bounce back up with a scolding
        p.y = ground + 14; p.vy = 7; p.hull -= 8; this.shake = 0.7;
        this.say('Too early — finish the rings first!');
        this.events.push({ type: 'scrape', x: p.x, y: p.y, z: p.z });
      } else if (ground < 2) {
        this.finish('ditched', 'Ditched in the bay', 'The Kestrel floats, mostly. The mail is damp.');
      } else if (p.vy > -5 && p.speed < 40 && Math.abs(p.bank) < 0.4) {
        p.y = ground + 10; p.vy = 6; p.hull -= 18; this.shake = 1;
        this.say('Scraped the hillside! Hull ' + Math.max(0, Math.round(p.hull)) + '%');
        this.events.push({ type: 'scrape', x: p.x, y: p.y, z: p.z });
        if (p.hull <= 0) this.finish('crashed', 'Broke up on the hillside', 'One scrape too many for the old Kestrel.');
      } else {
        this.finish('crashed', 'Into the terrain', 'Kestrel Bay keeps another secret.');
      }
    }
    if (p.z > this.runwayZ + 1600 && this.nextRing >= this.rings.length) {
      this.finish('crashed', 'Flew past the airfield', 'No fuel, no field, no second chance.');
    }
  }

  touchdown(ground) {
    const p = this.plane;
    const gentle = p.vy > -6.5, slow = p.speed < 46, level = Math.abs(p.bank) < 0.35;
    if (gentle && slow && level) {
      const timeBonus = Math.max(0, Math.round((this.mission.par - this.time) * 2));
      const fuelBonus = Math.round(p.fuel * 2);
      const hullBonus = Math.round(p.hull);
      this.score += 300 + timeBonus + fuelBonus + hullBonus;
      this.finish('landed', 'Touchdown on runway 09',
        `Smooth arrival. Landing +300, time +${timeBonus}, fuel +${fuelBonus}, hull +${hullBonus}.`);
    } else {
      const why = !slow ? 'too fast' : !gentle ? 'too steep' : 'wings not level';
      this.finish('crashed', 'Hard arrival', `Came in ${why} — the gear folded on runway 09.`);
    }
    this.plane.y = ground + 2.2;
  }

  finish(kind, title, detail) {
    if (this.phase === PHASE.DONE) return;
    this.phase = PHASE.DONE;
    const maxScore = this.mission.rings * 190 + 700;
    const ratio = this.score / maxScore;
    const grade = kind !== 'landed' ? '—'
      : ratio > 0.78 ? 'S' : ratio > 0.62 ? 'A' : ratio > 0.45 ? 'B' : ratio > 0.3 ? 'C' : 'D';
    this.outcome = { kind, title, detail, grade };
    this.events.push({ type: kind === 'landed' ? 'land' : 'crash', x: this.plane.x, y: this.plane.y, z: this.plane.z });
  }

  say(text) { this.message = text; this.messageT = 2.6; }

  drainEvents() { const e = this.events; this.events = []; return e; }
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function approach(v, target, step) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}
