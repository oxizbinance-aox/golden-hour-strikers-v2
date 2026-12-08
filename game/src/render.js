// Golden Hour Strikers v2 — canvas renderer. World space is the 1280x720
// scene (pitch at 96,108); the camera transform zooms/follows the ball.
// HUD and overlays draw in screen space after the transform is reset.
import { CFG, COLORS } from './config.js';
import { clockText, possessionPct } from './world.js';

const AD_BOARDS = ['CHECK FIRST', 'GOLDEN HOUR FC', 'PLAY BRAVE', 'MESSY ON BASE', 'CHECK FIRST', 'GOLDEN HOUR FC'];
const SECTIONS = ['#e63946', '#ffd166', '#1d3557', '#f4fbf4', '#f4a259', '#e63946'];

// Button rects in screen space (shared with input handling).
export function uiLayout(m) {
  const cx = CFG.W / 2;
  return {
    mute: { x: CFG.W - 52, y: 12, w: 40, h: 40 },
    diffs: ['AMATEUR', 'PRO', 'LEGEND'].map((k, i) => ({ key: k, x: cx - 210 + i * 145, y: 218, w: 130, h: 40 })),
    kickoff: { x: cx - 110, y: 272, w: 220, h: 54 },
    restart: { x: cx - 110, y: 566, w: 220, h: 54 },
  };
}

export function render(ctx, m, muted) {
  ctx.clearRect(0, 0, CFG.W, CFG.H);
  // --- camera ---
  ctx.save();
  const z = m.cam.zoom;
  ctx.translate(CFG.W / 2, CFG.H / 2);
  ctx.scale(z, z);
  ctx.translate(-m.cam.x, -m.cam.y);
  drawScene(ctx, m);
  ctx.restore();
  // --- screen space ---
  drawHUD(ctx, m, muted);
  if (m.flash > 0) { ctx.fillStyle = `rgba(255,244,200,${(m.flash / 0.45) * 0.45})`; ctx.fillRect(0, 0, CFG.W, CFG.H); }
  if (m.phase === 'title') drawTitle(ctx, m);
  if (m.phase === 'kickoff') drawCenterText(ctx, m.goldenGoal ? 'GOLDEN GOAL' : 'KICK OFF', '#ffd166');
  if (m.phase === 'goal' && m.goalInfo) drawGoalBanner(ctx, m);
  if (m.phase === 'fulltime') drawFullTime(ctx, m);
  if (m.paused) drawCenterText(ctx, 'PAUSED — press P to resume', '#f4fbf4');
}

function drawScene(ctx, m) {
  drawSky(ctx, m);
  drawStands(ctx, m);
  drawPitch(ctx, m);
  drawGoals(ctx, m);
  // Players, ball and confetti live in pitch-local coordinates (0..1088,
  // 0..544); the pitch itself sits at (96,108) in world space, so shift
  // them onto the pitch before drawing.
  ctx.save();
  ctx.translate(CFG.PITCH_X, CFG.PITCH_Y);
  drawPlayers(ctx, m);
  drawBall(ctx, m);
  drawConfetti(ctx, m);
  ctx.restore();
}

function drawSky(ctx, m) {
  // Dusk gradient + warm sun glow from the top-left.
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#2b1a4e'); g.addColorStop(0.35, '#7a3b5e');
  g.addColorStop(0.6, '#e2725b'); g.addColorStop(1, '#ffb347');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, 1700, 1100);
  const sun = ctx.createRadialGradient(150, 40, 10, 150, 40, 420);
  sun.addColorStop(0, 'rgba(255,214,130,0.85)');
  sun.addColorStop(0.4, 'rgba(255,170,90,0.35)');
  sun.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = sun; ctx.fillRect(-200, -200, 1700, 1100);
  // Floodlight cones over the pitch corners.
  ctx.fillStyle = 'rgba(255,240,190,0.10)';
  for (const [x, y, dx] of [[96, 108, 1], [1184, 108, -1], [96, 652, 1], [1184, 652, -1]]) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * 260, y + 150); ctx.lineTo(x + dx * 260, y - 40); ctx.closePath(); ctx.fill();
  }
}

function crowdDot(ctx, x, y, c, bounce) {
  ctx.fillStyle = c;
  ctx.beginPath(); ctx.arc(x, y - bounce, 3.1, 0, 6.2832); ctx.fill();
}

function drawStands(ctx, m) {
  const wave = m.wave > 0 ? (3 - m.wave) * 5 : 0;
  // Tiered rows on all four sides, section colours, not speckle.
  const row = (x0, y0, x1, y1, horizontal) => {
    for (let r = 0; r < 4; r++) {
      for (let i = 0; i < 60; i++) {
        const t = i / 59;
        const x = horizontal ? x0 + (x1 - x0) * t : x0 + r * 16;
        const y = horizontal ? y0 + r * 15 : y0 + (y1 - y0) * t;
        const sec = SECTIONS[Math.floor(t * SECTIONS.length) % SECTIONS.length];
        const bounce = wave ? Math.max(0, Math.sin(wave - (horizontal ? x : y) * 0.03)) * 9 : 0;
        crowdDot(ctx, x, y, sec, bounce);
      }
    }
  };
  // Top + bottom stands (horizontal rows).
  row(40, 52, 1240, 52, true);
  row(40, 668, 1240, 668, true);
  // Left + right stands (vertical rows).
  row(40, 120, 40, 640, false);
  row(1232, 120, 1232, 640, false);
  // Advertising boards just outside the touchlines.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  AD_BOARDS.forEach((s, i) => {
    const x = 200 + i * 180;
    board(ctx, x, 84, s, i % 2 ? '#12233d' : '#101820');
    board(ctx, x, 676, s, i % 2 ? '#101820' : '#12233d');
  });
}

function board(ctx, x, y, s, bg) {
  ctx.fillStyle = bg; ctx.fillRect(x - 82, y - 11, 164, 22);
  ctx.fillStyle = '#ffd166'; ctx.fillText(s, x, y + 1);
}

function drawPitch(ctx, m) {
  const { PITCH_X: ox, PITCH_Y: oy, PITCH_W: w, PITCH_H: h } = CFG;
  // Mowing stripes.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? COLORS.pitchA : COLORS.pitchB;
    ctx.fillRect(ox + (w / 8) * i, oy, w / 8, h);
  }
  // Subtle vignette.
  const v = ctx.createRadialGradient(640, 380, 200, 640, 380, 760);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = v; ctx.fillRect(ox, oy, w, h);
  // Chalk.
  ctx.strokeStyle = COLORS.chalk; ctx.lineWidth = 3; ctx.fillStyle = COLORS.chalk;
  ctx.strokeRect(ox, oy, w, h);
  ctx.beginPath(); ctx.moveTo(ox + w / 2, oy); ctx.lineTo(ox + w / 2, oy + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(ox + w / 2, oy + h / 2, 72, 0, 6.2832); ctx.stroke();
  ctx.beginPath(); ctx.arc(ox + w / 2, oy + h / 2, 4, 0, 6.2832); ctx.fill();
  // Penalty boxes (110 deep, 300 wide) + six-yard (60 deep, 180 wide) + spots.
  for (const s of [1, -1]) {
    const bx = s === 1 ? ox : ox + w;
    ctx.strokeRect(s === 1 ? ox : ox + w - 110, oy + h / 2 - 150, 110, 300);
    ctx.strokeRect(s === 1 ? ox : ox + w - 60, oy + h / 2 - 90, 60, 180);
    ctx.beginPath(); ctx.arc(ox + (s === 1 ? 78 : w - 78), oy + h / 2, 4, 0, 6.2832); ctx.fill();
  }
  // Corner arcs + flags.
  for (const [cx, cy] of [[ox, oy], [ox + w, oy], [ox, oy + h], [ox + w, oy + h]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 22); ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath(); ctx.moveTo(cx, cy - 22); ctx.lineTo(cx + 12, cy - 18); ctx.lineTo(cx, cy - 13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = COLORS.chalk; ctx.lineWidth = 3;
  }
}

function drawGoals(ctx, m) {
  const { PITCH_X: ox, PITCH_Y: oy, PITCH_H: h } = CFG;
  const cy = oy + h / 2, half = CFG.GOAL_W / 2, d = CFG.GOAL_DEPTH;
  for (const side of ['L', 'R']) {
    const gx = side === 'L' ? ox : ox + CFG.PITCH_W;
    const out = side === 'L' ? -1 : 1;
    const bulge = m.netBulge && m.netBulge.side === side ? Math.sin((1 - m.netBulge.t / 0.9) * Math.PI) * 14 : 0;
    // Net box.
    ctx.fillStyle = 'rgba(244,251,244,0.10)';
    ctx.fillRect(Math.min(gx, gx + out * d), cy - half, d, CFG.GOAL_W);
    // Net mesh.
    ctx.strokeStyle = 'rgba(244,251,244,0.55)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const y = cy - half + (CFG.GOAL_W / 6) * i;
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + out * (d + bulge), y); ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      const x = gx + out * ((d / 3) * i + (i === 3 ? bulge : 0));
      ctx.beginPath(); ctx.moveTo(x, cy - half); ctx.lineTo(x, cy + half); ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 3, cy - half - 3, 6, 8);
    ctx.fillRect(gx - 3, cy + half - 5, 6, 8);
  }
}

function drawPlayers(ctx, m) {
  const me = m.players[m.controlled];
  for (const p of m.players) {
    const bobY = Math.sin(p.bob) * 1.6;
    // Long soft shadow, down-right, warm dark.
    ctx.fillStyle = 'rgba(40,16,0,0.30)';
    ctx.beginPath(); ctx.ellipse(p.x + 11, p.y + 13, 16, 6, 0, 0, 6.2832); ctx.fill();
    const kit = p.team === 'C' ? COLORS.crimson : COLORS.navy;
    const dark = p.team === 'C' ? COLORS.crimsonDark : COLORS.navyDark;
    const skin = p.num % 2 ? COLORS.skinA : COLORS.skinB;
    if (p === me && m.phase === 'play') {
      ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y + bobY, CFG.PLAYER_R + 5, 0, 6.2832); ctx.stroke();
    }
    // Body.
    ctx.fillStyle = kit;
    ctx.beginPath(); ctx.arc(p.x, p.y + bobY, CFG.PLAYER_R, 0, 6.2832); ctx.fill();
    // Shorts (darker lower half).
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(p.x, p.y + bobY, CFG.PLAYER_R, 0.15 * Math.PI, 0.85 * Math.PI); ctx.closePath(); ctx.fill();
    // Head, toward the facing direction.
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(p.x + Math.cos(p.dir) * 5, p.y + bobY - 4 + Math.sin(p.dir) * 3, 7, 0, 6.2832); ctx.fill();
    // Direction tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(p.x, p.y + bobY); ctx.lineTo(p.x + Math.cos(p.dir) * 24, p.y + bobY + Math.sin(p.dir) * 24); ctx.stroke();
    // Shirt number, bold and legible.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + bobY + 1);
    // Stamina bar under the controlled player.
    if (p === me && m.phase === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(p.x - 18, p.y + 26, 36, 5);
      ctx.fillStyle = p.stamina > 0.3 ? COLORS.gold : '#e63946';
      ctx.fillRect(p.x - 18, p.y + 26, 36 * p.stamina, 5);
    }
  }
}

function drawBall(ctx, m) {
  const b = m.ball;
  // Motion trail on shots.
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    ctx.fillStyle = `rgba(248,248,242,${0.12 + (i / b.trail.length) * 0.25})`;
    ctx.beginPath(); ctx.arc(t.x, t.y, CFG.BALL_R * (0.5 + (i / b.trail.length) * 0.5), 0, 6.2832); ctx.fill();
  }
  ctx.fillStyle = 'rgba(40,16,0,0.32)';
  ctx.beginPath(); ctx.ellipse(b.x + 7, b.y + 9, 9, 4, 0, 0, 6.2832); ctx.fill();
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath(); ctx.arc(b.x, b.y, CFG.BALL_R, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(b.x - 2, b.y - 2, 2.6, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 4, b.y + 3, 2.2, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 1, b.y - 5, 1.8, 0, 6.2832); ctx.fill();
  // Charge ring while the controlled player winds up a shot.
  if (m.charging && m.charge > 0) {
    ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(b.x, b.y, CFG.BALL_R + 6, -Math.PI / 2, -Math.PI / 2 + m.charge * 6.2832); ctx.stroke();
  }
}

function drawConfetti(ctx, m) {
  for (const c of m.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life);
    ctx.fillStyle = c.c; ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---- screen space -----------------------------------------------------------

function drawHUD(ctx, m, muted) {
  ctx.fillStyle = COLORS.hud;
  ctx.fillRect(0, 0, CFG.W, CFG.HUD);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('GOLDEN HOUR STRIKERS', 18, 33);
  // Scoreboard centre.
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const label = m.goldenGoal ? 'GOLDEN GOAL' : clockText(m);
  ctx.fillText(`CRIMSON ${m.score.C} — ${m.score.N} NAVY`, 640, 26);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = m.goldenGoal ? '#ffd166' : '#cfe3cf';
  ctx.fillText(`${label}   ·   ${m.diff.label}`, 640, 52);
  // Mute button.
  const mu = uiLayout(m).mute;
  ctx.fillStyle = '#243447'; ctx.fillRect(mu.x, mu.y, mu.w, mu.h);
  ctx.fillStyle = '#f4fbf4'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(muted ? 'MUTE' : 'SOUND', mu.x + 20, mu.y + 21);
  ctx.fillStyle = '#8fa3b8'; ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · SPACE shoot · SHIFT sprint · X pass/switch · P pause', CFG.W - 66, 33);
}

function drawCenterText(ctx, text, color) {
  ctx.fillStyle = 'rgba(16,24,32,0.55)';
  ctx.fillRect(0, 300, CFG.W, 64);
  ctx.fillStyle = color;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, CFG.W / 2, 332);
}

function drawTitle(ctx, m) {
  // Compact title block: top third only, the pitch stays visible below.
  ctx.fillStyle = 'rgba(16,24,32,0.82)';
  ctx.fillRect(0, 64, CFG.W, 150);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('GOLDEN HOUR STRIKERS', CFG.W / 2, 112);
  ctx.fillStyle = '#f4fbf4';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('5-a-side under the sunset lights — Crimson vs Navy · 2:00 · golden goal if tied', CFG.W / 2, 152);
  ctx.fillStyle = '#cfe3cf';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD / arrows to move · hold SPACE to charge a shot · SHIFT sprint · X pass / switch · M mute · P pause', CFG.W / 2, 182);
  // Difficulty buttons + kickoff, over the pitch (screen space).
  const L = uiLayout(m);
  for (const d of L.diffs) {
    const sel = m.diffKey === d.key;
    ctx.fillStyle = sel ? '#ffd166' : '#243447';
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.fillStyle = sel ? '#101820' : '#f4fbf4';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(d.key, d.x + d.w / 2, d.y + 21);
  }
  ctx.fillStyle = '#e63946';
  ctx.fillRect(L.kickoff.x, L.kickoff.y, L.kickoff.w, L.kickoff.h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('▶  KICK OFF', L.kickoff.x + L.kickoff.w / 2, L.kickoff.y + 28);
}

function drawGoalBanner(ctx, m) {
  const g = m.goalInfo;
  // Dim band stays centred on the text so the goal mouths at the frame
  // edges — where the ball sits in the net — stay undimmed and readable.
  ctx.fillStyle = 'rgba(16,24,32,0.45)';
  ctx.fillRect(290, 250, CFG.W - 580, 150);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('GOAL!', CFG.W / 2, 305);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${g.team === 'C' ? 'CRIMSON' : 'NAVY'} — ${g.scorer}`, CFG.W / 2, 352);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3cf';
  ctx.fillText(`CRIMSON ${m.score.C} — ${m.score.N} NAVY`, CFG.W / 2, 380);
}

function drawFullTime(ctx, m) {
  ctx.fillStyle = 'rgba(16,24,32,0.72)';
  ctx.fillRect(0, 64, CFG.W, CFG.H - 64);
  const cx = CFG.W / 2;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('FULL TIME', cx, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`CRIMSON ${m.score.C} — ${m.score.N} NAVY`, cx, 178);
  ctx.fillStyle = m.result === 'DRAW' ? '#f4fbf4' : '#ffd166';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(m.result === 'DRAW' ? 'It ends level — honours shared.' : `${m.result} — the golden hour belongs to them.`, cx, 214);
  // Stats: Shots (on-target/saved/blocked only), Saves, Possession.
  const poss = possessionPct(m);
  const rows = [
    ['Shots', m.stats.shots.C, m.stats.shots.N],
    ['Saves', m.stats.saves.C, m.stats.saves.N],
    ['Possession', `${poss.C}%`, `${poss.N}%`],
  ];
  ctx.font = '20px system-ui, sans-serif';
  rows.forEach((r, i) => {
    const y = 268 + i * 44;
    ctx.fillStyle = '#f4fbf4';
    ctx.fillText(String(r[1]), cx - 190, y);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(r[0], cx, y);
    ctx.fillStyle = '#f4fbf4';
    ctx.fillText(String(r[2]), cx + 190, y);
  });
  ctx.fillStyle = '#8fa3b8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('CRIMSON', cx - 190, 248);
  ctx.fillText('NAVY', cx + 190, 248);
  ctx.fillText('Shots count only on-target efforts — saved, blocked or scored.', cx, 420);
  const R = uiLayout(m).restart;
  ctx.fillStyle = '#e63946';
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('↻  PLAY AGAIN', R.x + R.w / 2, R.y + 28);
}
