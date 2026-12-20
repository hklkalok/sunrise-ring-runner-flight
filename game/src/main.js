// Sunrise Ring Runner — a dawn ring-course flight over an island chain.
// Fly the nine rings in order before the clock runs out, then put the
// little tourer down on the runway island. Keyboard and mouse, offline.

import { COURSE, PLANE, START } from './config.js';
import { RINGS, RUNWAY, terrainHeight } from './world.js';
import { Input, clamp } from './input.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { drawHud, drawOverlay } from './hud.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const sound = new Sound();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const s = {
  mode: 'title',           // title | play | pause | over | win
  x: START.x, y: START.y, z: START.z,
  heading: START.heading, pitch: 0, roll: 0,
  speed: 56, throttle: START.throttle,
  verticalSpeed: 0, stall: false,
  score: 0, nextRing: 0, centreHits: 0,
  time: 0, timeLeft: COURSE.startTime,
  message: '', messageT: 0,
  trail: [], particles: [],
  shake: 0, flash: 0, cameraMode: 0,
  endTitle: '', endLine: '',
  best: Number(localStorage.getItem('sunrise-ring-runner-best') || 0),
};

function announce(text) {
  s.message = text;
  s.messageT = 2.2;
  status.textContent = text;
}

function reset() {
  s.x = START.x; s.y = START.y; s.z = START.z;
  s.heading = START.heading; s.pitch = 0; s.roll = 0;
  s.speed = 56; s.throttle = START.throttle;
  s.score = 0; s.nextRing = 0; s.centreHits = 0;
  s.timeLeft = COURSE.startTime;
  s.trail = []; s.particles = [];
  s.shake = 0; s.flash = 0; s.stall = false;
}

function startFlight() {
  reset();
  s.mode = 'play';
  sound.start();
  announce('RING 1 AHEAD — FOLLOW THE GOLD');
}

function endFlight(won, title, line) {
  s.mode = won ? 'win' : 'over';
  s.endTitle = title;
  s.endLine = line;
  if (won) {
    s.score += Math.ceil(s.timeLeft) * 25;
    sound.fanfare();
  }
  if (s.score > s.best) {
    s.best = s.score;
    localStorage.setItem('sunrise-ring-runner-best', String(s.best));
  }
  status.textContent = `${title}. ${line} Score ${s.score}.`;
}

const input = new Input(canvas, (action) => {
  if (action === 'confirm') {
    sound.start();
    if (s.mode === 'title' || s.mode === 'over' || s.mode === 'win') startFlight();
    else if (s.mode === 'pause') s.mode = 'play';
  } else if (action === 'restart') {
    sound.start();
    startFlight();
  } else if (action === 'pause') {
    if (s.mode === 'play') s.mode = 'pause';
    else if (s.mode === 'pause') s.mode = 'play';
  } else if (action === 'mute') {
    const muted = sound.toggleMute();
    announce(muted ? 'SOUND OFF' : 'SOUND ON');
  } else if (action === 'camera') {
    s.cameraMode = s.cameraMode === 0 ? 1 : 0;
    announce(s.cameraMode === 1 ? 'COCKPIT VIEW' : 'CHASE VIEW');
  } else if (action === 'throttle-up') {
    s.throttle = clamp(s.throttle + 0.08, 0, 1);
  } else if (action === 'throttle-down') {
    s.throttle = clamp(s.throttle - 0.08, 0, 1);
  }
});

function burst(x, y, z, colour, count = 26, spread = 13) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * spread;
    s.particles.push({
      x, y, z,
      vx: Math.cos(a) * v, vy: Math.random() * spread * 0.7, vz: Math.sin(a) * v,
      life: 0.9 + Math.random() * 0.6,
      size: 0.7 + Math.random() * 1.1,
      colour,
    });
  }
}

/** Signed distance of the plane from a ring's plane, plus radial offset. */
function ringGeometry(ring, prev) {
  let nx = ring.x - prev.x, nz = ring.z - prev.z;
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  const dx = s.x - ring.x, dy = s.y - ring.y, dz = s.z - ring.z;
  const along = dx * nx + dz * nz;
  const radial = Math.hypot(dx - along * nx, dy, dz - along * nz);
  return { along, radial };
}

let lastRingAlong = null;

function step(dt) {
  s.time += dt;
  s.messageT = Math.max(0, s.messageT - dt);
  s.flash = Math.max(0, s.flash - dt * 2.4);
  s.shake = Math.max(0, s.shake - dt * 2.2);

  for (const pt of s.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 9 * dt;
    pt.life -= dt;
  }
  s.particles = s.particles.filter((pt) => pt.life > 0);

  if (s.mode === 'title') {
    // Attract mode: a gentle dawn circuit over the first islands.
    s.heading += dt * 0.055;
    s.roll += ((-0.34) - s.roll) * dt * 1.4;
    s.pitch += (Math.sin(s.time * 0.35) * 0.05 - s.pitch) * dt;
    s.speed = 54;
    move(dt);
    return;
  }
  if (s.mode !== 'play') {
    if (s.mode === 'over' && s.speed > 0) {
      s.speed = Math.max(0, s.speed - 30 * dt);
      s.pitch = Math.max(-0.5, s.pitch - dt * 0.25);
      move(dt);
    }
    return;
  }

  // --- controls ---
  s.throttle = clamp(s.throttle + input.throttleDelta(dt), 0, 1);
  const pitchIn = input.pitch();
  const rollIn = input.roll();
  s.pitch = clamp(s.pitch + pitchIn * PLANE.pitchRate * dt, -PLANE.maxPitch, PLANE.maxPitch);
  if (pitchIn === 0) s.pitch += (0 - s.pitch) * dt * 0.55;
  const targetRoll = rollIn * PLANE.maxRoll;
  s.roll += clamp(targetRoll - s.roll, -PLANE.rollRate * dt, PLANE.rollRate * dt);
  s.heading += Math.sin(s.roll) * (s.speed / 62) * 0.62 * dt;

  // --- energy: throttle sets speed, climbing bleeds it, diving gains it ---
  const target = PLANE.minSpeed + s.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  s.speed += (target - s.speed) * dt * 0.55;
  s.speed -= Math.sin(s.pitch) * 26 * dt;
  s.speed = clamp(s.speed, 16, 104);

  s.stall = s.speed < PLANE.stallSpeed;
  if (s.stall) {
    s.pitch = Math.max(-0.42, s.pitch - dt * 0.9);
    s.shake = Math.max(s.shake, 0.35);
  }

  move(dt);

  // --- clock ---
  s.timeLeft -= dt;
  if (s.timeLeft <= 0) {
    s.timeLeft = 0;
    endFlight(false, 'OUT OF TIME', 'The sun is up and the course is closed. One more dawn?');
    return;
  }

  // --- rings ---
  if (s.nextRing < RINGS.length) {
    const ring = RINGS[s.nextRing];
    const prev = s.nextRing === 0 ? { x: START.x, z: START.z } : RINGS[s.nextRing - 1];
    const { along, radial } = ringGeometry(ring, prev);
    if (lastRingAlong !== null && lastRingAlong < 0 && along >= 0) {
      if (radial <= COURSE.ringRadius) {
        const centre = radial <= COURSE.ringRadius * 0.38;
        s.score += COURSE.ringScore + (centre ? COURSE.centreBonus : 0);
        s.timeLeft += COURSE.ringTimeBonus;
        if (centre) s.centreHits++;
        s.flash = 1;
        burst(ring.x, ring.y, ring.z, centre ? '#ffd23f' : '#7be495', centre ? 44 : 28);
        sound.ring(centre);
        s.nextRing++;
        lastRingAlong = null;
        if (s.nextRing >= RINGS.length) announce('ALL RINGS CLEAR — LAND ON THE RUNWAY');
        else announce(centre ? `CENTRE HIT! +${COURSE.ringScore + COURSE.centreBonus}` : `RING ${s.nextRing} CLEAR +${COURSE.ringScore}`);
      } else if (radial <= COURSE.ringRadius * 2.1) {
        sound.miss();
        announce('MISSED THE GATE — LOOP BACK AROUND');
      }
    } else {
      lastRingAlong = along;
    }
  }

  // --- ground contact ---
  const ground = terrainHeight(s.x, s.z);
  const onRunway = Math.abs(s.x - RUNWAY.x) < RUNWAY.width / 2 + 4
    && Math.abs(s.z - RUNWAY.z) < RUNWAY.length / 2;
  if (s.y <= Math.max(ground, 0) + 2.2) {
    if (onRunway && s.nextRing >= RINGS.length && s.speed < 62 && Math.abs(s.roll) < 0.4) {
      s.y = RUNWAY.elevation + 2.2;
      burst(s.x, s.y + 2, s.z, '#fff3c4', 30, 8);
      endFlight(true, 'BEAUTIFUL LANDING!', 'Nine rings at dawn and home for breakfast.');
    } else if (ground <= 0) {
      s.shake = 1;
      burst(s.x, 2, s.z, '#bfe6f2', 60, 17);
      sound.crash();
      endFlight(false, 'DITCHED IN THE BAY', 'The tourer floats, mostly. The fish are unimpressed.');
    } else if (onRunway && s.nextRing < RINGS.length) {
      s.shake = 1;
      burst(s.x, s.y + 2, s.z, '#ffb347', 44, 14);
      sound.crash();
      endFlight(false, 'LANDED TOO SOON', 'The rings are still waiting out over the water.');
    } else {
      s.shake = 1;
      burst(s.x, s.y + 2, s.z, '#ff8a5c', 56, 16);
      sound.crash();
      endFlight(false, 'INTO THE HILLSIDE', 'That island was not on the course map. Apparently.');
    }
  }
  if (s.y > PLANE.ceiling) {
    s.y = PLANE.ceiling;
    s.pitch = Math.min(s.pitch, 0);
    announce('CEILING — THE COURSE IS BELOW YOU');
  }
}

function move(dt) {
  const cp = Math.cos(s.pitch);
  const vx = Math.sin(s.heading) * cp * s.speed;
  const vy = Math.sin(s.pitch) * s.speed;
  const vz = Math.cos(s.heading) * cp * s.speed;
  s.x += vx * dt; s.y += vy * dt; s.z += vz * dt;
  s.verticalSpeed = vy;
  if (s.mode === 'play' || s.mode === 'title') {
    s.trail.push({ x: s.x, y: s.y - 1, z: s.z });
    if (s.trail.length > 42) s.trail.shift();
  }
}

// Deterministic poses for screenshots: ?shot=title|ring|bank|runway
if (shot) {
  const poses = {
    title: { mode: 'title', x: -150, y: 114, z: -520, heading: 0.22, pitch: 0.02, roll: -0.28, speed: 54, throttle: 0.6, nextRing: 0, score: 0, timeLeft: 150 },
    ring: { mode: 'play', x: 52, y: 132, z: 96, heading: 0.12, pitch: 0.03, roll: -0.22, speed: 63, throttle: 0.72, nextRing: 2, score: 2500, timeLeft: 118 },
    bank: { mode: 'play', x: -185, y: 128, z: 585, heading: -0.62, pitch: -0.02, roll: -0.78, speed: 68, throttle: 0.8, nextRing: 4, score: 5200, timeLeft: 86 },
    runway: { mode: 'play', x: 330, y: 72, z: 925, heading: 0, pitch: -0.06, roll: 0.05, speed: 52, throttle: 0.42, nextRing: 8, score: 9600, timeLeft: 54 },
  };
  Object.assign(s, poses[shot] || poses.title);
  s.time = 3.7;
  s.centreHits = 2;
  // A short vapour trail behind the plane for the stills.
  for (let i = 0; i < 30; i++) {
    const back = i * 4.2;
    s.trail.unshift({
      x: s.x - Math.sin(s.heading) * back,
      y: s.y - 1 - Math.sin(s.pitch) * back + Math.sin(i * 0.4) * 0.6,
      z: s.z - Math.cos(s.heading) * back,
    });
  }
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!shot) step(dt);
  else s.time += dt * 0.25;   // keep lights and prop alive in stills
  renderer.draw(s);
  drawHud(renderer.ctx, renderer.w, renderer.h, s);
  drawOverlay(renderer.ctx, renderer.w, renderer.h, s);
  sound.update(s.throttle, clamp((s.speed - 30) / 70, 0, 1), s.mode === 'play' || s.mode === 'title');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
