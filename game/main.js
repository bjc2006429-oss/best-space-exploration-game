'use strict';
/* Pale Seam Survey — main: game state, the frame loop, the state machine
   (title / playing / paused / restart-confirm / filed / lost), route
   targeting by mouse, and the clock. States and tuning live in chart.js,
   flight in flight.js, survey in survey.js, drawing in render.js. */

function newGame() {
  return {
    state: 'title',        // title | playing | paused | confirm | filed | lost
    ship: newShip(),
    survey: newSurvey(),
    elapsed: 0,            // seconds since launch (drives the storm cycle)
    timeLeft: GAME.duration,
    stormBurning: false,
    route: null,           // site id, or null
    prevState: 'playing',  // where Esc returns from
    staged: false,         // set by the screenshot hook: freeze the clock
  };
}

let G = newGame();
let lastTs = 0;

function resetGame() {
  G = newGame();
  G.state = 'playing';
  G.ship.docked = false; // launch straight from the berth
  G.ship.x = berthOf(siteById('keel')).x;
  G.ship.y = berthOf(siteById('keel')).y;
  lastTs = 0;
}

function launch() {
  unlockAudio();
  if (G.state === 'title') {
    G.state = 'playing';
    G.ship.docked = false;
  } else if (G.state === 'paused') {
    G.state = 'playing';
  } else if (G.state === 'confirm') {
    resetGame();
  } else if (G.state === 'filed' || G.state === 'lost') {
    resetGame();
  }
}

function handleAction(action) {
  // Mouse clicks carry their position; everything else is a key name.
  if (typeof action === 'object' && action.type === 'click') {
    handleClick(action.x, action.y);
    return;
  }
  unlockAudio();
  if (action === 'confirm') {
    launch();
  } else if (action === 'pause') {
    if (G.state === 'playing') { G.prevState = 'playing'; G.state = 'paused'; }
    else if (G.state === 'paused') G.state = 'playing';
    else if (G.state === 'confirm') G.state = G.prevState;
  } else if (action === 'restart') {
    if (G.state === 'playing' || G.state === 'paused') {
      G.prevState = G.state === 'paused' ? 'paused' : 'playing';
      G.state = 'confirm';
    }
  } else if (action === 'scan') {
    tryScan(G);
  } else if (action === 'dock') {
    tryDock(G);
  }
}

// Clicks: on a site (or its label) set the route; on empty chart clear it.
function handleClick(x, y) {
  unlockAudio();
  if (G.state === 'title') { launch(); return; }
  if (G.state === 'filed' || G.state === 'lost') { launch(); return; }
  if (G.state !== 'playing') return;
  const chartX = x - CHART.x;
  const chartY = y - CHART.y;
  if (chartX < 0 || chartX > CHART.w || chartY < 0 || chartY > CHART.h) return;
  let best = null;
  let bestD = Infinity;
  for (const site of SITES) {
    // Generous click target: the body, its label, or its berth.
    const dBody = dist(chartX, chartY, site.x, site.y);
    const b = berthOf(site);
    const dBerth = dist(chartX, chartY, b.x, b.y);
    const d = Math.min(dBody, dBerth);
    if (d < bestD) { bestD = d; best = site; }
  }
  if (best && bestD <= Math.max(52, best.r + 26)) {
    G.route = best.id;
  } else {
    G.route = null;
  }
}

// One frame: advance the clock and the world, then draw.
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > 0.05) dt = 0.05; // tab-switch guard: never simulate a long jump

  if (G.state === 'playing' && !G.staged) {
    G.elapsed += dt;
    G.timeLeft = Math.max(0, GAME.duration - G.elapsed);

    // Leaving the berth: thrust lifts off.
    if (G.ship.docked && keys.thrust) G.ship.docked = false;
    if (!G.ship.docked) updateFlight(dt, keys, G.ship);
    updateSurvey(dt, G);
    setThrustSound(G.ship.thrusting && !G.ship.docked);
  } else {
    setThrustSound(false);
  }

  render(G);
}

function boot() {
  const canvas = document.getElementById('game');
  installInput(canvas);
  onAction(handleAction);
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

/* ---- test hook: stage the four screenshot states ----
   The play test drives the real keyboard path; this hook only sets the same
   fields a player can reach (fuel, fixes, clock, position, log, storm
   phase) so the four frames in the design doc can be rendered exactly.
   It is plain game state — no drawing is faked. */
window.__pale = {
  state() {
    return {
      game: G.state,
      fuel: Math.round(G.ship.fuel),
      fixes: G.survey.fixes,
      timeLeft: Math.round(G.timeLeft),
      x: Math.round(G.ship.x),
      y: Math.round(G.ship.y),
      speed: Math.round(shipSpeed(G.ship)),
      log: G.survey.log.map((e) => e.text),
    };
  },
  stage(name) {
    resetGame();
    const S = G.survey;
    const ship = G.ship;
    const setLog = (texts) => {
      S.log = texts.map((t) => ({ text: t, t: 0 }));
    };
    const park = (siteId, dx, dy) => {
      const s = siteById(siteId);
      ship.x = s.x + (dx || 0);
      ship.y = s.y + (dy || 0);
      ship.vx = 0; ship.vy = 0;
      ship.docked = false;
    };
    if (name === 'cover') {
      // 88 fuel · 2/4 · 1:18 — gliding west of the burning Seam, aiming at Glass Shoal.
      // elapsed = 120 - 78 = 42, so the 20 s storm cycle reads hot (42 % 20 = 2).
      G.elapsed = 42; G.timeLeft = 78;
      ship.fuel = 88;
      S.fixes = 2;
      S.found.silt = true; S.found.tallow = true;
      S.forecast = true;
      S.revealed.silt = true; S.revealed.tallow = true;
      setLog(['Tallow Well · +1 fix · +36 fuel', 'Silt-Eye · +1 fix · forecast online']);
      ship.x = 470; ship.y = 380;
      ship.heading = Math.atan2(438 - 380, 763 - 470);
      ship.vx = 34; ship.vy = 12;
      ship.trail = [
        { x: 380, y: 330 }, { x: 400, y: 342 }, { x: 420, y: 354 },
        { x: 440, y: 366 }, { x: 455, y: 373 },
      ];
      G.route = 'glass';
    } else if (name === 'scan') {
      // 78 fuel · 2/4 · 1:05 — calm Seam crossed, scan ring over Glass Shoal.
      // elapsed = 120 - 65 = 55, storm calm (55 % 20 = 15).
      G.elapsed = 55; G.timeLeft = 65;
      ship.fuel = 78;
      S.fixes = 2;
      S.found.silt = true; S.found.tallow = true;
      S.forecast = true;
      S.revealed.silt = true; S.revealed.tallow = true; S.revealed.glass = true;
      setLog(['Tallow Well · +1 fix · +36 fuel', 'Silt-Eye · +1 fix · forecast online']);
      park('glass', -120, -40);
      ship.heading = Math.atan2(40, 120);
      ship.vx = 12; ship.vy = 4;
      ship.trail = [{ x: 600, y: 380 }, { x: 620, y: 390 }, { x: 630, y: 395 }];
      S.scanPulse = { t: 0.2, dur: 0.45, hits: ['glass'] };
      S.scanNote = 'ECHO: Glass Shoal';
      S.scanNoteT = 0;
      G.route = 'glass';
    } else if (name === 'discovery') {
      // 73 fuel · 4/4 · 0:58 — docked at Glass Shoal, south passage cut.
      // elapsed = 120 - 58 = 62, storm hot (62 % 20 = 2), gap visibly open.
      G.elapsed = 62; G.timeLeft = 58;
      ship.fuel = 73;
      S.fixes = 4;
      S.found.silt = true; S.found.tallow = true; S.found.glass = true;
      S.forecast = true;
      S.gaps.south = true;
      S.revealed.silt = true; S.revealed.tallow = true; S.revealed.glass = true;
      setLog([
        'Glass Shoal · +2 fixes · south passage open',
        'Tallow Well · +1 fix · +36 fuel',
        'Silt-Eye · +1 fix · forecast online',
      ]);
      const b = berthOf(siteById('glass'));
      ship.x = b.x; ship.y = b.y;
      ship.heading = -Math.PI / 2;
      ship.docked = true;
      setBanner(G, 'Glass Shoal', 'Crack survey filed · +2 fixes');
      G.route = 'keel';
    } else if (name === 'filed') {
      // 56 fuel · 4 filed · 0:25 — back at Keel, return track through the gap.
      G.elapsed = 95; G.timeLeft = 25;
      ship.fuel = 56;
      S.fixes = 4;
      S.found.silt = true; S.found.tallow = true; S.found.glass = true;
      S.forecast = true;
      S.gaps.south = true;
      S.revealed.silt = true; S.revealed.tallow = true; S.revealed.glass = true;
      setLog([
        'Keel Anchorage · chart filed',
        'Glass Shoal · +2 fixes · south passage open',
        'Tallow Well · +1 fix · +36 fuel',
      ]);
      const b = berthOf(siteById('keel'));
      ship.x = b.x; ship.y = b.y;
      ship.heading = -Math.PI / 2;
      ship.docked = true;
      ship.trail = [
        { x: 763, y: 470 }, { x: 700, y: 460 }, { x: 620, y: 448 },
        { x: 565, y: 442 }, { x: 480, y: 452 }, { x: 360, y: 470 },
        { x: 240, y: 478 }, { x: 160, y: 476 },
      ];
      G.state = 'filed';
    }
    G.staged = true; // freeze clock, timers and pulses so the frame is exact
    lastTs = 0;
  },
};
