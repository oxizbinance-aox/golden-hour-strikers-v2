// Golden Hour Strikers v2 — shell: fixed-step loop, input wiring, audio
// cues, pause/mute, buttons, and deterministic screenshot staging.
import { CFG, DIFFS } from './config.js';
import { createMatch, startMatch, startKickoff, step, autopilotInput, endMatch } from './world.js';
import { render, uiLayout } from './render.js';
import { bindInput, readInput, clickRect } from './input.js';
import { ensureAudio, playCue, toggleMute, isMuted } from './audio.js';
import { stageShot, shotFromURL } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let m;
let staged = null;
let paused = false;
let acc = 0;
let last = performance.now();

const stagedReq = shotFromURL();
if (stagedReq) {
  const out = stageShot(stagedReq.shot, stagedReq.seed);
  m = out.m;
  staged = out;
  window.__match = m;
  window.__staged = out;
  render(ctx, m, true);
  statusEl.textContent = `Staged ${out.staged}: Crimson ${m.score.C} Navy ${m.score.N}.`;
  window.__ready = true;
} else {
  m = createMatch(1, 'PRO');
  window.__match = m;
  // Title screen shows the pitch: park the teams in formation first.
  startKickoff(m, 'C');
  m.phase = 'title';
  requestAnimationFrame(frame);
}

function setStatus() {
  const s = m.stats;
  statusEl.textContent = `Crimson ${m.score.C}, Navy ${m.score.N}. Shots ${s.shots.C}-${s.shots.N}, saves ${s.saves.C}-${s.saves.N}.`;
}

bindInput(canvas, {
  onPause() {
    if (m.phase === 'play') { paused = !paused; m.paused = paused; }
  },
  onMute() { toggleMute(); },
  onConfirm() {
    ensureAudio();
    if (m.phase === 'title') startMatch(m);
    else if (m.phase === 'fulltime') restart();
  },
  onClick(x, y) {
    ensureAudio();
    const L = uiLayout(m);
    if (clickRect(x, y, L.mute)) { toggleMute(); return; }
    if (m.phase === 'title') {
      const hit = L.diffs.find((d) => clickRect(x, y, d));
      if (hit) { m.diffKey = hit.key; m.diff = DIFFS[hit.key]; }
      if (clickRect(x, y, L.kickoff)) startMatch(m);
      return;
    }
    if (m.phase === 'fulltime' && clickRect(x, y, L.restart)) restart();
  },
});

function restart() {
  const key = m.diffKey;
  m = createMatch((Math.random() * 1e9) | 0, key);
  window.__match = m;
  paused = false;
  startMatch(m);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (paused) { render(ctx, m, isMuted()); return; }
  acc += dt;
  while (acc >= CFG.STEP) {
    acc -= CFG.STEP;
    const input = m.phase === 'play' ? readInput() : null;
    step(m, input);
    // Drain sound cues.
    for (const e of m.events) playCue(e);
    m.events.length = 0;
  }
  render(ctx, m, isMuted());
  setStatus();
}
