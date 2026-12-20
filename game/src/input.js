// Keyboard, mouse-drag and touch steering. Produces one intent object per
// frame plus discrete actions (start, pause, mission pick) for main.js.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.actions = [];
    this.pointer = null;   // {x, y} while dragging, in fractions of screen
    this.flapsQueued = false;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'enter' || k === ' ') this.actions.push('start');
        else if (k === 'p') this.actions.push('pause');
        else if (k === 'r') this.actions.push('restart');
        else if (k === 'm') this.actions.push('mute');
        else if (k === 'escape') this.actions.push('title');
        else if (k === '1' || k === '2' || k === '3') this.actions.push('mission' + (Number(k) - 1));
        else if (k === 'f') this.flapsQueued = true;
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    const setPointer = (e) => {
      this.pointer = { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight };
    };
    canvas.addEventListener('pointerdown', (e) => { setPointer(e); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (this.pointer) setPointer(e); });
    const release = () => { this.pointer = null; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel = (this.wheel || 0) - Math.sign(e.deltaY) * 0.09;
    }, { passive: false });
    this.wheel = 0;
  }

  takeActions() { const a = this.actions; this.actions = []; return a; }

  /** Continuous flight intent for this frame. */
  intent() {
    const k = this.keys;
    let roll = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
    let pitch = (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0);
    let throttleDelta = (k.has('w') || k.has('shift') ? 0.85 : 0) - (k.has('s') || k.has('control') ? 0.85 : 0);
    if (this.pointer) {
      // Dragging steers toward the pointer: right of centre banks right,
      // above centre climbs. Dead zone in the middle keeps her steady.
      const dx = (this.pointer.x - 0.5) * 2, dy = (0.52 - this.pointer.y) * 2;
      if (Math.abs(dx) > 0.08) roll = Math.max(-1, Math.min(1, dx * 1.5));
      if (Math.abs(dy) > 0.08) pitch = Math.max(-1, Math.min(1, dy * 1.5));
    }
    if (this.wheel) { throttleDelta += this.wheel * 8; this.wheel = 0; }
    const flapsToggle = this.flapsQueued;
    this.flapsQueued = false;
    return { roll, pitch, throttleDelta, flapsToggle };
  }
}
