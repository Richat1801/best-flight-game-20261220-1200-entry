// Deterministic terrain for Kestrel Bay: a coastline of headlands, a river
// valley down the middle and one flat airfield shelf where runway 09 sits.
// Pure functions of (x, z) so physics, rendering and screenshots all agree.

function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Height in metres. Sea level is 0; the valley floor sits around 18. */
export function terrainHeight(x, z, runwayZ = Infinity) {
  // Rolling hills that grow away from the flight corridor.
  const corridor = clamp01((Math.abs(x) - 260) / 700);
  let h = 13
    + 19 * smoothNoise(x / 420, z / 420)
    + corridor * 150 * smoothNoise(x / 650 + 7, z / 650)
    + corridor * corridor * 190 * smoothNoise(x / 300 + 13, z / 300);
  // A bay cutting in from the west every few kilometres.
  const bay = Math.sin(z / 2100 + 0.7) * 0.5 + 0.5;
  const shore = -520 + bay * 420;
  if (x < shore) h = lerp(-14, h, clamp01((x - (shore - 260)) / 260));
  // A river ribbon winding down the valley floor.
  const riverX = Math.sin(z / 900) * 180 + 120;
  const riverD = Math.abs(x - riverX);
  if (riverD < 55 && h > 4) h = lerp(3, h, clamp01(riverD / 55));
  // Flatten the airfield shelf around the runway.
  if (Number.isFinite(runwayZ)) {
    const dx = Math.abs(x) / 150, dz = Math.abs(z - runwayZ) / 520;
    const d = Math.max(dx, dz);
    if (d < 1.6) h = lerp(20, h, clamp01((d - 0.85) / 0.75));
  }
  return h;
}

/** Colour for a terrain patch by height, slope and a little patchwork. */
export function terrainColor(h, slope, x, z) {
  if (h < 1.5) { // water, with a slow sparkle band
    const sparkle = ((Math.floor(x / 60) + Math.floor(z / 60)) % 7 === 0) ? 7 : 0;
    return `rgb(${34 + sparkle},${110 + sparkle},${158 + sparkle})`;
  }
  if (h < 6) return '#d9c08a';                       // sand
  if (slope > 0.55) return h > 240 ? '#8d9299' : '#7a7568'; // rock faces
  if (h > 300) return '#eef2f2';                     // snowy tops
  if (h > 210) return '#6f7d63';
  // Patchwork fields near the valley floor, moorland higher up.
  const field = hash2(Math.floor(x / 240), Math.floor(z / 240));
  if (h < 60) return field < 0.33 ? '#7fae4c' : field < 0.66 ? '#97bd55' : '#c2b96a';
  return field < 0.5 ? '#5d8f4e' : '#6d9a54';
}

export { hash2 };
