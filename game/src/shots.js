// Screenshot scenes (?shot=cover|title|landing|debrief). Each stages the
// real world and renderer at a chosen moment of a sortie — same code the
// player sees, frozen at a flattering, readable frame.
import { PHASE } from './world.js';

export function stageShot(name, world) {
  if (name === 'title') {
    world.reset(0, 7);
    world.phase = PHASE.TITLE;
    place(world, { z: 1150, y: 178, x: -60, bank: 0.34, speed: 52 });
    return { screen: 'title', selected: 0 };
  }
  if (name === 'landing') {
    world.reset(0, 7);
    world.rings.forEach((r, i) => { r.state = i < 11 ? 'hit' : 'missed'; });
    world.nextRing = world.rings.length;
    world.hits = 11; world.centres = 4; world.combo = 6; world.bestCombo = 8;
    world.score = 2140; world.time = 128;
    place(world, { z: world.runwayZ - 780, y: 86, x: 26, bank: -0.22, speed: 39 });
    world.plane.vy = -2.4; world.plane.throttle = 0.34; world.plane.flaps = true; world.plane.fuel = 41;
    world.say('Runway 09 in sight — flaps down, ease her in');
    return { screen: 'play', selected: 0 };
  }
  if (name === 'debrief') {
    world.reset(2, 7);
    world.rings.forEach((r, i) => { r.state = i < 13 ? 'hit' : 'missed'; });
    world.nextRing = world.rings.length;
    world.hits = 13; world.centres = 5; world.bestCombo = 9;
    world.score = 2985; world.time = 164;
    place(world, { z: world.runwayZ + 60, y: 24, x: 2, bank: 0.02, speed: 18 });
    world.plane.vy = 0; world.plane.fuel = 23; world.plane.hull = 92; world.plane.throttle = 0.08;
    world.phase = PHASE.DONE;
    world.outcome = {
      kind: 'landed', grade: 'A', title: 'Touchdown on runway 09',
      detail: 'Smooth arrival through the gusts. The storm mail made it.',
    };
    return { screen: 'debrief', selected: 2 };
  }
  // cover: mid-sortie, banking toward the next gold ring over the bay.
  world.reset(0, 7);
  world.rings[0].state = 'hit'; world.rings[1].state = 'hit';
  world.rings[2].state = 'hit'; world.rings[3].state = 'next';
  world.nextRing = 3; world.hits = 3; world.centres = 1;
  world.combo = 3; world.bestCombo = 3; world.score = 545; world.time = 47;
  const ring = world.rings[3];
  place(world, { z: ring.z - 430, y: ring.y + 26, x: ring.x - 120, bank: 0.42, speed: 57 });
  world.plane.vx = 14; world.plane.vy = -3;
  world.say('Ring 3/12  +175');
  return { screen: 'play', selected: 0 };
}

function place(world, { z, y, x, bank, speed }) {
  const p = world.plane;
  p.z = z; p.y = y; p.x = x; p.bank = bank; p.speed = speed;
  p.pitch = 0.08; p.vy = 1.5; p.vx = bank * 22;
}
