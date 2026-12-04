'use strict';
/* Pale Seam Survey — input: keyboard map and canvas pointer position.
   Keys are read live by main.js; edge-triggered actions (scan, dock,
   pause, launch) fire on keydown through the callback the game registers. */

// Live key state, read every frame by the flight model.
const keys = {
  thrust: false,  // W / ArrowUp
  left: false,    // A / ArrowLeft
  right: false,   // D / ArrowRight
  brake: false,   // S / ArrowDown
};

// Pointer position in canvas pixels (canvas is 1280x800, CSS-scaled).
const pointer = { x: 0, y: 0, inside: false };

// Set by main.js: onAction('launch' | 'scan' | 'dock' | 'pause' | 'restart'
// | 'confirm' | 'cancel').
let actionHandler = null;
function onAction(fn) { actionHandler = fn; }

function fire(action) {
  if (actionHandler) actionHandler(action);
}

function keyName(e) {
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}

function installInput(canvas) {
  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (k === 'w' || k === 'ArrowUp') { keys.thrust = true; e.preventDefault(); }
    else if (k === 'a' || k === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
    else if (k === 'd' || k === 'ArrowRight') { keys.right = true; e.preventDefault(); }
    else if (k === 's' || k === 'ArrowDown') { keys.brake = true; e.preventDefault(); }
    else if (k === 'q') { fire('scan'); }
    else if (k === 'e') { fire('dock'); }
    else if (k === 'Escape') { fire('pause'); }
    else if (k === 'Enter') { fire('confirm'); }
    else if (k === 'r') { fire('restart'); }
  });
  window.addEventListener('keyup', (e) => {
    const k = keyName(e);
    if (k === 'w' || k === 'ArrowUp') keys.thrust = false;
    else if (k === 'a' || k === 'ArrowLeft') keys.left = false;
    else if (k === 'd' || k === 'ArrowRight') keys.right = false;
    else if (k === 's' || k === 'ArrowDown') keys.brake = false;
  });
  // Keep the keys from sticking if the window loses focus mid-burn.
  window.addEventListener('blur', () => {
    keys.thrust = keys.left = keys.right = keys.brake = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * CANVAS_W;
    pointer.y = ((e.clientY - r.top) / r.height) * CANVAS_H;
    pointer.inside = true;
  });
  canvas.addEventListener('mouseleave', () => { pointer.inside = false; });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const cx = ((e.clientX - r.left) / r.width) * CANVAS_W;
    const cy = ((e.clientY - r.top) / r.height) * CANVAS_H;
    fire({ type: 'click', x: cx, y: cy });
  });
}
