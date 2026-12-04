'use strict';
/* Pale Seam Survey — flight model: turning, thrust, braking, fuel burn,
   drift, and the chart edge. Steering and coasting are free; only thrust
   and braking spend fuel, so a burn-and-glide line is cheap but slow. */

function newShip() {
  const keel = siteById('keel');
  const berth = berthOf(keel);
  return {
    x: berth.x, y: berth.y,       // chart coordinates
    heading: -Math.PI / 2,       // nose up: -90 deg
    vx: 0, vy: 0,
    fuel: GAME.fuelStart,
    docked: true,                // starts berthed at Keel
    thrusting: false,
    braking: false,
    trail: [],                   // recent positions, for the drift track
    particles: [],               // exhaust motes left behind
  };
}

function shipSpeed(ship) {
  return Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
}

// One physics step. `keys` is the live key set from input.js.
// Returns nothing; mutates the ship in place.
function updateFlight(dt, keys, ship) {
  ship.thrusting = false;
  ship.braking = false;

  // Turning is free and always available, even out of fuel.
  if (keys.left) ship.heading -= GAME.turnRate * dt;
  if (keys.right) ship.heading += GAME.turnRate * dt;

  // Main thrust: burns fuel, accelerates along the nose.
  if (keys.thrust && ship.fuel > 0) {
    ship.thrusting = true;
    ship.fuel = Math.max(0, ship.fuel - GAME.thrustFuel * dt);
    ship.vx += Math.cos(ship.heading) * GAME.thrustAccel * dt;
    ship.vy += Math.sin(ship.heading) * GAME.thrustAccel * dt;
    spawnExhaust(ship, dt);
  }

  // Brake: burns fuel, decelerates along the velocity direction.
  if (keys.brake && ship.fuel > 0) {
    const speed = shipSpeed(ship);
    if (speed > 0.5) {
      ship.braking = true;
      ship.fuel = Math.max(0, ship.fuel - GAME.brakeFuel * dt);
      const cut = Math.min(speed, GAME.brakeDecel * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }

  // Single speed cap.
  const speed = shipSpeed(ship);
  if (speed > GAME.maxSpeed) {
    ship.vx = (ship.vx / speed) * GAME.maxSpeed;
    ship.vy = (ship.vy / speed) * GAME.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Chart edge: kill the outward velocity component, never bounce, never stick.
  if (ship.x < 0) { ship.x = 0; if (ship.vx < 0) ship.vx = 0; }
  if (ship.x > CHART.w) { ship.x = CHART.w; if (ship.vx > 0) ship.vx = 0; }
  if (ship.y < 0) { ship.y = 0; if (ship.vy < 0) ship.vy = 0; }
  if (ship.y > CHART.h) { ship.y = CHART.h; if (ship.vy > 0) ship.vy = 0; }

  // Drift track: keep the last ~1.6 s of positions, sampled sparsely.
  const last = ship.trail[ship.trail.length - 1];
  if (!last || dist(last.x, last.y, ship.x, ship.y) > 6) {
    ship.trail.push({ x: ship.x, y: ship.y });
    if (ship.trail.length > 42) ship.trail.shift();
  }

  // Exhaust motes drift and fade.
  for (let i = ship.particles.length - 1; i >= 0; i--) {
    const p = ship.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) ship.particles.splice(i, 1);
  }
}

// A short amber exhaust cone behind the nozzle while thrusting.
function spawnExhaust(ship, dt) {
  const tailX = ship.x - Math.cos(ship.heading) * 20;
  const tailY = ship.y - Math.sin(ship.heading) * 20;
  const n = Math.random() < dt * 60 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const spread = (Math.random() - 0.5) * 0.5;
    const a = ship.heading + Math.PI + spread;
    const sp = 26 + Math.random() * 30;
    ship.particles.push({
      x: tailX + (Math.random() - 0.5) * 6,
      y: tailY + (Math.random() - 0.5) * 6,
      vx: Math.cos(a) * sp + ship.vx * 0.35,
      vy: Math.sin(a) * sp + ship.vy * 0.35,
      life: 0.5 + Math.random() * 0.45,
      maxLife: 0.95,
    });
  }
  if (ship.particles.length > 90) ship.particles.splice(0, ship.particles.length - 90);
}
