'use strict';
/* Pale Seam Survey — chart data: the fixed survey chart, its six sites,
   the Pale Seam storm band, and the tuning numbers the design fixes. */

// Drawing buffer (fixed; CSS scales it down for smaller windows).
const CANVAS_W = 1280;
const CANVAS_H = 800;

// The star chart itself: one screen, no camera, 1 world unit = 1 canvas pixel.
const CHART = { x: 32, y: 116, w: 900, h: 620 };

// Right-hand instrument column: 290 px wide, same outer margins as the chart.
const PANEL = { x: 958, y: 116, w: 290, h: 620 };

// Bottom control strip, under the chart.
const STRIP = { x: 32, y: 748, w: 900, h: 36 };

// Top route bar, above the chart.
const ROUTE_BAR = { x: 32, y: 64, w: 900, h: 36 };

const GAME = {
  duration: 120,          // seconds on the countdown clock
  fuelStart: 100,
  fuelMax: 100,
  thrustAccel: 44,        // world units / s^2
  thrustFuel: 7,          // fuel / s while thrusting
  maxSpeed: 100,          // world units / s
  brakeDecel: 60,         // world units / s^2
  brakeFuel: 8,           // fuel / s while braking
  turnRate: 220 * Math.PI / 180, // radians / s
  scanRange: 170,         // world units from the ship
  scanCooldown: 2,        // seconds
  dockRange: 36,          // world units from a berth
  dockSpeed: 24,          // world units / s, max speed to dock
  berthOffset: 44,        // berth sits this far below a site centre
  fixesToWin: 4,
  fixesTotal: 7,
};

// The Pale Seam: one vertical storm band splitting near sites from far ones.
// 20 s cycle: 12 s burning, 8 s calm. Burning inside the band costs fuel.
const STORM = {
  x0: 545, x1: 585, y0: 80, y1: 540,
  period: 20, hot: 12, burn: 6,
};

// Permanent safe gaps a discovery can cut through the band.
const GAPS = {
  north: { y0: 125, y1: 205 },  // opened by the Hem Relay calibration
  south: { y0: 400, y1: 480 },  // opened by the Glass Shoal crack survey
};

// Six sites. Coordinates are chart-relative; add CHART.x / CHART.y for canvas.
// "fixes" is how many chart fixes docking here is worth.
const SITES = [
  { id: 'keel',  name: 'Keel Anchorage', short: 'Keel',       x: 112, y: 432, r: 26, color: '#E9F2F5', kind: 'station', fixes: 0,
    blurb: 'Home port — file 4 fixes here.' },
  { id: 'silt',  name: 'Silt-Eye',       short: 'Silt-Eye',   x: 248, y: 250, r: 30, color: '#B7604D', kind: 'crater',  fixes: 1,
    blurb: 'Rust moon — a wind-vane log.' },
  { id: 'tallow', name: 'Tallow Well',   short: 'Tallow',     x: 365, y: 465, r: 24, color: '#D5A24E', kind: 'ice',     fixes: 1,
    blurb: 'Amber ice dwarf — reserve fuel.' },
  { id: 'hem',   name: 'Hem Relay',      short: 'Hem Relay',  x: 418, y: 145, r: 22, color: '#C9D4DC', kind: 'relay',   fixes: 1,
    blurb: 'Dead relay — a calibration.' },
  { id: 'fray',  name: 'Fray Crown',     short: 'Fray Crown', x: 694, y: 185, r: 44, color: '#8074CD', kind: 'giant',   fixes: 2,
    blurb: 'Violet gas giant — a shepherd beacon.' },
  { id: 'glass', name: 'Glass Shoal',    short: 'Glass Shoal',x: 763, y: 438, r: 28, color: '#4FADAB', kind: 'glass',   fixes: 2,
    blurb: 'Cyan glass moon — a crack survey.' },
];

function siteById(id) {
  for (const s of SITES) if (s.id === id) return s;
  return null;
}

// Berth of a site, in chart coordinates: 44 units below its centre.
function berthOf(site) {
  return { x: site.x, y: site.y + GAME.berthOffset };
}

// Storm phase at `elapsed` seconds since launch: 'hot' or 'calm',
// plus seconds until the next phase switch.
function stormPhase(elapsed) {
  const t = ((elapsed % STORM.period) + STORM.period) % STORM.period;
  if (t < STORM.hot) return { phase: 'hot', nextIn: STORM.hot - t };
  return { phase: 'calm', nextIn: STORM.period - t };
}

// Is a chart point inside the burning part of the band right now?
// Open gaps and the open water below the band's lower end are always safe.
function inStorm(x, y, gapsOpen) {
  if (x < STORM.x0 || x > STORM.x1) return false;
  if (y < STORM.y0 || y > STORM.y1) return false;
  if (gapsOpen.north && y >= GAPS.north.y0 && y <= GAPS.north.y1) return false;
  if (gapsOpen.south && y >= GAPS.south.y0 && y <= GAPS.south.y1) return false;
  return true;
}

// Distance in chart units between two chart points.
function dist(ax, ay, bx, by) {
  const dx = ax - bx, dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}
