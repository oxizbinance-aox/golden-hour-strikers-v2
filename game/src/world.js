// Golden Hour Strikers v2 — match simulation. Pure logic, no DOM: the same
// file runs in the browser and in Node (headless measurement of full-time
// stats). Pitch-local coordinates: x 0..1088, y 0..544, centre (544,272).
// Crimson attacks right (goal x=1088), Navy attacks left (goal x=0).
import { CFG, SQUADS, DIFFS } from './config.js';
import { mulberry32, clamp, dist } from './random.js';

const GOAL_TOP = 272 - CFG.GOAL_W / 2;
const GOAL_BOT = 272 + CFG.GOAL_W / 2;

export function createMatch(seed = 1, diffKey = 'PRO') {
  const rng = mulberry32(seed);
  const diff = DIFFS[diffKey] ?? DIFFS.PRO;
  const m = {
    seed, diffKey, diff, rng,
    phase: 'title',           // title | kickoff | play | goal | fulltime
    phaseT: 0,
    clock: CFG.MATCH_LEN,     // counts down in regulation, up in golden goal
    goldenGoal: false,
    score: { C: 0, N: 0 },
    players: [],
    ball: { x: 544, y: 272, vx: 0, vy: 0, owner: null, shot: null, trail: [], lastTouch: 'C' },
    controlled: 4,            // index into players (Crimson FW Eko at kickoff)
    charge: 0, charging: false,
    shotCooldown: { C: 0, N: 0 },
    stats: { shots: { C: 0, N: 0 }, saves: { C: 0, N: 0 }, poss: { C: 0, N: 0 } },
    cam: { x: 544 + CFG.PITCH_X, y: 272 + CFG.PITCH_Y, zoom: CFG.CAM_ZOOM_WIDE },
    events: [],               // sound cues consumed by the shell: whistle|kick|cheer
    goalInfo: null,           // { team, scorer } while the banner shows
    flash: 0, wave: 0, netBulge: null, confetti: [],
    auto: { holdT: 0, switched: 0 }, // autopilot scratch state
    result: null,             // 'CRIMSON WIN' | 'NAVY WIN' | 'DRAW' at full time
  };
  for (const s of SQUADS.CRIMSON) m.players.push(mkPlayer(m, 'C', s));
  for (const s of SQUADS.NAVY) m.players.push(mkPlayer(m, 'N', s));
  return m;
}

function mkPlayer(m, team, s) {
  return {
    team, num: s.num, name: s.name, role: s.role,
    x: s.x, y: s.y, hx: s.x, hy: s.y, vx: 0, vy: 0,
    dir: team === 'C' ? 0 : Math.PI, stamina: 1, bob: m.rng() * 6.28,
    diveY: null, // keeper's committed dive target while a shot is in flight
  };
}

export function startKickoff(m, kickingTeam = 'C') {
  for (const p of m.players) { p.x = p.hx; p.y = p.hy; p.vx = 0; p.vy = 0; p.diveY = null; }
  m.ball.x = 544; m.ball.y = 272; m.ball.vx = 0; m.ball.vy = 0;
  m.ball.owner = null; m.ball.shot = null; m.ball.trail = [];
  m.ball.lastTouch = kickingTeam;
  // Kicking team's midfielder takes the ball at the centre spot.
  const mf = m.players.find((p) => p.team === kickingTeam && p.role === 'MF');
  m.ball.owner = mf; m.ball.x = mf.x; m.ball.y = mf.y;
  m.controlled = m.players.indexOf(mf);
  m.charge = 0; m.charging = false;
  m.phase = 'kickoff'; m.phaseT = 0;
}

export function startMatch(m) {
  m.events.push('whistle');
  startKickoff(m, 'C');
}

// ---- shooting -----------------------------------------------------------

function goalXFor(team) { return team === 'C' ? CFG.PITCH_W : 0; }

// Would a struck ball on this line cross the goal line inside the mouth?
function onTarget(x, y, dx, dy, team) {
  const gx = goalXFor(team);
  if ((team === 'C' && dx <= 0.05) || (team === 'N' && dx >= -0.05)) return false;
  const t = (gx - x) / dx;
  if (t <= 0) return false;
  const yAt = y + dy * t;
  return yAt > GOAL_TOP + 4 && yAt < GOAL_BOT - 4;
}

export function shoot(m, p, power) {
  // Aim: at the goal with human error — some sprays go wide and do NOT
  // count as shots (L5: only on-target or saved/blocked count).
  const gx = goalXFor(p.team);
  const aimY = 272 + (m.rng() - 0.5) * 180;
  const dx = gx - p.x, dy = aimY - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const sp = CFG.SHOT_MIN + (CFG.SHOT_MAX - CFG.SHOT_MIN) * clamp(power, 0, 1);
  const ux = dx / len, uy = dy / len;
  const b = m.ball;
  b.owner = null;
  b.vx = ux * sp; b.vy = uy * sp;
  b.x = p.x + ux * 26; b.y = p.y + uy * 26;
  const ot = onTarget(b.x, b.y, ux, uy, p.team);
  b.shot = { team: p.team, onTarget: ot };
  if (ot) m.stats.shots[p.team]++;
  m.shotCooldown[p.team] = CFG.AI_SHOT_COOLDOWN;
  b.lastTouch = p.team;
  m.events.push('kick');
  // Keeper commits to one guess: the projected crossing point (one dive).
  const gk = m.players.find((q) => q.team !== p.team && q.role === 'GK');
  if (gk && ot) {
    const t = (gx - b.x) / ux;
    gk.diveY = clamp(b.y + uy * t, GOAL_TOP - 10, GOAL_BOT + 10);
  }
}

export function passBall(m, p) {
  const mates = m.players.filter((q) => q.team === p.team && q !== p);
  const gx = goalXFor(p.team);
  let best = null, bestScore = -1e9;
  for (const q of mates) {
    const fwd = p.team === 'C' ? q.x - p.x : p.x - q.x;
    const d = dist(p.x, p.y, q.x, q.y);
    const open = nearestOpp(m, q, p.team);
    const score = fwd * 0.9 - d * 0.25 + (open ? open : 200) * 0.6;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return;
  const dx = best.x - p.x, dy = best.y - p.y, len = Math.hypot(dx, dy) || 1;
  const b = m.ball;
  b.owner = null; b.shot = null;
  b.vx = (dx / len) * CFG.PASS_SPEED; b.vy = (dy / len) * CFG.PASS_SPEED;
  b.x = p.x + (dx / len) * 24; b.y = p.y + (dy / len) * 24;
  b.lastTouch = p.team;
  m.events.push('kick');
}

function nearestOpp(m, p, team) {
  let best = 1e9;
  for (const q of m.players) if (q.team !== team) best = Math.min(best, dist(p.x, p.y, q.x, q.y));
  return best;
}

// ---- autopilot: drives the controlled Crimson player like a human ------

export function autopilotInput(m) {
  const inp = { mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, passPressed: false, switchPressed: false };
  const me = m.players[m.controlled];
  const b = m.ball;
  const a = m.auto;
  if (m.phase !== 'play') return inp;
  const carrier = b.owner;
  if (carrier === me) {
    // With the ball: dribble at the Navy goal, shoot from a real chance.
    const gx = CFG.PITCH_W, dGoal = dist(me.x, me.y, gx, 272);
    const inRange = Math.abs(me.y - 272) < CFG.AI_SHOOT_HALF && dGoal < CFG.AI_SHOOT_DIST;
    const pressed = nearestOpp(m, me, 'C') < 46;
    if (inRange && m.shotCooldown.C <= 0 && m.rng() < CFG.STEP * 1.2) { // ~0.4s deliberation before pulling the trigger
      if (a.holdT <= 0) { a.holdT = 0.45; inp.shootHeld = true; }
      else { a.holdT -= CFG.STEP; inp.shootHeld = true; if (a.holdT <= 0) inp.shootReleased = true; }
      return inp;
    }
    if (pressed && m.rng() < CFG.STEP * 4) { inp.passPressed = true; return inp; }
    const tx = gx - 30, ty = 272 + (me.y - 272) * 0.4;
    steer(inp, me, tx, ty);
    inp.sprint = dGoal > 320;
    return inp;
  }
  if (carrier && carrier.team === 'N') { steer(inp, me, b.x, b.y); inp.sprint = dist(me.x, me.y, b.x, b.y) > 200; return inp; }
  steer(inp, me, b.x, b.y); // loose ball: chase it
  inp.sprint = dist(me.x, me.y, b.x, b.y) > 220;
  return inp;
}

function steer(inp, me, tx, ty) {
  const dx = tx - me.x, dy = ty - me.y, len = Math.hypot(dx, dy);
  if (len < 6) return;
  inp.mx = dx / len; inp.my = dy / len;
}

// ---- AI -----------------------------------------------------------------

function aiMove(m, p, dt) {
  const b = m.ball;
  const d = m.diff;
  const gxOwn = p.team === 'C' ? 0 : CFG.PITCH_W;      // goal we defend
  const gxAtt = goalXFor(p.team);                        // goal we attack
  let tx = p.hx, ty = p.hy, sp = CFG.SPEED_AI * d.aiSpeed;
  if (p.role === 'GK') {
    // Keeper with the ball distributes upfield instead of holding it.
    if (b.owner === p) {
      if (m.rng() < dt * 2.2) { passBall(m, p); return; }
      return; // brief hold while the pass is chosen
    }
    // Hold the line, track the ball; dive on a live shot.
    const dive = p.diveY;
    tx = gxOwn + (p.team === 'C' ? 34 : -34);
    ty = dive !== null ? dive : clamp(b.y, GOAL_TOP - 30, GOAL_BOT + 30);
    sp = CFG.SPEED_GK * d.keeper;
    if (b.shot && b.shot.team !== p.team && b.shot.onTarget) sp *= 1.3; // keeper commits hard to a live shot
  } else if (b.owner === p) {
    // Ball carrier: dribble at goal, shoot from a real chance, pass pressed.
    const dGoal = dist(p.x, p.y, gxAtt, 272);
    const inRange = Math.abs(p.y - 272) < CFG.AI_SHOOT_HALF && dGoal < CFG.AI_SHOOT_DIST;
    if (inRange && m.shotCooldown[p.team] <= 0 && m.rng() < dt * 2.6 * d.aiShoot) { // AI shoots about twice a second while in range
      shoot(m, p, 0.55 + m.rng() * 0.45);
      return;
    }
    if (nearestOpp(m, p, p.team) < 38 && m.rng() < dt * 0.8) { passBall(m, p); return; } // pressed carrier offloads, not instantly
    tx = gxAtt + (p.team === 'C' ? -30 : 30); ty = 272 + (p.y - 272) * 0.35;
  } else if (b.owner && b.owner.team === p.team) {
    // Support: push up into space ahead of the ball.
    const fwd = p.team === 'C' ? 1 : -1;
    tx = clamp(p.hx + fwd * 120 + (b.x - 544) * 0.25, 60, CFG.PITCH_W - 60);
    ty = clamp(p.hy + (b.y - 272) * 0.3, 50, CFG.PITCH_H - 50);
  } else if (b.owner) {
    // Defending: nearest presses, the rest goal-side of the ball.
    const pressers = m.players.filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b2) => dist(a.x, a.y, b.x, b.y) - dist(b2.x, b2.y, b.x, b.y));
    const pressing = pressers[0] === p || (pressers[1] === p && d.press > 1.05);
    if (pressing) { tx = b.x; ty = b.y; sp *= 1.06 * d.press; }
    else {
      tx = clamp(p.hx * 0.6 + b.x * 0.4, 60, CFG.PITCH_W - 60);
      ty = clamp(p.hy * 0.6 + b.y * 0.4, 50, CFG.PITCH_H - 50);
    }
  } else {
    tx = b.x; ty = b.y; // loose ball: everyone converges a little
    sp *= 0.9;
  }
  moveToward(m, p, tx, ty, sp, dt);
}

function moveToward(m, p, tx, ty, sp, dt) {
  const dx = tx - p.x, dy = ty - p.y, len = Math.hypot(dx, dy);
  if (len < 4) { p.vx = 0; p.vy = 0; return; }
  const carrying = m.ball.owner === p;
  const s = sp * (carrying ? CFG.DRIBBLE : 1);
  p.vx = (dx / len) * s; p.vy = (dy / len) * s;
  p.dir = Math.atan2(dy, dx);
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.x = clamp(p.x, 14, CFG.PITCH_W - 14); p.y = clamp(p.y, 14, CFG.PITCH_H - 14);
  p.bob += dt * 11;
}

// ---- main step ------------------------------------------------------------

export function step(m, input, dt = CFG.STEP) {
  m.shotCooldown.C = Math.max(0, m.shotCooldown.C - dt);
  m.shotCooldown.N = Math.max(0, m.shotCooldown.N - dt);
  m.flash = Math.max(0, m.flash - dt);
  m.wave = Math.max(0, m.wave - dt);
  if (m.netBulge) { m.netBulge.t -= dt; if (m.netBulge.t <= 0) m.netBulge = null; }

  if (m.phase === 'title') { updateCamera(m, dt); return; }

  if (m.phase === 'kickoff') {
    m.phaseT += dt;
    if (m.phaseT >= 1.0) { m.phase = 'play'; m.phaseT = 0; }
    updateCamera(m, dt);
    return;
  }

  if (m.phase === 'goal') {
    m.phaseT += dt;
    // Celebration bobbing; confetti keeps falling.
    for (const p of m.players) p.bob += dt * 8;
    updateConfetti(m, dt);
    if (m.phaseT >= CFG.GOAL_BANNER) {
      if (m.goldenGoal) { endMatch(m); return; }
      startKickoff(m, m.goalInfo.team === 'C' ? 'N' : 'C');
    }
    updateCamera(m, dt);
    return;
  }

  if (m.phase === 'fulltime') { updateCamera(m, dt); updateConfetti(m, dt); return; }

  // ---- play ----
  m.phaseT += dt;
  if (m.goldenGoal) {
    m.clock += dt;
    if (m.clock >= CFG.GOLDEN_GOAL_MAX) { endMatch(m); updateCamera(m, dt); return; }
  } else {
    m.clock -= dt;
    if (m.clock <= 0) {
      m.clock = 0;
      if (m.score.C === m.score.N) {
        m.goldenGoal = true; m.clock = 0;
        m.events.push('whistle');
      } else { endMatch(m); updateCamera(m, dt); return; }
    }
  }

  const me = m.players[m.controlled];
  const b = m.ball;

  // Possession clock.
  if (b.owner) m.stats.poss[b.owner.team] += dt;

  // --- controlled player (human / autopilot input) ---
  if (input) {
    if (input.switchPressed) switchControlled(m);
    const carrying = b.owner === me;
    let sp = CFG.SPEED_CONTROLLED;
    const wantSprint = input.sprint && me.stamina > 0.05 && (input.mx !== 0 || input.my !== 0);
    if (wantSprint) { sp *= CFG.SPRINT; me.stamina = Math.max(0, me.stamina - CFG.STAMINA_DRAIN * dt); }
    else me.stamina = Math.min(1, me.stamina + CFG.STAMINA_REGEN * dt);
    if (carrying) sp *= CFG.DRIBBLE;
    const len = Math.hypot(input.mx, input.my);
    if (len > 0.01) {
      me.vx = (input.mx / len) * sp; me.vy = (input.my / len) * sp;
      me.dir = Math.atan2(input.my, input.mx);
      me.x = clamp(me.x + me.vx * dt, 14, CFG.PITCH_W - 14);
      me.y = clamp(me.y + me.vy * dt, 14, CFG.PITCH_H - 14);
      me.bob += dt * 12;
    } else { me.vx = 0; me.vy = 0; }
    if (carrying) {
      if (input.shootHeld) { m.charging = true; m.charge = Math.min(1, m.charge + dt / CFG.SHOT_CHARGE); }
      if (input.shootReleased && m.charging) { shoot(m, me, 0.35 + 0.65 * m.charge); m.charge = 0; m.charging = false; }
      if (input.passPressed) { passBall(m, me); m.charge = 0; m.charging = false; }
    } else if (!input.shootHeld) { m.charge = 0; m.charging = false; }
  }

  // --- AI for everyone else (Navy all, Crimson non-controlled) ---
  for (let i = 0; i < m.players.length; i++) {
    if (i === m.controlled) continue;
    aiMove(m, m.players[i], dt);
  }
  // Controlled player doubles as the GK when selected — keep him goal-side.
  if (me.role === 'GK' && b.owner !== me) { /* human keeps the gloves */ }

  // --- ball ---
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + Math.cos(o.dir) * 22;
    b.y = o.y + Math.sin(o.dir) * 22;
    b.vx = o.vx; b.vy = o.vy;
    b.trail.length = 0;
  } else {
    b.x += b.vx * dt; b.y += b.vy * dt;
    const fr = Math.exp(-CFG.BALL_FRICTION * dt);
    b.vx *= fr; b.vy *= fr;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd > 350) { b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 14) b.trail.shift(); }
    else if (b.trail.length) b.trail.shift();
    stepBallWalls(m);
    if (m.phase !== 'play') { updateCamera(m, dt); return; } // a goal happened
    stepBallPickup(m);
  }

  // Keeper guess expires once the shot is dead.
  if (!b.shot) for (const p of m.players) if (p.role === 'GK') p.diveY = null;

  // Tackle: a pressing outfield player tight on the carrier can poke the
  // ball loose (no tackling the keeper, no tackle straight off kickoff).
  if (b.owner && b.owner.role !== 'GK' && m.phaseT > 0.5) {
    const carrier = b.owner;
    for (const p of m.players) {
      if (p.team === carrier.team || p.role === 'GK') continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) < 22 && m.rng() < dt * 0.6) { // ~0.8s of tight pressure to win it back
        b.owner = null; b.shot = null;
        b.vx = (m.rng() - 0.5) * 280; b.vy = (m.rng() - 0.5) * 280;
        b.lastTouch = p.team;
        break;
      }
    }
  }

  updateCamera(m, dt);
}

function stepBallWalls(m) {
  const b = m.ball;
  // Top / bottom touchlines always bounce.
  if (b.y < CFG.BALL_R) { b.y = CFG.BALL_R; b.vy = Math.abs(b.vy) * CFG.WALL_BOUNCE; }
  if (b.y > CFG.PITCH_H - CFG.BALL_R) { b.y = CFG.PITCH_H - CFG.BALL_R; b.vy = -Math.abs(b.vy) * CFG.WALL_BOUNCE; }
  // Left line (x=0): goal mouth lets the ball into the net, else bounce.
  if (b.x < CFG.BALL_R) {
    if (b.y > GOAL_TOP && b.y < GOAL_BOT) {
      if (b.x <= -CFG.GOAL_DEPTH + CFG.BALL_R) { goalScored(m, 'N'); return; }
    } else { b.x = CFG.BALL_R; b.vx = Math.abs(b.vx) * CFG.WALL_BOUNCE; if (b.shot) b.shot = null; }
  }
  if (b.x > CFG.PITCH_W - CFG.BALL_R) {
    if (b.y > GOAL_TOP && b.y < GOAL_BOT) {
      if (b.x >= CFG.PITCH_W + CFG.GOAL_DEPTH - CFG.BALL_R) { goalScored(m, 'C'); return; }
    } else { b.x = CFG.PITCH_W - CFG.BALL_R; b.vx = -Math.abs(b.vx) * CFG.WALL_BOUNCE; if (b.shot) b.shot = null; }
  }
  // Inside the net the mesh kills the ball.
  if (b.x < 0 || b.x > CFG.PITCH_W) { b.vx *= 0.86; b.vy *= 0.86; }
}

function stepBallPickup(m) {
  const b = m.ball;
  const spd = Math.hypot(b.vx, b.vy);
  for (const p of m.players) {
    const d = dist(p.x, p.y, b.x, b.y);
    if (p.role === 'GK') {
      // Keeper catch: a live on-target shot inside his reach is a SAVE.
      if (b.shot && b.shot.onTarget && b.shot.team !== p.team && d < 34) { // keeper's gloves: a live on-target shot inside reach is a SAVE
        m.stats.saves[p.team]++;
        b.owner = p; b.vx = 0; b.vy = 0; b.shot = null; b.trail.length = 0;
        p.diveY = null;
        return;
      }
      if (!b.shot && spd < 240 && d < CFG.TRAP_R) { b.owner = p; b.vx = 0; b.vy = 0; return; }
    } else if (d < CFG.TRAP_R) {
      if (b.shot && spd > 300) {
        // A defender throwing himself at a rocket: block it, ball deflects.
        if (m.rng() < 0.55) {
          b.vx = -b.vx * 0.35 + (m.rng() - 0.5) * 160;
          b.vy = (m.rng() - 0.5) * 320;
          b.shot = null;
          return;
        }
        continue; // runs through him
      }
      if (spd < 300) { b.owner = p; b.vx = 0; b.vy = 0; b.shot = null; b.trail.length = 0; b.lastTouch = p.team; return; }
    }
  }
  // Dead ball that stopped: nobody owns it, shot flag dies.
  if (spd < 12) { b.vx = 0; b.vy = 0; b.shot = null; }
}

function goalScored(m, team) {
  const b = m.ball;
  const scorer = b.lastTouch === team
    ? (m.players.find((p) => p.team === team && p.role === 'FW') ?? m.players.find((p) => p.team === team))
    : m.players.find((p) => p.team === team && p.role === 'FW');
  m.score[team]++;
  m.goalInfo = { team, scorer: scorer ? `${scorer.name} #${scorer.num}` : '' };
  m.phase = 'goal'; m.phaseT = 0;
  m.flash = 0.45; m.wave = 3.0;
  m.netBulge = { side: team === 'C' ? 'R' : 'L', t: 0.9 };
  b.vx = 0; b.vy = 0; b.shot = null; b.trail.length = 0;
  spawnConfetti(m);
  m.events.push('cheer'); m.events.push('whistle');
  // The conceding keeper resets his guess.
  for (const p of m.players) if (p.role === 'GK') p.diveY = null;
}

function spawnConfetti(m) {
  const cx = m.ball.x, cy = m.ball.y;
  const colors = ['#ffd166', '#e63946', '#f4fbf4', '#f4a259', '#2ea44f'];
  const piece = (rng, i) => ({
    x: cx, y: cy,
    vx: (rng() - 0.5) * 420, vy: -rng() * 380 - 40,
    c: colors[i % 5],
    s: 3 + rng() * 4, life: 1.6 + rng() * 0.9, rot: rng() * 6.28,
  });
  // The first 90 pieces draw from the match RNG exactly as before, so the
  // match stream — and its full-time stats — is unchanged. The extra 90
  // pieces (the 2x density) draw from their own per-goal stream.
  for (let i = 0; i < 90; i++) m.confetti.push(piece(m.rng, i));
  const crng = mulberry32(m.seed * 7919 + (m.score.C + m.score.N) * 131 + 17);
  for (let i = 90; i < 180; i++) m.confetti.push(piece(crng, i));
}

function updateConfetti(m, dt) {
  for (const c of m.confetti) { c.life -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 520 * dt; c.rot += dt * 5; }
  m.confetti = m.confetti.filter((c) => c.life > 0 && c.y < CFG.PITCH_H + 40);
}

function switchControlled(m) {
  const now = m.players[m.controlled];
  if (m.ball.owner && m.ball.owner.team === 'C') { m.controlled = m.players.indexOf(m.ball.owner); return; }
  let best = -1, bestD = 1e9;
  m.players.forEach((p, i) => {
    if (p.team !== 'C' || i === m.controlled) return;
    const d = dist(p.x, p.y, m.ball.x, m.ball.y);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best >= 0) m.controlled = best;
}

export function endMatch(m) {
  m.phase = 'fulltime'; m.phaseT = 0;
  m.result = m.score.C > m.score.N ? 'CRIMSON WIN' : m.score.N > m.score.C ? 'NAVY WIN' : 'DRAW';
  m.events.push('whistle');
  m.cam.zoom = CFG.CAM_ZOOM_WIDE;
}

// ---- camera ---------------------------------------------------------------

function updateCamera(m, dt) {
  const wide = m.phase === 'title' || m.phase === 'kickoff' || m.phase === 'fulltime';
  const tz = wide ? CFG.CAM_ZOOM_WIDE : CFG.CAM_ZOOM_PLAY;
  let cx, cy;
  if (wide) {
    cx = 544 + CFG.PITCH_X;
    cy = 272 + CFG.PITCH_Y;
  } else {
    // Mid-third bias: when the ball is in the middle third of the pitch,
    // pull the camera target toward midfield so both goals stay near the
    // frame edges instead of a half-pitch of empty green. The weight fades
    // to 0 at the third boundaries, so the target never jumps.
    const bx = m.ball.x;
    const w = clamp(1 - Math.abs(bx - 544) / (CFG.PITCH_W / 3), 0, 1);
    cx = bx + (544 - bx) * 0.65 * w + CFG.PITCH_X;
    cy = m.ball.y + CFG.PITCH_Y;
  }
  const k = 1 - Math.exp(-CFG.CAM_LAG * dt);
  m.cam.zoom += (tz - m.cam.zoom) * k;
  m.cam.x += (cx - m.cam.x) * k;
  m.cam.y += (cy - m.cam.y) * k;
  // Clamp the view so it never leaves the pitch + stands area.
  const hw = CFG.W / 2 / m.cam.zoom, hh = CFG.H / 2 / m.cam.zoom;
  const minX = 26, maxX = 1254, minY = 38, maxY = 682;
  m.cam.x = maxX - minX > 2 * hw ? clamp(m.cam.x, minX + hw, maxX - hw) : (minX + maxX) / 2;
  m.cam.y = maxY - minY > 2 * hh ? clamp(m.cam.y, minY + hh, maxY - hh) : (minY + maxY) / 2;
}

// ---- readouts ---------------------------------------------------------------

export function clockText(m) {
  if (m.goldenGoal) {
    const s = Math.floor(m.clock);
    return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  const s = Math.max(0, Math.ceil(m.clock));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function possessionPct(m) {
  const c = m.stats.poss.C, n = m.stats.poss.N, t = c + n;
  if (t < 1) return { C: 50, N: 50 };
  return { C: Math.round((c / t) * 100), N: 100 - Math.round((c / t) * 100) };
}
