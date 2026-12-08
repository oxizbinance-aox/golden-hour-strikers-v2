// Deterministic screenshot staging: same seed always gives the same frame.
// Runs the real match simulation with the autopilot driving Crimson the
// way a human would (chase, dribble at goal, shoot from a real chance).
// ?shot=start | play | goal | end, &seed=N (default 7).
import { CFG } from './config.js';
import { createMatch, startMatch, startKickoff, step, autopilotInput } from './world.js';

const MAX_STEPS = 60 * 260; // 260s of simulated play, hard bound

function runSteps(m, n, inputFn) {
  for (let i = 0; i < n; i++) {
    if (m.phase === 'fulltime') break;
    step(m, inputFn ? inputFn(m) : autopilotInput(m));
  }
}

export function stageShot(shot, seed = 7) {
  const m = createMatch(seed, 'PRO');
  if (shot === 'start') {
    // Title screen: compact title, full pitch, both teams, ball on the spot.
    startKickoff(m, 'C');
    m.phase = 'title';
    m.cam.zoom = CFG.CAM_ZOOM_WIDE;
    m.cam.x = 544 + CFG.PITCH_X; m.cam.y = 272 + CFG.PITCH_Y;
    return { m, staged: 'title' };
  }
  startMatch(m);
  runSteps(m, 60, null); // kickoff settles into play
  if (shot === 'play') {
    // Mid-play, ~11.9s in (step 711): Irfan carries through dead-centre
    // midfield, ball (545,269), all 10 players in frame and both penalty
    // boxes at the frame edges — no big empty-green side. Fixed step
    // count only; the sim RNG stream is untouched.
    runSteps(m, 651, null);
    let guard = 0;
    while (m.phase !== 'play' && guard++ < 60 * 10) step(m, autopilotInput(m));
    return { m, staged: 'mid-play' };
  }
  if (shot === 'goal') {
    // Play until a goal lands, then hold the banner ~0.5s in.
    let steps = 0;
    while (m.phase !== 'goal' && steps < MAX_STEPS) { step(m, autopilotInput(m)); steps++; }
    if (m.phase !== 'goal') {
      // Fallback: a real set-piece through the real goal path — ball driven
      // into the Navy net, so the banner/confetti/net-bulge all fire.
      startKickoff(m, 'C');
      runSteps(m, 60, null);
      const b = m.ball;
      b.owner = null; b.x = CFG.PITCH_W - 4; b.y = 272; b.vx = 300; b.vy = 0;
      b.lastTouch = 'C';
      let g = 0;
      while (m.phase !== 'goal' && g++ < 60 * 3) step(m, autopilotInput(m));
    }
    // Stage the moment for the frame: ball dead-centre in the mouth, fully
    // inside the net (goal line + depth - 10), so it reads as IN the net
    // rather than on the line. Hold ~0.5s in: the net bulge is near its
    // peak (it dies at 0.9s) and the confetti is still dense at the goal.
    if (m.phase === 'goal') {
      const side = m.goalInfo.team === 'C' ? 'R' : 'L';
      m.ball.x = side === 'R' ? CFG.PITCH_W + CFG.GOAL_DEPTH - 10 : -(CFG.GOAL_DEPTH - 10);
      m.ball.y = 272;
    }
    runSteps(m, 30, () => ({ mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, passPressed: false, switchPressed: false }));
    return { m, staged: 'goal', natural: m.phase === 'goal' };
  }
  // end: a whole match, autopilot vs AI, real final stats.
  runSteps(m, MAX_STEPS, null);
  return { m, staged: 'full-time' };
}

export function shotFromURL() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(q.get('seed') ?? 7) || 7 };
}
