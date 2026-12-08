// Golden Hour Strikers v2 — tuning constants (PRO baseline).
// Canvas 1280x720, HUD bar 64px, pitch 1088x544 at origin (96,108).
export const CFG = {
  W: 1280, H: 720, HUD: 64,
  PITCH_X: 96, PITCH_Y: 108, PITCH_W: 1088, PITCH_H: 544,
  GOAL_W: 150, GOAL_DEPTH: 26,
  MATCH_LEN: 120,           // seconds of regulation
  GOLDEN_GOAL_MAX: 60,     // extra-time cap
  GOAL_BANNER: 2.6,         // seconds the GOAL! banner stays up
  STEP: 1 / 60,
  PLAYER_R: 17, BALL_R: 9,
  SPEED_CONTROLLED: 232, SPEED_AI: 205, SPEED_GK: 250,
  DRIBBLE: 0.92,            // ball-carrier speed multiplier
  SPRINT: 1.25,             // sprint multiplier while Shift held
  STAMINA_DRAIN: 1 / 3,    // ~3s of sprint
  STAMINA_REGEN: 1 / 2,    // ~2s to refill
  BALL_FRICTION: 1.15,      // exponential, per second
  WALL_BOUNCE: 0.55,
  SHOT_MIN: 470, SHOT_MAX: 940, SHOT_CHARGE: 0.8, // seconds to full power
  PASS_SPEED: 430,
  KICK_R: 34,               // how close the ball must be to kick / trap
  TRAP_R: 24,               // radius in which a moving ball is trapped
  AI_SHOT_COOLDOWN: 1.2,   // seconds between shots, per team
  AI_SHOOT_DIST: 300, AI_SHOOT_HALF: 130, // must be in front of goal
  CAM_ZOOM_PLAY: 1.35, CAM_ZOOM_WIDE: 1.0,
  CAM_LAG: 4.5,             // camera smoothing rate
};

// Squads: pitch-local home positions. Crimson attacks right, Navy left.
export const SQUADS = {
  CRIMSON: [
    { num: 1, name: 'Adi',   role: 'GK', x: 42,   y: 272 },
    { num: 4, name: 'Bima',  role: 'DF', x: 285,  y: 148 },
    { num: 5, name: 'Cakra', role: 'DF', x: 285,  y: 396 },
    { num: 8, name: 'Dewa',  role: 'MF', x: 520,  y: 272 },
    { num: 9, name: 'Eko',   role: 'FW', x: 745,  y: 272 },
  ],
  NAVY: [
    { num: 1, name: 'Fajar',  role: 'GK', x: 1046, y: 272 },
    { num: 3, name: 'Guntur', role: 'DF', x: 803,  y: 148 },
    { num: 4, name: 'Hadi',   role: 'DF', x: 803,  y: 396 },
    { num: 7, name: 'Irfan',  role: 'MF', x: 568,  y: 272 },
    { num: 10, name: 'Jaya',  role: 'FW', x: 343,  y: 272 },
  ],
};

export const DIFFS = {
  AMATEUR: { label: 'AMATEUR', aiSpeed: 0.85, keeper: 0.8, aiShoot: 0.6, press: 0.8 },
  PRO:     { label: 'PRO',     aiSpeed: 1.0,  keeper: 1.0, aiShoot: 1.0, press: 1.0 },
  LEGEND:  { label: 'LEGEND',  aiSpeed: 1.08, keeper: 1.25, aiShoot: 1.35, press: 1.2 },
};

export const COLORS = {
  pitchA: '#1f7a3d', pitchB: '#2ea44f', chalk: '#f4fbf4',
  gold: '#ffd166', goldDeep: '#f4a259',
  crimson: '#e63946', crimsonDark: '#9d1c26',
  navy: '#1d3557', navyDark: '#12233d',
  skinA: '#e8b98a', skinB: '#c98d5f',
  ball: '#f8f8f2', hud: '#101820',
  sun: '#ffb347',
};
