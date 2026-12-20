// Kestrel Courier — Dawn Ring Run: tuning, missions and palette in one place.
export const PLANE = {
  minSpeed: 16,        // m/s, below this the wing stalls
  stallSpeed: 24,
  maxSpeed: 82,
  cruiseThrottle: 0.62,
  maxClimb: 17,        // m/s vertical at full pitch input
  maxLateral: 30,      // m/s sideways at full bank
  ceiling: 620,        // metres, soft ceiling where lift fades
  ringRadius: 26,
};

export const MISSIONS = [
  {
    id: 'ring-run', name: '1 · Dawn Ring Run', short: 'Ring Run',
    blurb: 'Thread 12 gold rings over Kestrel Bay, then land on runway 09.',
    rings: 12, spacing: 620, firstRing: 700, altBase: 150, altSwing: 85,
    latSwing: 230, wind: 2.5, fuel: 100, par: 185, sky: 'dawn',
  },
  {
    id: 'low-pass', name: '2 · Low Pass Courier', short: 'Low Pass',
    blurb: 'Nine low gates between the headlands. Stay low, stay smooth.',
    rings: 9, spacing: 560, firstRing: 650, altBase: 92, altSwing: 34,
    latSwing: 300, wind: 4.5, fuel: 85, par: 150, sky: 'morning',
  },
  {
    id: 'storm-mail', name: '3 · Storm Mail', short: 'Storm Mail',
    blurb: 'Fourteen rings in gusting crosswind on a tight tank. Earn it.',
    rings: 14, spacing: 600, firstRing: 700, altBase: 190, altSwing: 120,
    latSwing: 320, wind: 11, fuel: 88, par: 205, sky: 'storm',
  },
];

export const SKIES = {
  dawn:    { top: '#2e4a7a', mid: '#7fa8c9', low: '#f6c177', fog: '#e8b98a', sun: '#ffd9a0', sunX: 0.72, sunY: 0.34 },
  morning: { top: '#2f6fb4', mid: '#79b5dd', low: '#d9eef7', fog: '#cfe6ef', sun: '#fff3cf', sunX: 0.78, sunY: 0.22 },
  storm:   { top: '#33404f', mid: '#64798a', low: '#b6b8a6', fog: '#9aa39b', sun: '#e8e2c8', sunX: 0.68, sunY: 0.30 },
};

export const COLORS = {
  ink: '#10202e', paper: '#fff7e8', gold: '#ffc53d', goldHot: '#ffe08a',
  teal: '#18b7a6', red: '#e5484d', green: '#46c46a', panel: 'rgba(10,24,38,0.72)',
  panelEdge: 'rgba(255,247,232,0.35)',
};
