// Keyboard + mouse controls. Keys give direct pitch/roll/throttle; moving
// the mouse away from the centre of the window banks and climbs toward it,
// which is the gentler way to thread a ring.

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouseX = 0;      // -1..1 from centre
    this.mouseY = 0;
    this.mouseActive = false;
    this.onAction = onAction;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'enter' || k === ' ') onAction('confirm');
        if (k === 'r') onAction('restart');
        if (k === 'p' || k === 'escape') onAction('pause');
        if (k === 'm') onAction('mute');
        if (k === 'c') onAction('camera');
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointermove', (e) => {
      this.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseY = (e.clientY / window.innerHeight) * 2 - 1;
      this.mouseActive = true;
    });
    canvas.addEventListener('pointerdown', () => onAction('confirm'));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      onAction(e.deltaY < 0 ? 'throttle-up' : 'throttle-down');
    }, { passive: false });
  }

  /** -1 (nose down) .. 1 (nose up) */
  pitch() {
    let v = 0;
    if (this.keys.has('arrowup') || this.keys.has('w')) v += 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) v -= 1;
    if (v === 0 && this.mouseActive && Math.abs(this.mouseY) > 0.06) v = clamp(-this.mouseY * 1.4, -1, 1);
    return v;
  }

  /** -1 (bank left) .. 1 (bank right) */
  roll() {
    let v = 0;
    if (this.keys.has('arrowright') || this.keys.has('d')) v += 1;
    if (this.keys.has('arrowleft') || this.keys.has('a')) v -= 1;
    if (v === 0 && this.mouseActive && Math.abs(this.mouseX) > 0.06) v = clamp(this.mouseX * 1.5, -1, 1);
    return v;
  }

  throttleDelta(dt) {
    let v = 0;
    if (this.keys.has('shift') || this.keys.has('+') || this.keys.has('=')) v += 0.55 * dt;
    if (this.keys.has('control') || this.keys.has('-') || this.keys.has('_')) v -= 0.55 * dt;
    return v;
  }
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
