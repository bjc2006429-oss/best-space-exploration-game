'use strict';
/* Pale Seam Survey — audio: four small WebAudio synth sounds, no files.
   The context is created on the first user gesture (launch), so a headless
   run or a muted tab never throws. Every call is a no-op without a context. */

let audioCtx = null;
let thrustNodes = null;

// Called from the first real input (Enter / click): unlocks audio.
function unlockAudio() {
  if (audioCtx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  } catch (e) {
    audioCtx = null;
  }
}

function masterGain(level) {
  const g = audioCtx.createGain();
  g.gain.value = level;
  g.connect(audioCtx.destination);
  return g;
}

// 1. Thrust hiss — looped filtered noise, started/stopped with the burner.
function setThrustSound(on) {
  if (!audioCtx) return;
  if (on && !thrustNodes) {
    try {
      const len = audioCtx.sampleRate * 1;
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.6;
      const g = audioCtx.createGain();
      g.gain.value = 0.05;
      src.connect(filter);
      filter.connect(g);
      g.connect(audioCtx.destination);
      src.start();
      thrustNodes = { src, g };
    } catch (e) {
      thrustNodes = null;
    }
  } else if (!on && thrustNodes) {
    try { thrustNodes.src.stop(); } catch (e) { /* already stopped */ }
    thrustNodes = null;
  }
}

// A short tone with an exponential tail.
function blip(freq, dur, type, level, when) {
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime + (when || 0);
    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(level, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch (e) { /* audio is decoration; never break the game */ }
}

// 2. Scan sweep — a rising sine as the pulse leaves the ship.
function playScanSweep() {
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t0);
    osc.frequency.exponentialRampToValueAtTime(1180, t0 + 0.4);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.09, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.5);
  } catch (e) { /* ignore */ }
}

// 3. Scan echo — two short falling pings when the sweep finds a site.
function playScanPing() {
  blip(1320, 0.16, 'sine', 0.10, 0.05);
  blip(880, 0.2, 'sine', 0.08, 0.18);
}

// 4. Discovery chord — three staggered triangle tones; the filing chord
// reuses it with a longer decay.
function playDiscoveryChord() {
  blip(523.25, 0.5, 'triangle', 0.11, 0);
  blip(659.25, 0.5, 'triangle', 0.11, 0.09);
  blip(783.99, 0.7, 'triangle', 0.11, 0.18);
}

function playFileChord() {
  blip(392.0, 0.9, 'triangle', 0.10, 0);
  blip(523.25, 0.9, 'triangle', 0.10, 0.12);
  blip(659.25, 1.2, 'triangle', 0.10, 0.24);
  blip(783.99, 1.4, 'triangle', 0.08, 0.36);
}
