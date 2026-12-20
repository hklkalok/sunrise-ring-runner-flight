// Software 3D renderer on a 2D canvas: a projected heightfield archipelago
// at sunrise, glowing course rings, and a chase view of the little plane.
// Painter's algorithm throughout — far things first, no depth buffer.

import { PALETTE, COURSE } from './config.js';
import { terrainHeight, hash2, CLOUDS, RINGS, RUNWAY } from './world.js';
import { clamp } from './input.js';

function rgbOf(colour) {
  if (colour.startsWith('#')) {
    const p = parseInt(colour.slice(1), 16);
    return [p >> 16, (p >> 8) & 255, p & 255];
  }
  return colour.match(/\d+/g).map(Number);
}

function mix(a, b, t) {
  const pa = rgbOf(a), pb = rgbOf(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function shade(colour, f) {
  const c = rgbOf(colour).map((v) => clamp(Math.round(v * f), 0, 255));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.focal = this.h * 1.12;
  }

  /** Build the camera basis from the plane's attitude. */
  camera(s) {
    const ch = Math.cos(s.heading), sh = Math.sin(s.heading);
    const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
    const fwd = [sh * cp, sp, ch * cp];
    let right = [ch, 0, -sh];
    let up = [
      fwd[1] * right[2] - fwd[2] * right[1],
      fwd[2] * right[0] - fwd[0] * right[2],
      fwd[0] * right[1] - fwd[1] * right[0],
    ];
    const cr = Math.cos(s.roll), sr = Math.sin(s.roll);
    const r2 = right.map((v, i) => v * cr + up[i] * sr);
    const u2 = up.map((v, i) => v * cr - right[i] * sr);
    right = r2; up = u2;
    const back = s.cameraMode === 1 ? 2.5 : 27;
    const lift = s.cameraMode === 1 ? 3.2 : 6.2;
    const shakeX = s.shake > 0 ? (Math.random() - 0.5) * s.shake * 14 : 0;
    const shakeY = s.shake > 0 ? (Math.random() - 0.5) * s.shake * 14 : 0;
    this.cam = {
      x: s.x - fwd[0] * back + up[0] * lift,
      y: s.y - fwd[1] * back + up[1] * lift,
      z: s.z - fwd[2] * back + up[2] * lift,
      fwd, right, up, shakeX, shakeY,
    };
    return this.cam;
  }

  project(x, y, z) {
    const c = this.cam;
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const cz = dx * c.fwd[0] + dy * c.fwd[1] + dz * c.fwd[2];
    if (cz < 3) return null;
    const cx = dx * c.right[0] + dy * c.right[1] + dz * c.right[2];
    const cy = dx * c.up[0] + dy * c.up[1] + dz * c.up[2];
    return {
      x: this.w / 2 + (cx / cz) * this.focal + c.shakeX,
      y: this.h * 0.455 - (cy / cz) * this.focal + c.shakeY,
      z: cz,
      scale: this.focal / cz,
    };
  }

  poly(points, fill) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  draw(s) {
    const ctx = this.ctx;
    this.camera(s);
    this.sky(s);
    this.water(s);
    this.terrain(s);
    this.runway(s);
    this.trees(s);
    this.rings(s);
    this.clouds(s);
    this.birds(s);
    this.trail(s);
    if (s.cameraMode === 0) this.plane(s);
    else this.cockpit(s);
    this.particles(s);
    if (s.flash > 0) {
      ctx.fillStyle = `rgba(255,214,90,${s.flash * 0.35})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  sky(s) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, this.h);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.42, PALETTE.skyMid);
    grad.addColorStop(0.66, PALETTE.skyLow);
    grad.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);

    // The sun sits low in the east; it swings across the sky as you turn.
    const sun = this.project(s.x + 2100, 430, s.z + 2900);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, this.h * 0.55);
      glow.addColorStop(0, 'rgba(255,243,196,0.95)');
      glow.addColorStop(0.12, 'rgba(255,205,120,0.55)');
      glow.addColorStop(1, 'rgba(255,180,100,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, this.h * 0.045, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.sun;
      ctx.fill();
    }
    this.sunScreen = sun;
  }

  water(s) {
    const ctx = this.ctx;
    const R = 5200;
    const corners = [
      this.project(s.x - R, 0, s.z - R), this.project(s.x + R, 0, s.z - R),
      this.project(s.x + R, 0, s.z + R), this.project(s.x - R, 0, s.z + R),
    ];
    // Horizon band: fill everything below the projected horizon line.
    const horizon = this.project(s.x + this.cam.fwd[0] * 4000, 0, s.z + this.cam.fwd[2] * 4000);
    const hy = horizon ? horizon.y : this.h * 0.62;
    const grad = ctx.createLinearGradient(0, hy, 0, this.h);
    grad.addColorStop(0, mix(PALETTE.waterShallow, PALETTE.horizon, 0.55));
    grad.addColorStop(0.25, PALETTE.waterShallow);
    grad.addColorStop(1, PALETTE.waterDeep);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-50, hy);
    ctx.lineTo(this.w + 50, hy);
    ctx.lineTo(this.w + 50, this.h + 50);
    ctx.lineTo(-50, this.h + 50);
    ctx.closePath();
    ctx.fill();
    void corners;

    // Sun glitter: deterministic sparkles on the swell.
    ctx.fillStyle = 'rgba(255,226,160,0.75)';
    const cell = 90;
    const gx = Math.floor(s.x / cell), gz = Math.floor(s.z / cell);
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
      const a = gx + i, b = gz + j;
      const px = a * cell + hash2(a, b) * cell;
      const pz = b * cell + hash2(b, a) * cell;
      if (terrainHeight(px, pz) > 1) continue;
      const p = this.project(px, 0.4, pz);
      if (!p || p.x < 0 || p.x > this.w || p.y < hy || p.y > this.h) continue;
      const tw = 0.5 + 0.5 * Math.sin(s.time * 2.4 + hash2(a, b * 3) * 20);
      const wdt = clamp(p.scale * 7, 1, 26) * tw;
      ctx.globalAlpha = clamp(1.4 - p.z / 900, 0.08, 0.8);
      ctx.fillRect(p.x - wdt / 2, p.y, wdt, Math.max(1, p.scale * 0.35));
    }
    ctx.globalAlpha = 1;
  }

  terrainColour(h, slope, dist) {
    let base;
    if (h < 1.5) base = PALETTE.sand;
    else if (h < 16) base = mix(PALETTE.sand, PALETTE.grass, (h - 1.5) / 14.5);
    else if (h < 46) base = mix(PALETTE.grass, PALETTE.forest, (h - 16) / 30);
    else if (h < 82) base = mix(PALETTE.forest, PALETTE.rock, (h - 46) / 36);
    else base = mix(PALETTE.rock, PALETTE.peak, clamp((h - 82) / 40, 0, 1));
    const lit = clamp(1.06 - slope * 0.9, 0.62, 1.14);
    const fog = clamp((dist - 650) / 1500, 0, 0.72);
    return mix(shade(base, lit), PALETTE.horizon, fog);
  }

  terrain(s) {
    const step = 46, range = 1150;
    const ox = Math.round(s.x / step) * step, oz = Math.round(s.z / step) * step;
    const quads = [];
    for (let gx = -range; gx < range; gx += step) {
      for (let gz = -range; gz < range; gz += step) {
        const x0 = ox + gx, z0 = oz + gz;
        const h00 = terrainHeight(x0, z0), h10 = terrainHeight(x0 + step, z0);
        const h11 = terrainHeight(x0 + step, z0 + step), h01 = terrainHeight(x0, z0 + step);
        const hMax = Math.max(h00, h10, h11, h01);
        if (hMax < 0.4) continue;
        const cx = x0 + step / 2, cz = z0 + step / 2;
        const dist = Math.hypot(cx - s.x, cz - s.z);
        if (dist > range) continue;
        const pts = [
          this.project(x0, Math.max(h00, -1), z0),
          this.project(x0 + step, Math.max(h10, -1), z0),
          this.project(x0 + step, Math.max(h11, -1), z0 + step),
          this.project(x0, Math.max(h01, -1), z0 + step),
        ];
        if (pts.some((p) => !p)) continue;
        const slope = clamp(((h00 + h01) - (h10 + h11)) / (step * 1.4), -0.5, 0.5);
        const grain = 0.93 + hash2(Math.round(x0 / step), Math.round(z0 / step)) * 0.14;
        quads.push({ pts, dist, fill: shade(this.terrainColour(hMax, slope, dist), grain) });
      }
    }
    quads.sort((a, b) => b.dist - a.dist);
    for (const q of quads) this.poly(q.pts, q.fill);
  }

  runway(s) {
    const ctx = this.ctx;
    const { x, z, length, width, elevation } = RUNWAY;
    const y = elevation + 0.6;
    const corners = [
      [x - width / 2, z - length / 2], [x + width / 2, z - length / 2],
      [x + width / 2, z + length / 2], [x - width / 2, z + length / 2],
    ].map(([px, pz]) => this.project(px, y, pz));
    if (corners.some((p) => !p)) return;
    const dist = Math.hypot(x - s.x, z - s.z);
    this.poly(corners, mix('#3c4148', PALETTE.horizon, clamp((dist - 650) / 1500, 0, 0.7)));
    // Centreline dashes and threshold bars.
    ctx.strokeStyle = 'rgba(255,247,232,0.92)';
    for (let i = 0; i < 9; i++) {
      const z0 = z - length / 2 + 24 + i * (length - 48) / 9;
      const a = this.project(x, y + 0.2, z0);
      const b = this.project(x, y + 0.2, z0 + 14);
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(1, a.scale * 1.1);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Edge lights, lit amber for the dawn arrival.
    for (let i = 0; i <= 8; i++) {
      const lz = z - length / 2 + (i / 8) * length;
      for (const side of [-1, 1]) {
        const p = this.project(x + side * (width / 2 + 3), y + 1.4, lz);
        if (!p) continue;
        const r = clamp(p.scale * 1.5, 1, 7);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
        glow.addColorStop(0, 'rgba(255,196,86,0.95)');
        glow.addColorStop(1, 'rgba(255,196,86,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  trees(s) {
    const ctx = this.ctx;
    const cell = 34;
    const gx = Math.floor(s.x / cell), gz = Math.floor(s.z / cell);
    const items = [];
    for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) {
      const a = gx + i, b = gz + j;
      if (hash2(a * 3, b * 5) < 0.45) continue;
      const px = a * cell + hash2(a, b) * cell;
      const pz = b * cell + hash2(b, a) * cell;
      const h = terrainHeight(px, pz);
      if (h < 5 || h > 58) continue;
      const p = this.project(px, h, pz);
      if (!p || p.x < -40 || p.x > this.w + 40 || p.y > this.h + 40) continue;
      items.push({ p, size: 7 + hash2(a * 7, b) * 6, tone: hash2(a, b * 9) });
    }
    items.sort((m, n) => n.p.z - m.p.z);
    for (const t of items) {
      const hgt = t.size * t.p.scale;
      if (hgt < 2) continue;
      const wdt = hgt * 0.42;
      ctx.fillStyle = mix('#1e5c38', '#3d8a52', t.tone);
      ctx.beginPath();
      ctx.moveTo(t.p.x, t.p.y - hgt);
      ctx.lineTo(t.p.x - wdt / 2, t.p.y);
      ctx.lineTo(t.p.x + wdt / 2, t.p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,120,0.35)';
      ctx.beginPath();
      ctx.moveTo(t.p.x, t.p.y - hgt);
      ctx.lineTo(t.p.x + wdt / 2, t.p.y);
      ctx.lineTo(t.p.x, t.p.y);
      ctx.closePath(); ctx.fill();
    }
  }

  rings(s) {
    const ctx = this.ctx;
    const order = RINGS.map((r, i) => ({ r, i, d: Math.hypot(r.x - s.x, r.z - s.z) }))
      .sort((a, b) => b.d - a.d);
    for (const { r, i } of order) {
      const done = i < s.nextRing;
      const next = i === s.nextRing;
      if (done && s.mode !== 'title') continue;
      // Ring plane faces the previous ring (or the start) so it reads as a
      // gate on the course line.
      const prev = i === 0 ? { x: -40, z: -560 } : RINGS[i - 1];
      let nx = r.x - prev.x, nz = r.z - prev.z;
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const side = [nz, -nx];
      const pulse = next ? 1 + Math.sin(s.time * 4) * 0.035 : 1;
      const R = COURSE.ringRadius * pulse;
      const pts = [];
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        const px = r.x + side[0] * Math.cos(a) * R;
        const py = r.y + Math.sin(a) * R;
        const pz = r.z + side[1] * Math.cos(a) * R;
        pts.push(this.project(px, py, pz));
      }
      if (pts.some((p) => !p)) continue;
      const colour = done ? PALETTE.ringDone : next ? PALETTE.ringNext : PALETTE.ringLater;
      const depth = pts[0].z;
      const tube = clamp((this.focal / depth) * 2.6, 1.2, 15);
      ctx.lineJoin = 'round';
      for (const [widthMul, alpha] of [[3.4, 0.16], [1.9, 0.35], [1, 0.98]]) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = colour;
        ctx.globalAlpha = alpha * (next ? 1 : 0.75);
        ctx.lineWidth = tube * widthMul;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Chevrons on the next ring pointing through the gate.
      if (next) {
        const centre = this.project(r.x, r.y, r.z);
        if (centre) {
          ctx.fillStyle = PALETTE.ringNext;
          const bob = Math.sin(s.time * 4) * 4;
          const sz = clamp(centre.scale * 7, 5, 30);
          ctx.beginPath();
          ctx.moveTo(centre.x - sz, centre.y - R * centre.scale - sz * 1.6 + bob);
          ctx.lineTo(centre.x + sz, centre.y - R * centre.scale - sz * 1.6 + bob);
          ctx.lineTo(centre.x, centre.y - R * centre.scale - sz * 0.4 + bob);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  }

  clouds(s) {
    const ctx = this.ctx;
    const items = [];
    for (const c of CLOUDS) {
      const p = this.project(c.x, c.y, c.z);
      if (!p || p.x < -300 || p.x > this.w + 300 || p.y < -160 || p.y > this.h) continue;
      items.push({ p, c });
    }
    items.sort((a, b) => b.p.z - a.p.z);
    for (const { p, c } of items) {
      const wdt = c.s * p.scale * 1.35;
      if (wdt < 8) continue;
      const fog = clamp((p.z - 700) / 1800, 0, 0.75);
      ctx.fillStyle = mix('#ffffff', PALETTE.horizon, 0.25 + fog * 0.6);
      ctx.globalAlpha = 0.46 - fog * 0.24;
      for (const [ox, oy, rr] of [[-0.32, 0.05, 0.34], [0, -0.1, 0.46], [0.34, 0.04, 0.36], [0.1, 0.12, 0.4]]) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * wdt, p.y + oy * wdt * 0.4, rr * wdt, rr * wdt * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,170,110,0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + wdt * 0.1, wdt * 0.42, wdt * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  birds(s) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(30,45,60,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const bx = s.x + Math.sin(s.time * 0.11 + i * 1.7) * 320 + i * 26;
      const by = 150 + Math.sin(s.time * 0.7 + i) * 9 + i * 5;
      const bz = s.z + 420 + Math.cos(s.time * 0.09 + i) * 160;
      const p = this.project(bx, by, bz);
      if (!p) continue;
      const flap = Math.sin(s.time * 9 + i * 2.1) * 5;
      const wdt = clamp(p.scale * 6, 3, 16);
      ctx.beginPath();
      ctx.moveTo(p.x - wdt, p.y + flap);
      ctx.quadraticCurveTo(p.x - wdt * 0.3, p.y - 3, p.x, p.y);
      ctx.quadraticCurveTo(p.x + wdt * 0.3, p.y - 3, p.x + wdt, p.y + flap);
      ctx.stroke();
    }
  }

  trail(s) {
    const ctx = this.ctx;
    if (!s.trail.length) return;
    ctx.lineCap = 'round';
    for (let i = 1; i < s.trail.length; i++) {
      const a = this.project(s.trail[i - 1].x, s.trail[i - 1].y, s.trail[i - 1].z);
      const b = this.project(s.trail[i].x, s.trail[i].y, s.trail[i].z);
      if (!a || !b) continue;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = clamp(b.scale * (0.35 + (i / s.trail.length) * 0.7), 0.5, 3.5);
      ctx.globalAlpha = (i / s.trail.length) * 0.32;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The hero: a coral-and-cream low-wing tourer seen from behind-above. */
  plane(s) {
    const ctx = this.ctx;
    const p = this.project(s.x, s.y, s.z);
    if (!p) return;
    const u = clamp(p.scale * 0.3, 2.0, 8.2);  // hero scale: big in frame
    const span = 21 * u;                     // wingspan
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-s.roll * 0.92);
    ctx.scale(1.45, 0.8);   // span reads wider than the fuselage is long
    ctx.translate(0, s.pitch * 26 * u * 0.4);

    // Soft shadow blob is drawn on the ground in main via state; here the
    // wingtip vapour when pulling hard.
    if (Math.abs(s.roll) > 0.55 && s.speed > 58) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3 * u;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * span / 2, 2 * u);
        ctx.quadraticCurveTo(side * (span / 2 + 16 * u), 20 * u, side * (span / 2 + 8 * u), 46 * u);
        ctx.stroke();
      }
    }

    const wing = (side) => {
      ctx.beginPath();
      ctx.moveTo(side * 2.0 * u, -3.4 * u);
      ctx.lineTo(side * span / 2, 1.8 * u);
      ctx.quadraticCurveTo(side * (span / 2 + 1.6 * u), 3.4 * u, side * span / 2, 5.2 * u);
      ctx.lineTo(side * 2.2 * u, 4.6 * u);
      ctx.closePath();
    };
    // Wings with coral tips and a teal stripe.
    for (const side of [-1, 1]) {
      wing(side);
      const grad = ctx.createLinearGradient(0, -4 * u, 0, 6 * u);
      grad.addColorStop(0, '#fff3df');
      grad.addColorStop(1, '#e8c9a8');
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = 'rgba(90,55,35,0.45)'; ctx.lineWidth = 0.7 * u; ctx.stroke();
      ctx.save(); wing(side); ctx.clip();
      ctx.fillStyle = PALETTE.coral;
      ctx.fillRect(side > 0 ? span / 2 - 6.4 * u : -span / 2, -6 * u, 6.4 * u, 14 * u);
      ctx.fillStyle = PALETTE.teal;
      ctx.fillRect(side > 0 ? 4.2 * u : -7.0 * u, -6 * u, 2.8 * u, 14 * u);
      ctx.restore();
    }
    // Aileron hinge lines.
    ctx.strokeStyle = 'rgba(90,55,35,0.5)';
    ctx.lineWidth = 0.55 * u;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 7.0 * u, 3.6 * u);
      ctx.lineTo(side * (span / 2 - 2 * u), 4.6 * u);
      ctx.stroke();
    }

    // Tailplane and fin (nearest the camera, so drawn over the fuselage).
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 1.4 * u, 11.6 * u);
      ctx.lineTo(side * 6.8 * u, 14.6 * u);
      ctx.lineTo(side * 6.6 * u, 16.6 * u);
      ctx.lineTo(side * 1.2 * u, 15.2 * u);
      ctx.closePath();
      ctx.fillStyle = '#f7e3c8'; ctx.fill();
      ctx.strokeStyle = 'rgba(90,55,35,0.45)'; ctx.stroke();
      ctx.fillStyle = PALETTE.coral;
      ctx.beginPath();
      ctx.moveTo(side * 5.2 * u, 13.9 * u);
      ctx.lineTo(side * 6.8 * u, 14.6 * u);
      ctx.lineTo(side * 6.6 * u, 16.6 * u);
      ctx.lineTo(side * 5.0 * u, 15.9 * u);
      ctx.closePath(); ctx.fill();
    }

    // Fuselage: nose away at the top, tapering to the tail.
    const body = ctx.createLinearGradient(-4 * u, 0, 4 * u, 0);
    body.addColorStop(0, '#d9b48c');
    body.addColorStop(0.38, '#fff3df');
    body.addColorStop(0.62, '#ffe9cf');
    body.addColorStop(1, '#c99f74');
    ctx.beginPath();
    ctx.moveTo(0, -13.5 * u);
    ctx.bezierCurveTo(2.3 * u, -11 * u, 2.7 * u, -4 * u, 2.5 * u, 2 * u);
    ctx.bezierCurveTo(2.3 * u, 9 * u, 1.5 * u, 14 * u, 0, 16.4 * u);
    ctx.bezierCurveTo(-1.5 * u, 14 * u, -2.3 * u, 9 * u, -2.5 * u, 2 * u);
    ctx.bezierCurveTo(-2.7 * u, -4 * u, -2.3 * u, -11 * u, 0, -13.5 * u);
    ctx.closePath();
    ctx.fillStyle = body; ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,35,0.5)'; ctx.lineWidth = 0.7 * u; ctx.stroke();

    // Coral cheatline along the spine.
    ctx.beginPath();
    ctx.moveTo(0, -12.8 * u);
    ctx.bezierCurveTo(1.1 * u, -6 * u, 1.2 * u, 6 * u, 0, 15.6 * u);
    ctx.bezierCurveTo(-1.2 * u, 6 * u, -1.1 * u, -6 * u, 0, -12.8 * u);
    ctx.fillStyle = 'rgba(255,107,87,0.85)';
    ctx.fill();

    // Canopy glass with a sunrise glint.
    const glass = ctx.createLinearGradient(0, -8 * u, 0, 1 * u);
    glass.addColorStop(0, '#bfe6f2');
    glass.addColorStop(0.55, '#3d7ea6');
    glass.addColorStop(1, '#1d4a63');
    ctx.beginPath();
    ctx.ellipse(0, -3.4 * u, 1.65 * u, 4.9 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = glass; ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,55,0.65)'; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-0.55 * u, -5.6 * u, 0.5 * u, 2.0 * u, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();

    // Fin rising toward the camera.
    ctx.beginPath();
    ctx.moveTo(0, 8.6 * u);
    ctx.quadraticCurveTo(0.4 * u, 13.5 * u, 0, 17.6 * u);
    ctx.quadraticCurveTo(-0.4 * u, 13.5 * u, 0, 8.6 * u);
    ctx.fillStyle = PALETTE.teal; ctx.fill();

    // Propeller blur at the nose.
    const propR = 6.4 * u;
    ctx.save();
    ctx.translate(0, -13.8 * u);
    ctx.beginPath();
    ctx.ellipse(0, 0, propR, propR * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40,35,30,0.20)'; ctx.fill();
    ctx.strokeStyle = 'rgba(40,35,30,0.35)';
    ctx.lineWidth = 0.8 * u;
    ctx.stroke();
    const blade = s.time * 46;
    for (const off of [0, Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(blade + off) * propR, Math.sin(blade + off) * propR * 0.34);
      ctx.strokeStyle = 'rgba(35,30,26,0.75)';
      ctx.lineWidth = 1.5 * u;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.25 * u, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.coral; ctx.fill();
    ctx.restore();

    // Navigation lights: red left, green right, white strobe on the tail.
    const blink = (s.time % 1.1) < 0.09;
    const light = (x, y, colour, r) => {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
      glow.addColorStop(0, colour);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    light(-span / 2, 3.4 * u, '#ff3b30', 0.85 * u);
    light(span / 2, 3.4 * u, '#2ee66b', 0.85 * u);
    if (blink) light(0, 16.6 * u, '#ffffff', 0.95 * u);

    ctx.restore();
  }

  cockpit(s) {
    const ctx = this.ctx;
    const w = this.w, h = this.h;
    // Nose and prop arc.
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.94, w * 0.085, h * 0.2, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#f3ddba'; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.79, w * 0.13, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40,35,30,0.18)'; ctx.fill();
    // Glareshield and panel; the lit gauges live in the HUD layer.
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.8);
    ctx.quadraticCurveTo(w / 2, h * 0.7, w, h * 0.8);
    ctx.lineTo(w, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, h * 0.72, 0, h);
    grad.addColorStop(0, '#2c3e4a');
    grad.addColorStop(1, '#131e27');
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,120,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.8);
    ctx.quadraticCurveTo(w / 2, h * 0.7, w, h * 0.8);
    ctx.stroke();
    void s;
  }

  particles(s) {
    const ctx = this.ctx;
    for (const pt of s.particles) {
      const p = this.project(pt.x, pt.y, pt.z);
      if (!p) continue;
      ctx.globalAlpha = clamp(pt.life, 0, 1);
      ctx.fillStyle = pt.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * pt.size, 1, 9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
