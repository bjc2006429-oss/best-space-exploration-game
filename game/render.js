'use strict';
/* Pale Seam Survey — rendering: the seeded starfield, the six sites, the
   storm band, the ship, the scan pulse, and every HUD panel. All drawing
   is flat canvas shapes; the starfield is pre-rendered once to an offscreen
   canvas so each frame only paints what moves. */

const PALETTE = {
  space: '#080F1C',
  panel: '#101E2D',
  panelEdge: '#24394C',
  text: '#E9F2F5',
  sub: '#AABCCB',
  dim: '#5F7A8E',
  guide: '#24394C',
  scan: '#70E8DB',
  fuel: '#FFBD69',
  stormHot: '#F47E91',
  stormBase: '#54374D',
  stormCalm: '#3A2B40',
  danger: '#F47E91',
  ok: '#70E8DB',
};

let bgCanvas = null;   // pre-rendered starfield + chart guides
let bgStars = [];      // star list, for the twinkle pass

// Deterministic little PRNG so the starfield is the same every load.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildBackground() {
  bgCanvas = document.createElement('canvas');
  bgCanvas.width = CANVAS_W;
  bgCanvas.height = CANVAS_H;
  const c = bgCanvas.getContext('2d');
  c.fillStyle = PALETTE.space;
  c.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const rnd = mulberry32(20261204);
  bgStars = [];
  for (let i = 0; i < 260; i++) {
    const s = {
      x: rnd() * CANVAS_W, y: rnd() * CANVAS_H,
      r: 0.5 + rnd() * 1.3, a: 0.25 + rnd() * 0.6,
      tw: rnd() * Math.PI * 2,
    };
    bgStars.push(s);
    c.fillStyle = 'rgba(233,242,245,' + s.a.toFixed(2) + ')';
    c.beginPath();
    c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    c.fill();
  }
  // A few bright chart stars with a cross sparkle.
  for (let i = 0; i < 14; i++) {
    const x = 40 + rnd() * (CANVAS_W - 80);
    const y = 30 + rnd() * (CANVAS_H - 60);
    c.strokeStyle = 'rgba(233,242,245,0.75)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x - 4, y); c.lineTo(x + 4, y);
    c.moveTo(x, y - 4); c.lineTo(x, y + 4);
    c.stroke();
  }

  // Faint chart grid inside the survey area.
  c.strokeStyle = 'rgba(36,57,76,0.55)';
  c.lineWidth = 1;
  for (let gx = CHART.x; gx <= CHART.x + CHART.w; gx += 90) {
    c.beginPath(); c.moveTo(gx, CHART.y); c.lineTo(gx, CHART.y + CHART.h); c.stroke();
  }
  for (let gy = CHART.y; gy <= CHART.y + CHART.h; gy += 62) {
    c.beginPath(); c.moveTo(CHART.x, gy); c.lineTo(CHART.x + CHART.w, gy); c.stroke();
  }
}

function cx(x) { return CHART.x + x; }
function cy(y) { return CHART.y + y; }

// ---- main entry: draw one frame for game state G ----
function render(G) {
  const canvas = document.getElementById('game');
  const c = canvas.getContext('2d');
  if (!bgCanvas) buildBackground();
  c.drawImage(bgCanvas, 0, 0);

  // Twinkling stars: a cheap shimmer over the static field.
  const tw = performance.now() / 900;
  c.fillStyle = '#E9F2F5';
  for (let i = 0; i < bgStars.length; i += 7) {
    const s = bgStars[i];
    c.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(tw + s.tw));
    c.fillRect(s.x - 0.5, s.y - 0.5, 1.5, 1.5);
  }
  c.globalAlpha = 1;

  drawTitleBar(c, G);
  drawRouteBar(c, G);
  drawChartFrame(c, G);
  drawStormBand(c, G);
  drawSites(c, G);
  drawRouteLine(c, G);
  drawShip(c, G);
  drawScanPulse(c, G);
  drawPanel(c, G);
  drawStrip(c, G);
  drawBanner(c, G);

  if (G.state === 'title') drawTitleScreen(c, G);
  else if (G.state === 'paused') drawPausedScreen(c, G);
  else if (G.state === 'confirm') drawRestartScreen(c, G);
  else if (G.state === 'filed') drawFiledScreen(c, G);
  else if (G.state === 'lost') drawLostScreen(c, G);
}

// ---- chrome: title, route bar, chart frame, strip ----

function drawTitleBar(c, G) {
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = PALETTE.text;
  c.font = '700 30px system-ui, sans-serif';
  c.fillText('PALE SEAM SURVEY', 32, 44);
  c.fillStyle = PALETTE.sub;
  c.font = '16px system-ui, sans-serif';
  c.fillText('Keel Anchorage · final sortie before the front closes', 330, 42);
  // Storm phase chip at the top right.
  const phase = stormPhase(G.elapsed);
  const label = G.state === 'title' ? 'STORM —' : (phase.phase === 'hot' ? 'STORM BURNING' : 'STORM CALM');
  c.fillStyle = phase.phase === 'hot' && G.state !== 'title' ? PALETTE.stormHot : PALETTE.scan;
  c.font = '700 17px system-ui, sans-serif';
  c.textAlign = 'right';
  c.fillText(label, 1248, 42);
  c.textAlign = 'left';
}

function drawRouteBar(c, G) {
  c.fillStyle = PALETTE.panel;
  roundRect(c, ROUTE_BAR.x, ROUTE_BAR.y, ROUTE_BAR.w, ROUTE_BAR.h, 6);
  c.fill();
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 1;
  roundRect(c, ROUTE_BAR.x, ROUTE_BAR.y, ROUTE_BAR.w, ROUTE_BAR.h, 6);
  c.stroke();
  c.fillStyle = PALETTE.sub;
  c.font = '700 15px system-ui, sans-serif';
  c.fillText('ROUTE', ROUTE_BAR.x + 14, ROUTE_BAR.y + 24);
  c.font = '18px system-ui, sans-serif';
  if (G.route) {
    const site = siteById(G.route);
    const d = Math.round(dist(G.ship.x, G.ship.y, site.x, site.y));
    c.fillStyle = PALETTE.text;
    c.fillText(site.name + '  ·  ' + d + ' u', ROUTE_BAR.x + 90, ROUTE_BAR.y + 24);
    c.fillStyle = PALETTE.dim;
    c.font = '15px system-ui, sans-serif';
    c.fillText('click a site to retarget · click empty chart to clear', ROUTE_BAR.x + 560, ROUTE_BAR.y + 24);
  } else {
    c.fillStyle = PALETTE.dim;
    c.fillText('no route set — click a site on the chart', ROUTE_BAR.x + 90, ROUTE_BAR.y + 24);
  }
}

function drawChartFrame(c, G) {
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 2;
  c.strokeRect(CHART.x, CHART.y, CHART.w, CHART.h);
  c.fillStyle = PALETTE.dim;
  c.font = '13px system-ui, sans-serif';
  c.fillText('SURVEY CHART · 1u = 1px · all sites visible', CHART.x + 8, CHART.y - 8);
}

function drawStrip(c, G) {
  c.fillStyle = PALETTE.sub;
  c.font = '16px system-ui, sans-serif';
  const cd = G.survey.scanCooldown > 0 ? ' · SCAN ' + G.survey.scanCooldown.toFixed(1) + 's' : '';
  c.fillText('W thrust · A/D turn · S brake · Q scan · E dock · Esc pause · R restart' + cd, STRIP.x, STRIP.y + 24);
}

// ---- the storm band ----

function drawStormBand(c, G) {
  const phase = stormPhase(G.elapsed);
  const hot = phase.phase === 'hot';
  const x0 = cx(STORM.x0), x1 = cx(STORM.x1);
  const y0 = cy(STORM.y0), y1 = cy(STORM.y1);

  // Base wash.
  c.fillStyle = hot ? 'rgba(84,55,77,0.85)' : 'rgba(58,43,64,0.6)';
  c.fillRect(x0, y0, x1 - x0, y1 - y0);

  // Hot shimmer stripes while burning.
  if (hot) {
    const t = performance.now() / 240;
    c.fillStyle = 'rgba(244,126,145,0.28)';
    for (let i = 0; i < 5; i++) {
      const yy = y0 + ((i * 97 + t * 34) % (y1 - y0 - 26));
      c.fillRect(x0 + 3, yy, x1 - x0 - 6, 14);
    }
  }

  // Open gaps cut through the band — drawn as clear teal channels.
  drawGap(c, G, 'north');
  drawGap(c, G, 'south');

  // The open water below the band's lower end, the no-fuel fallback route.
  c.fillStyle = 'rgba(112,232,219,0.10)';
  c.fillRect(x0, y1, x1 - x0, cy(CHART.h) - y1);

  // Edges.
  c.strokeStyle = hot ? PALETTE.stormHot : PALETTE.scan;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x0, y0); c.lineTo(x0, y1);
  c.moveTo(x1, y0); c.lineTo(x1, y1);
  c.stroke();

  // Label.
  c.fillStyle = hot ? PALETTE.stormHot : PALETTE.scan;
  c.font = '700 15px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(hot ? 'PALE SEAM · BURNING' : 'PALE SEAM · CALM', (x0 + x1) / 2, y0 - 10);
  c.font = '13px system-ui, sans-serif';
  c.fillStyle = PALETTE.sub;
  const next = G.survey.forecast
    ? (phase.phase === 'hot' ? 'calm in ' + Math.ceil(phase.nextIn) + 's' : 'burns in ' + Math.ceil(phase.nextIn) + 's')
    : (phase.phase === 'hot' ? 'calm soon' : 'burns soon');
  c.fillText(next, (x0 + x1) / 2, y1 + 18);
  c.textAlign = 'left';
}

function drawGap(c, G, which) {
  if (!G.survey.gaps[which]) return;
  const g = GAPS[which];
  c.fillStyle = 'rgba(112,232,219,0.30)';
  c.fillRect(cx(STORM.x0), cy(g.y0), STORM.x1 - STORM.x0, g.y1 - g.y0);
  c.strokeStyle = PALETTE.scan;
  c.lineWidth = 1.5;
  c.strokeRect(cx(STORM.x0), cy(g.y0), STORM.x1 - STORM.x0, g.y1 - g.y0);
  c.fillStyle = PALETTE.scan;
  c.font = '700 13px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(which === 'north' ? 'NORTH PASSAGE' : 'SOUTH PASSAGE', cx((STORM.x0 + STORM.x1) / 2), cy((g.y0 + g.y1) / 2) + 4);
  c.textAlign = 'left';
}

// ---- sites ----

function drawSites(c, G) {
  for (const site of SITES) drawSite(c, G, site);
  // Berth markers for revealed sites (and always for Keel).
  for (const site of SITES) {
    if (site.id !== 'keel' && !G.survey.revealed[site.id]) continue;
    const b = berthOf(site);
    c.strokeStyle = PALETTE.scan;
    c.lineWidth = 1.5;
    c.setLineDash([5, 4]);
    c.strokeRect(cx(b.x) - 22, cy(b.y) - 22, 44, 44);
    c.setLineDash([]);
    c.fillStyle = PALETTE.scan;
    c.font = '700 12px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('BERTH', cx(b.x), cy(b.y) + 36);
    c.textAlign = 'left';
  }
}

function drawSite(c, G, site) {
  const x = cx(site.x), y = cy(site.y);
  const scanned = G.survey.revealed[site.id];
  const found = G.survey.found[site.id];

  // Halo for a scanned-but-unsurveyed site.
  if (scanned && !found && site.id !== 'keel') {
    c.strokeStyle = 'rgba(112,232,219,0.55)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, site.r + 10, 0, Math.PI * 2);
    c.stroke();
  }

  if (site.kind === 'station') drawStation(c, x, y, site);
  else if (site.kind === 'crater') drawCraterMoon(c, x, y, site);
  else if (site.kind === 'ice') drawIceDwarf(c, x, y, site);
  else if (site.kind === 'relay') drawRelay(c, x, y, site);
  else if (site.kind === 'giant') drawGiant(c, x, y, site);
  else if (site.kind === 'glass') drawGlassMoon(c, x, y, site);

  // Name label, offset so it never sits on the body.
  c.fillStyle = found ? PALETTE.scan : PALETTE.text;
  c.font = '700 17px system-ui, sans-serif';
  c.textAlign = 'center';
  const ly = y - site.r - 12;
  c.fillText(site.name, x, ly);
  c.font = '13px system-ui, sans-serif';
  c.fillStyle = PALETTE.sub;
  const reward = site.id === 'keel'
    ? 'file ' + GAME.fixesToWin + ' fixes here'
    : '+' + site.fixes + ' fix' + (site.fixes > 1 ? 'es' : '') + (found ? ' · done' : (scanned ? ' · berth below' : ''));
  c.fillText(reward, x, ly + 17);
  c.textAlign = 'left';
}

function drawStation(c, x, y, site) {
  // Keel Anchorage: white hub with three open docking arms.
  c.fillStyle = site.color;
  c.beginPath(); c.arc(x, y, 14, 0, Math.PI * 2); c.fill();
  c.strokeStyle = site.color;
  c.lineWidth = 5;
  c.lineCap = 'round';
  const arms = [-Math.PI / 2, -Math.PI / 2 + (2 * Math.PI) / 3, -Math.PI / 2 + (4 * Math.PI) / 3];
  for (const a of arms) {
    c.beginPath();
    c.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
    c.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
    c.stroke();
    c.beginPath();
    c.arc(x + Math.cos(a) * 32, y + Math.sin(a) * 32, 3.5, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#080F1C';
  c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
}

function drawCraterMoon(c, x, y, site) {
  c.fillStyle = site.color;
  c.beginPath(); c.arc(x, y, site.r, 0, Math.PI * 2); c.fill();
  // One big off-centre crater + two small ones.
  c.fillStyle = 'rgba(8,15,28,0.45)';
  c.beginPath(); c.arc(x - 8, y - 4, 13, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x + 11, y + 9, 6, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x + 4, y - 14, 4, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(233,242,245,0.5)';
  c.lineWidth = 2;
  c.beginPath(); c.arc(x - 8, y - 4, 13, 0, Math.PI * 2); c.stroke();
}

function drawIceDwarf(c, x, y, site) {
  c.fillStyle = site.color;
  c.beginPath(); c.arc(x, y, site.r, 0, Math.PI * 2); c.fill();
  // Stepped ice bands.
  c.fillStyle = 'rgba(233,242,245,0.55)';
  c.fillRect(x - site.r, y - 6, site.r * 2, 4);
  c.fillRect(x - site.r + 6, y + 6, site.r * 2 - 12, 4);
  c.fillStyle = 'rgba(8,15,28,0.5)';
  c.fillRect(x - site.r, y + 12, site.r * 2, 3);
  // Tiny drill rig silhouette on top.
  c.strokeStyle = '#2A2118';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 4, y - site.r + 2); c.lineTo(x, y - site.r - 10); c.lineTo(x + 4, y - site.r + 2);
  c.stroke();
  c.fillStyle = '#2A2118';
  c.fillRect(x - 1.5, y - site.r - 12, 3, 4);
}

function drawRelay(c, x, y, site) {
  // Tuning-fork station body with a broken antenna mast.
  c.strokeStyle = site.color;
  c.lineWidth = 6;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - 10, y + 12); c.lineTo(x - 10, y - 10);
  c.moveTo(x + 10, y + 12); c.lineTo(x + 10, y - 10);
  c.moveTo(x - 10, y + 12); c.lineTo(x + 10, y + 12);
  c.stroke();
  c.fillStyle = site.color;
  c.fillRect(x - 13, y + 10, 26, 7);
  // Broken mast: a stub and a drifting fragment.
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x, y - 22); c.stroke();
  c.beginPath(); c.moveTo(x + 8, y - 28); c.lineTo(x + 16, y - 34); c.stroke();
  c.fillStyle = PALETTE.fuel;
  c.beginPath(); c.arc(x, y - 24, 2.5, 0, Math.PI * 2); c.fill();
}

function drawGiant(c, x, y, site) {
  // Back ring, sphere, front ring — the ring passes through the planet.
  c.strokeStyle = 'rgba(128,116,205,0.75)';
  c.lineWidth = 7;
  c.save();
  c.translate(x, y);
  c.rotate(-0.42);
  c.beginPath(); c.ellipse(0, 0, site.r + 26, 12, 0, Math.PI, Math.PI * 2); c.stroke();
  c.restore();
  c.fillStyle = site.color;
  c.beginPath(); c.arc(x, y, site.r, 0, Math.PI * 2); c.fill();
  // Violet bands and the dark seam in the ring.
  c.fillStyle = 'rgba(8,15,28,0.30)';
  c.fillRect(x - site.r, y - 12, site.r * 2, 6);
  c.fillRect(x - site.r + 8, y + 14, site.r * 2 - 16, 5);
  c.save();
  c.translate(x, y);
  c.rotate(-0.42);
  c.strokeStyle = 'rgba(128,116,205,0.9)';
  c.lineWidth = 7;
  c.beginPath(); c.ellipse(0, 0, site.r + 26, 12, 0, 0, Math.PI); c.stroke();
  // Dark seam across the front ring.
  c.strokeStyle = '#080F1C';
  c.lineWidth = 8;
  c.beginPath(); c.ellipse(0, 0, site.r + 26, 12, 0, 0.5, 0.72); c.stroke();
  c.restore();
}

function drawGlassMoon(c, x, y, site) {
  c.fillStyle = site.color;
  c.beginPath(); c.arc(x, y, site.r, 0, Math.PI * 2); c.fill();
  // Sharp-angled crack polygons clustered near one pole.
  c.strokeStyle = 'rgba(233,242,245,0.9)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x - 4, y - site.r + 2);
  c.lineTo(x + 6, y - site.r + 12);
  c.lineTo(x - 2, y - site.r + 20);
  c.lineTo(x + 10, y - site.r + 26);
  c.stroke();
  c.beginPath();
  c.moveTo(x + 12, y - site.r + 6);
  c.lineTo(x + 4, y - site.r + 16);
  c.lineTo(x + 14, y - site.r + 24);
  c.stroke();
  c.beginPath();
  c.moveTo(x - 14, y - site.r + 10);
  c.lineTo(x - 6, y - site.r + 18);
  c.stroke();
  c.fillStyle = 'rgba(8,15,28,0.25)';
  c.beginPath(); c.arc(x - 10, y + 12, 7, 0, Math.PI * 2); c.fill();
}

// ---- route line, ship, scan pulse ----

function drawRouteLine(c, G) {
  if (!G.route || G.state === 'title') return;
  const site = siteById(G.route);
  const d = dist(G.ship.x, G.ship.y, site.x, site.y);
  c.strokeStyle = 'rgba(112,232,219,0.65)';
  c.lineWidth = 2;
  c.setLineDash([8, 7]);
  c.beginPath();
  c.moveTo(cx(G.ship.x), cy(G.ship.y));
  c.lineTo(cx(site.x), cy(site.y));
  c.stroke();
  c.setLineDash([]);
  // Distance tag at the midpoint.
  const mx = (cx(G.ship.x) + cx(site.x)) / 2;
  const my = (cy(G.ship.y) + cy(site.y)) / 2;
  c.fillStyle = PALETTE.scan;
  c.font = '700 15px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(Math.round(d) + ' u', mx, my - 8);
  c.textAlign = 'left';
}

function drawShip(c, G) {
  const ship = G.ship;
  const x = cx(ship.x), y = cy(ship.y);

  // Drift track: four thin segments showing the true motion direction.
  if (ship.trail.length > 1) {
    c.strokeStyle = 'rgba(233,242,245,0.35)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(cx(ship.trail[0].x), cy(ship.trail[0].y));
    for (let i = 1; i < ship.trail.length; i++) c.lineTo(cx(ship.trail[i].x), cy(ship.trail[i].y));
    c.stroke();
  }

  // Exhaust motes left behind.
  for (const p of ship.particles) {
    c.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.8;
    c.fillStyle = PALETTE.fuel;
    c.beginPath();
    c.arc(cx(p.x), cy(p.y), 2.2, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  c.save();
  c.translate(x, y);
  c.rotate(ship.heading + Math.PI / 2); // sprite points up at heading -90deg
  // Thrust flame cone.
  if (ship.thrusting) {
    c.fillStyle = PALETTE.fuel;
    c.beginPath();
    c.moveTo(-6, 14);
    c.lineTo(0, 14 + 16 + Math.random() * 8);
    c.lineTo(6, 14);
    c.closePath();
    c.fill();
  }
  // Tuning-fork hull: two unequal prongs + amber engine block.
  c.fillStyle = '#E9F2F5';
  c.strokeStyle = '#0B1524';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-11, 12); c.lineTo(-11, -8); c.lineTo(-4, -8); c.lineTo(-4, 4);
  c.lineTo(4, 4); c.lineTo(4, -14); c.lineTo(11, -14); c.lineTo(11, 12);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = PALETTE.fuel;
  c.fillRect(-7, 10, 14, 5);
  // Brake puffs at the nose.
  if (ship.braking) {
    c.fillStyle = '#FFFFFF';
    c.beginPath(); c.arc(-9, -12, 3, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(9, -12, 3, 0, Math.PI * 2); c.fill();
  }
  c.restore();

  // Nose arrow: a small heading tick so direction reads at a glance.
  c.strokeStyle = 'rgba(233,242,245,0.8)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x + Math.cos(ship.heading) * 22, y + Math.sin(ship.heading) * 22);
  c.lineTo(x + Math.cos(ship.heading) * 30, y + Math.sin(ship.heading) * 30);
  c.stroke();

  // Docked tag: under the BERTH label (berth label sits at berth y+36),
  // so it never overlaps the label or the berth box.
  if (ship.docked && G.state === 'playing') {
    c.fillStyle = PALETTE.sub;
    c.font = '13px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('DOCKED — W TO LAUNCH', x, y + 56);
    c.textAlign = 'left';
  }
}

function drawScanPulse(c, G) {
  const p = G.survey.scanPulse;
  if (!p) return;
  const f = p.t / p.dur;
  const radius = 30 + f * GAME.scanRange;
  const x = cx(G.ship.x), y = cy(G.ship.y);
  c.strokeStyle = 'rgba(112,232,219,' + (0.9 * (1 - f)).toFixed(2) + ')';
  c.lineWidth = 3;
  c.beginPath(); c.arc(x, y, radius, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = 'rgba(112,232,219,' + (0.35 * (1 - f)).toFixed(2) + ')';
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(x, y, radius * 0.72, 0, Math.PI * 2); c.stroke();
  // Hit sites flash their berth boxes.
  for (const id of p.hits) {
    const site = siteById(id);
    const b = berthOf(site);
    c.strokeStyle = 'rgba(112,232,219,' + (0.9 * (1 - f)).toFixed(2) + ')';
    c.lineWidth = 2.5;
    c.strokeRect(cx(b.x) - 24, cy(b.y) - 24, 48, 48);
  }
}

// ---- right instrument panel ----

function drawPanel(c, G) {
  const S = G.survey;
  const x = PANEL.x, y = PANEL.y, w = PANEL.w;
  c.fillStyle = PALETTE.panel;
  roundRect(c, x, y, w, PANEL.h, 6);
  c.fill();
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 1;
  roundRect(c, x, y, w, PANEL.h, 6);
  c.stroke();

  let py = y + 34;
  c.fillStyle = PALETTE.sub;
  c.font = '700 15px system-ui, sans-serif';
  c.fillText('CHART FIXES', x + 18, py);
  c.fillStyle = PALETTE.text;
  c.font = '700 44px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  c.fillText(S.fixes + ' / ' + GAME.fixesToWin, x + 18, py + 52);
  // Fix pips.
  for (let i = 0; i < GAME.fixesToWin; i++) {
    c.fillStyle = i < S.fixes ? PALETTE.scan : PALETTE.panelEdge;
    c.beginPath();
    c.arc(x + 24 + i * 30, py + 78, 9, 0, Math.PI * 2);
    c.fill();
  }

  py += 116;
  c.fillStyle = PALETTE.sub;
  c.font = '700 15px system-ui, sans-serif';
  c.fillText('FUEL', x + 18, py);
  const fuel = G.ship.fuel;
  c.fillStyle = fuel <= 20 ? PALETTE.danger : PALETTE.fuel;
  c.font = '700 44px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  c.fillText(Math.floor(fuel) + '', x + 18, py + 52);
  c.font = '20px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  c.fillStyle = PALETTE.sub;
  c.fillText('/ 100', x + 108, py + 52);
  // Fuel bar.
  c.fillStyle = PALETTE.panelEdge;
  c.fillRect(x + 18, py + 66, w - 36, 12);
  c.fillStyle = fuel <= 20 ? PALETTE.danger : PALETTE.fuel;
  c.fillRect(x + 18, py + 66, (w - 36) * (fuel / GAME.fuelMax), 12);
  if (G.stormBurning) {
    c.fillStyle = PALETTE.danger;
    c.font = '700 14px system-ui, sans-serif';
    c.fillText('STORM BURN −6/s', x + 18, py + 100);
  }

  py += 128;
  c.fillStyle = PALETTE.sub;
  c.font = '700 15px system-ui, sans-serif';
  c.fillText('FRONT CLOSES IN', x + 18, py);
  const t = Math.max(0, G.timeLeft);
  const mm = Math.floor(t / 60);
  const ss = Math.floor(t % 60);
  c.fillStyle = t <= 20 ? PALETTE.danger : PALETTE.text;
  c.font = '700 44px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  c.fillText(mm + ':' + String(ss).padStart(2, '0'), x + 18, py + 52);
  if (S.forecast) {
    const phase = stormPhase(G.elapsed);
    c.fillStyle = PALETTE.scan;
    c.font = '15px system-ui, sans-serif';
    c.fillText(phase.phase === 'hot'
      ? 'Seam calms in ' + Math.ceil(phase.nextIn) + 's'
      : 'Seam burns in ' + Math.ceil(phase.nextIn) + 's', x + 18, py + 78);
  }

  // Speed readout.
  py += 108;
  c.fillStyle = PALETTE.sub;
  c.font = '700 15px system-ui, sans-serif';
  c.fillText('VELOCITY', x + 18, py);
  c.fillStyle = PALETTE.text;
  c.font = '700 26px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  c.fillText(Math.round(shipSpeed(G.ship)) + ' u/s', x + 18, py + 34);

  // Discovery log, newest three.
  py += 62;
  c.strokeStyle = PALETTE.panelEdge;
  c.beginPath(); c.moveTo(x + 18, py); c.lineTo(x + w - 18, py); c.stroke();
  py += 28;
  c.fillStyle = PALETTE.sub;
  c.font = '700 15px system-ui, sans-serif';
  c.fillText('SURVEY LOG', x + 18, py);
  c.font = '15px system-ui, sans-serif';
  const shown = S.log.slice(0, 3);
  for (let i = 0; i < shown.length; i++) {
    c.fillStyle = i === 0 ? PALETTE.text : PALETTE.sub;
    c.fillText('▸ ' + shown[i].text, x + 18, py + 26 + i * 24, w - 36);
  }
  if (shown.length === 0) {
    c.fillStyle = PALETTE.dim;
    c.fillText('No fixes yet — dock at a site.', x + 18, py + 26);
  }

  // Scan answer / dock hint, under the log.
  const note = G.survey.scanNoteT < 2.5 ? G.survey.scanNote : '';
  const hint = G.survey.dockHintT < 2.5 ? G.survey.dockHint : '';
  const msg = hint || note;
  if (msg) {
    c.fillStyle = hint ? PALETTE.danger : PALETTE.scan;
    c.font = '700 15px system-ui, sans-serif';
    c.fillText(msg, x + 18, py + 26 + 3 * 24 + 8, w - 36);
  }
}

// ---- discovery banner ----

function drawBanner(c, G) {
  const b = G.survey.banner;
  if (!b) return;
  const fade = b.t > b.dur - 0.5 ? (b.dur - b.t) / 0.5 : 1;
  const w = 560, h = 78;
  const x = (CANVAS_W - w) / 2, y = 130;
  c.globalAlpha = Math.max(0, fade);
  c.fillStyle = 'rgba(16,30,45,0.94)';
  roundRect(c, x, y, w, h, 8);
  c.fill();
  c.strokeStyle = PALETTE.scan;
  c.lineWidth = 2;
  roundRect(c, x, y, w, h, 8);
  c.stroke();
  c.fillStyle = PALETTE.scan;
  c.font = '700 24px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(b.title, CANVAS_W / 2, y + 32);
  c.fillStyle = PALETTE.text;
  c.font = '17px system-ui, sans-serif';
  c.fillText(b.sub, CANVAS_W / 2, y + 60);
  c.textAlign = 'left';
  c.globalAlpha = 1;
}

// ---- overlays ----

function dimScreen(c) {
  c.fillStyle = 'rgba(4,7,13,0.72)';
  c.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function card(c, x, y, w, h) {
  c.fillStyle = 'rgba(16,30,45,0.97)';
  roundRect(c, x, y, w, h, 10);
  c.fill();
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 2;
  roundRect(c, x, y, w, h, 10);
  c.stroke();
}

function drawTitleScreen(c, G) {
  dimScreen(c);
  const w = 640, h = 330;
  const x = (CANVAS_W - w) / 2, y = 200;
  card(c, x, y, w, h);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.text;
  c.font = '700 44px system-ui, sans-serif';
  c.fillText('PALE SEAM SURVEY', CANVAS_W / 2, y + 66);
  c.fillStyle = PALETTE.sub;
  c.font = '20px system-ui, sans-serif';
  c.fillText('File four fixes. Return to Keel before the front closes.', CANVAS_W / 2, y + 106);
  c.fillStyle = PALETTE.text;
  c.font = '18px system-ui, sans-serif';
  c.fillText('120 seconds · 100 fuel · 7 fixes on the chart · the Seam burns 6 fuel/s', CANVAS_W / 2, y + 146);
  c.fillStyle = PALETTE.scan;
  c.font = '700 22px system-ui, sans-serif';
  c.fillText('ENTER — LAUNCH', CANVAS_W / 2, y + 196);
  c.fillStyle = PALETTE.dim;
  c.font = '16px system-ui, sans-serif';
  c.fillText('W thrust · A/D turn · S brake · Q scan · E dock · click a site to set a route', CANVAS_W / 2, y + 232);
  c.fillText('Dock at a berth (36u, ≤24 u/s) — each discovery rewrites the way home.', CANVAS_W / 2, y + 258);
  c.textAlign = 'left';
}

function drawPausedScreen(c, G) {
  dimScreen(c);
  const w = 480, h = 220;
  const x = (CANVAS_W - w) / 2, y = 280;
  card(c, x, y, w, h);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.text;
  c.font = '700 34px system-ui, sans-serif';
  c.fillText('PAUSED', CANVAS_W / 2, y + 62);
  c.fillStyle = PALETTE.sub;
  c.font = '18px system-ui, sans-serif';
  c.fillText('The clock and the storm are holding.', CANVAS_W / 2, y + 100);
  c.fillStyle = PALETTE.scan;
  c.font = '700 20px system-ui, sans-serif';
  c.fillText('ENTER — RESUME      R — RESTART', CANVAS_W / 2, y + 152);
  c.textAlign = 'left';
}

function drawRestartScreen(c, G) {
  dimScreen(c);
  const w = 480, h = 220;
  const x = (CANVAS_W - w) / 2, y = 280;
  card(c, x, y, w, h);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.text;
  c.font = '700 34px system-ui, sans-serif';
  c.fillText('RESTART SORTIE?', CANVAS_W / 2, y + 62);
  c.fillStyle = PALETTE.sub;
  c.font = '18px system-ui, sans-serif';
  c.fillText('Fuel, fixes and the clock all reset.', CANVAS_W / 2, y + 100);
  c.fillStyle = PALETTE.scan;
  c.font = '700 20px system-ui, sans-serif';
  c.fillText('ENTER — YES      ESC — KEEP FLYING', CANVAS_W / 2, y + 152);
  c.textAlign = 'left';
}

function drawFiledScreen(c, G) {
  dimScreen(c);
  const w = 620, h = 360;
  const x = (CANVAS_W - w) / 2, y = 190;
  card(c, x, y, w, h);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.scan;
  c.font = '700 40px system-ui, sans-serif';
  c.fillText('CHART FILED', CANVAS_W / 2, y + 64);
  c.fillStyle = PALETTE.text;
  c.font = '20px system-ui, sans-serif';
  c.fillText('The survey is home. ' + G.survey.fixes + ' fixes filed at Keel Anchorage.', CANVAS_W / 2, y + 104);
  c.fillStyle = PALETTE.sub;
  c.font = '18px system-ui, sans-serif';
  const t = Math.max(0, G.timeLeft);
  c.fillText('Fuel left ' + Math.floor(G.ship.fuel) + ' · ' + Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + ' to spare', CANVAS_W / 2, y + 140);
  // The log, newest first.
  c.font = '17px system-ui, sans-serif';
  const entries = G.survey.log.slice(0, 5);
  for (let i = 0; i < entries.length; i++) {
    c.fillStyle = i === 0 ? PALETTE.text : PALETTE.sub;
    c.fillText('▸ ' + entries[i].text, CANVAS_W / 2, y + 178 + i * 26);
  }
  c.fillStyle = PALETTE.scan;
  c.font = '700 20px system-ui, sans-serif';
  c.fillText('ENTER — FLY AGAIN', CANVAS_W / 2, y + 318);
  c.textAlign = 'left';
}

function drawLostScreen(c, G) {
  dimScreen(c);
  const w = 620, h = 320;
  const x = (CANVAS_W - w) / 2, y = 210;
  card(c, x, y, w, h);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.danger;
  c.font = '700 40px system-ui, sans-serif';
  c.fillText('THE FRONT CLOSED', CANVAS_W / 2, y + 64);
  c.fillStyle = PALETTE.text;
  c.font = '20px system-ui, sans-serif';
  c.fillText('The storm took the chart. ' + G.survey.fixes + ' of ' + GAME.fixesToWin + ' fixes filed.', CANVAS_W / 2, y + 104);
  c.fillStyle = PALETTE.sub;
  c.font = '18px system-ui, sans-serif';
  c.fillText('The near sites are the patient route — Tallow first, then the Seam.', CANVAS_W / 2, y + 140);
  c.fillStyle = PALETTE.scan;
  c.font = '700 20px system-ui, sans-serif';
  c.fillText('ENTER — FLY AGAIN', CANVAS_W / 2, y + 196);
  c.textAlign = 'left';
}

// Rounded-rect path helper (avoids ctx.roundRect for older canvas builds).
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
