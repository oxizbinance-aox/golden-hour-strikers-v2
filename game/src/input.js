// Keyboard + mouse input. Produces one input object per frame:
// { mx, my, sprint, shootHeld, shootReleased, passPressed, switchPressed }.
import { uiLayout } from './render.js';

const KEYS = new Set();
let shootReleased = false;
let passPressed = false;
let switchPressed = false;

export function bindInput(canvas, hooks) {
  addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    KEYS.add(e.code);
    if (e.code === 'KeyX') switchPressed = true;
    if (e.code === 'KeyP') hooks.onPause();
    if (e.code === 'KeyM') hooks.onMute();
    if (e.code === 'Enter' || e.code === 'Space') hooks.onConfirm();
  });
  addEventListener('keyup', (e) => {
    KEYS.delete(e.code);
    if (e.code === 'Space') shootReleased = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    const y = (e.clientY - r.top) * (canvas.height / r.height);
    hooks.onClick(x, y);
  });
  // Keep focus so keys work after a click.
  canvas.addEventListener('mousedown', () => canvas.focus());
}

export function readInput() {
  let mx = 0, my = 0;
  if (KEYS.has('KeyA') || KEYS.has('ArrowLeft')) mx -= 1;
  if (KEYS.has('KeyD') || KEYS.has('ArrowRight')) mx += 1;
  if (KEYS.has('KeyW') || KEYS.has('ArrowUp')) my -= 1;
  if (KEYS.has('KeyS') || KEYS.has('ArrowDown')) my += 1;
  const inp = {
    mx, my,
    sprint: KEYS.has('ShiftLeft') || KEYS.has('ShiftRight'),
    shootHeld: KEYS.has('Space'),
    shootReleased, passPressed, switchPressed,
  };
  shootReleased = false; passPressed = false; switchPressed = false;
  return inp;
}

// X is pass while carrying the ball, switch-player while defending:
// the world decides by possession; here X only sets the flag.
export function pressPass() { passPressed = true; }
export function pressSwitch() { switchPressed = true; }

export function clickRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
export { uiLayout };
