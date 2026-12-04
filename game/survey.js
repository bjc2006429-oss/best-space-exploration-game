'use strict';
/* Pale Seam Survey — survey loop: scanning, docking, the five one-time
   discoveries, the discovery log, and the win / loss checks. */

// What docking at each site does, the first time only. `G` is the game state.
const DISCOVERIES = {
  silt: {
    title: 'Wind-vane log recovered',
    log: 'Silt-Eye · +1 fix · forecast online',
    apply(G) { G.forecast = true; },
  },
  tallow: {
    title: 'Reserve fuel tapped',
    log: 'Tallow Well · +1 fix · +36 fuel',
    apply(G) { G.ship.fuel = Math.min(GAME.fuelMax, G.ship.fuel + 36); },
  },
  hem: {
    title: 'Relay calibration held',
    log: 'Hem Relay · +1 fix · north passage open',
    apply(G) { G.gaps.north = true; },
  },
  fray: {
    title: 'Shepherd beacon lit',
    log: 'Fray Crown · +2 fixes · +18 fuel',
    apply(G) { G.ship.fuel = Math.min(GAME.fuelMax, G.ship.fuel + 18); },
  },
  glass: {
    title: 'Crack survey filed',
    log: 'Glass Shoal · +2 fixes · south passage open',
    apply(G) { G.gaps.south = true; },
  },
};

function newSurvey() {
  return {
    fixes: 0,
    forecast: false,                 // Silt-Eye discovery: show phase timing
    gaps: { north: false, south: false },
    found: {},                       // site id -> true once its discovery paid out
    revealed: {},                    // site id -> true once scanned
    log: [],                         // newest first, { text, t }
    scanCooldown: 0,
    scanPulse: null,                 // { t, dur, hits: [site ids] } while animating
    scanNote: '',                    // one-line scan answer, shown briefly
    scanNoteT: 0,
    dockHint: '',                    // why a dock attempt failed, shown briefly
    dockHintT: 0,
    banner: null,                    // { title, sub, t, dur } discovery banner
  };
}

function addLog(G, text) {
  G.survey.log.unshift({ text, t: G.elapsed });
  if (G.survey.log.length > 8) G.survey.log.length = 8;
}

function setBanner(G, title, sub) {
  G.survey.banner = { title, sub, t: 0, dur: 3.2 };
}

// Q: free scan. Reads every site centre within 170 units, reveals its berth
// and exact reward; an empty sweep answers in words. 2 s cooldown.
function tryScan(G) {
  const S = G.survey;
  if (G.state !== 'playing' || S.scanCooldown > 0) return;
  S.scanCooldown = GAME.scanCooldown;
  const hits = [];
  for (const site of SITES) {
    if (site.id === 'keel') continue;
    if (dist(G.ship.x, G.ship.y, site.x, site.y) <= GAME.scanRange) {
      hits.push(site.id);
      S.revealed[site.id] = true;
    }
  }
  S.scanPulse = { t: 0, dur: 0.45, hits };
  if (hits.length > 0) {
    const names = hits.map((id) => siteById(id).short).join(' · ');
    S.scanNote = 'ECHO: ' + names;
    playScanPing();
  } else {
    S.scanNote = 'NO SITE IN RANGE';
  }
  S.scanNoteT = 0;
  playScanSweep();
}

// E: dock at a berth within 36 units and speed at most 24. A failed attempt
// tells the pilot the remaining distance or the speed still to shed.
function tryDock(G) {
  if (G.state !== 'playing') return;
  const S = G.survey;
  const ship = G.ship;
  let best = null;
  let bestD = Infinity;
  for (const site of SITES) {
    const b = berthOf(site);
    const d = dist(ship.x, ship.y, b.x, b.y);
    if (d < bestD) { bestD = d; best = site; }
  }
  if (!best) return;
  const speed = shipSpeed(ship);
  if (bestD > GAME.dockRange) {
    S.dockHint = 'BERTH ' + Math.round(bestD) + 'u — CLOSE TO ' + Math.round(GAME.dockRange) + 'u';
    S.dockHintT = 0;
    return;
  }
  if (speed > GAME.dockSpeed) {
    S.dockHint = 'TOO FAST ' + Math.round(speed) + 'u/s — SLOW TO ' + GAME.dockSpeed + 'u/s';
    S.dockHintT = 0;
    return;
  }
  dockAt(G, best);
}

// The ship is on the berth and slow enough: settle in and pay out.
function dockAt(G, site) {
  const S = G.survey;
  const ship = G.ship;
  const b = berthOf(site);
  ship.x = b.x;
  ship.y = b.y;
  ship.vx = 0;
  ship.vy = 0;
  ship.docked = true;
  ship.trail.length = 0;

  if (site.id === 'keel') {
    if (S.fixes >= GAME.fixesToWin) {
      // Chart complete and home: file it and end the sortie.
      addLog(G, 'Keel Anchorage · chart filed');
      G.state = 'filed';
      playFileChord();
      return;
    }
    addLog(G, 'Keel Anchorage · chart incomplete (' + S.fixes + '/' + GAME.fixesToWin + ')');
    setBanner(G, 'Keel Anchorage', 'Chart incomplete — ' + S.fixes + ' / ' + GAME.fixesToWin + ' fixes. Launch again with W.');
    return;
  }

  if (!S.found[site.id]) {
    S.found[site.id] = true;
    const d = DISCOVERIES[site.id];
    d.apply(G);
    S.fixes += site.fixes;
    S.revealed[site.id] = true;
    addLog(G, d.log);
    setBanner(G, site.name, d.title + ' · +' + site.fixes + ' fix' + (site.fixes > 1 ? 'es' : ''));
    playDiscoveryChord();
  } else {
    setBanner(G, site.name, 'Already surveyed — nothing new here.');
  }
}

// Per-frame survey bookkeeping: cooldowns, pulse and hint timers, storm burn.
function updateSurvey(dt, G) {
  const S = G.survey;
  if (S.scanCooldown > 0) S.scanCooldown = Math.max(0, S.scanCooldown - dt);
  if (S.scanPulse) {
    S.scanPulse.t += dt;
    if (S.scanPulse.t >= S.scanPulse.dur) S.scanPulse = null;
  }
  S.scanNoteT += dt;
  S.dockHintT += dt;
  if (S.banner) {
    S.banner.t += dt;
    if (S.banner.t >= S.banner.dur) S.banner = null;
  }

  // Burning band: 6 fuel / s while the ship sits in it during a hot phase.
  const phase = stormPhase(G.elapsed);
  if (phase.phase === 'hot' && inStorm(G.ship.x, G.ship.y, S.gaps)) {
    G.ship.fuel = Math.max(0, G.ship.fuel - STORM.burn * dt);
    G.stormBurning = true;
  } else {
    G.stormBurning = false;
  }

  // The front closes: out of time and not home is a lost sortie.
  if (G.timeLeft <= 0 && G.state === 'playing') {
    G.state = 'lost';
    playFileChord();
  }
}
