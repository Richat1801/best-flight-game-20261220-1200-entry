// Kestrel Courier — Dawn Ring Run. Boot, fixed-step loop, screen flow and
// event wiring (particles + sound) around world.js / render.js / hud.js.
import { World, PHASE } from './world.js';
import { Renderer } from './render.js';
import { drawHud, drawTitle, drawPause, drawDebrief } from './hud.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = new World();
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new Sound();

let selected = 0;
let screen = 'title'; // title | play | debrief (pause lives in world.phase)
let seed = 7;

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  const staged = stageShot(shot, world);
  screen = staged.screen;
  selected = staged.selected;
} else {
  world.reset(0, seed);
  world.phase = PHASE.TITLE;
  // Title backdrop: a gentle autopilot circuit over the bay.
  world.plane.z = 900; world.plane.y = 185; world.plane.bank = 0.3;
}

window.addEventListener('resize', () => renderer.resize());

function startSortie(missionIndex) {
  selected = missionIndex;
  seed = (seed * 31 + 17) % 100000;
  world.reset(missionIndex, seed);
  screen = 'play';
  sound.ensure();
  if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume();
  world.say(world.mission.blurb);
  announce(`${world.mission.name}. ${world.mission.blurb}`);
}

function handleActions() {
  for (const action of input.takeActions()) {
    if (action.startsWith('mission')) {
      selected = Number(action.slice(7));
      if (screen === 'debrief') startSortie(selected);
    } else if (action === 'start') {
      if (screen === 'title' || screen === 'debrief') startSortie(selected);
      else if (world.phase === PHASE.PAUSED) world.phase = PHASE.FLY;
    } else if (action === 'pause' && screen === 'play') {
      world.phase = world.phase === PHASE.PAUSED ? PHASE.FLY : PHASE.PAUSED;
    } else if (action === 'restart' && screen !== 'title') {
      startSortie(selected);
    } else if (action === 'title') {
      screen = 'title';
      world.reset(selected, seed);
      world.phase = PHASE.TITLE;
      world.plane.z = 900; world.plane.y = 185;
    } else if (action === 'mute') {
      sound.ensure();
      announce(sound.toggleMute() ? 'Sound off' : 'Sound on');
    }
  }
}

function handleEvents() {
  for (const e of world.drainEvents()) {
    if (e.type === 'ring') {
      renderer.spawnBurst(e.x, e.y, e.z, e.quality > 0.7 ? '#ffe08a' : '#ffc53d', 34, 17);
      sound.ring(e.quality);
    } else if (e.type === 'miss') {
      renderer.spawnBurst(e.x, e.y, e.z, '#e5484d', 12, 9);
      sound.miss();
    } else if (e.type === 'scrape') {
      renderer.spawnBurst(e.x, e.y, e.z, '#c9a86a', 26, 13);
      sound.scrape();
    } else if (e.type === 'land') {
      renderer.spawnBurst(e.x, e.y + 2, e.z, '#fff7e8', 30, 10);
      sound.land();
      screen = 'debrief';
      announce(`${world.outcome.title}. Score ${world.score}.`);
    } else if (e.type === 'crash' || e.type === 'ditched') {
      renderer.spawnBurst(e.x, e.y + 3, e.z, '#5a5a5a', 44, 15);
      renderer.spawnBurst(e.x, e.y + 3, e.z, '#e07b39', 24, 11);
      sound.crash();
      screen = 'debrief';
      announce(`${world.outcome.title}. Score ${world.score}.`);
    }
  }
}

function announce(text) { if (status) status.textContent = text; }

const STEP = 1 / 120;
let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  handleActions();

  if (!shot) {
    if (screen === 'title') {
      // Demo circuit: drift forward, bank in a slow S, keep her pretty.
      const p = world.plane;
      p.z += 42 * dt; p.bank = Math.sin(t * 0.35) * 0.42;
      p.x = Math.sin(t * 0.35) * -140; p.y = 185 + Math.sin(t * 0.5) * 16;
      p.vx = Math.cos(t * 0.35) * -20; p.speed = 52; p.throttle = 0.66;
      if (p.z > world.runwayZ - 400) { world.reset(selected, seed); world.phase = PHASE.TITLE; p.z = 200; }
    } else if (world.phase === PHASE.FLY) {
      accumulator += dt;
      const intent = input.intent();
      while (accumulator >= STEP) {
        world.step(STEP, intent);
        accumulator -= STEP;
        if (world.phase !== PHASE.FLY) { accumulator = 0; break; }
      }
      handleEvents();
    }
  }

  renderer.draw(world, t, shot ? 0 : dt);
  const { ctx, W, H } = renderer;
  if (screen === 'title') drawTitle(ctx, W, H, world, selected, t);
  else {
    drawHud(ctx, W, H, world, t);
    if (world.phase === PHASE.PAUSED) drawPause(ctx, W, H);
    if (screen === 'debrief') drawDebrief(ctx, W, H, world);
  }
  sound.update(world);
}

requestAnimationFrame(frame);
