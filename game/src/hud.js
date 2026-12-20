// Instrument panel and overlays. The gauges are lit like a real panel at
// dawn: dark glass, amber markings, glowing needles. Altitude, airspeed
// and heading are always on screen, in both camera views.

import { PALETTE } from './config.js';
import { RINGS, RUNWAY } from './world.js';
import { clamp } from './input.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(13,26,36,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function dial(ctx, cx, cy, r, label, valueText) {
  const grad = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#24384a');
  grad.addColorStop(1, '#0b1620');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.8)';
  ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `600 ${Math.max(10, r * 0.24)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#fff7e8';
  ctx.font = `700 ${Math.max(13, r * 0.4)}px ${FONT}`;
  ctx.fillText(valueText, cx, cy + r * 0.86);
}

function needle(ctx, cx, cy, r, angle, colour = '#ffb347') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.shadowColor = colour;
  ctx.shadowBlur = 8;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-r * 0.07, r * 0.16);
  ctx.lineTo(0, -r * 0.78);
  ctx.lineTo(r * 0.07, r * 0.16);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9c4'; ctx.fill();
}

export function drawHud(ctx, w, h, s) {
  const knots = Math.round(s.speed * 1.94);
  const feet = Math.max(0, Math.round(s.y * 9.8));
  let headingDeg = Math.round(((s.heading * 180 / Math.PI) % 360 + 360) % 360);
  if (headingDeg === 0) headingDeg = 360;

  // Heading tape across the top.
  const tapeW = Math.min(460, w * 0.44);
  panel(ctx, w / 2 - tapeW / 2, 14, tapeW, 44, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(w / 2 - tapeW / 2, 14, tapeW, 44, 12); ctx.clip();
  ctx.fillStyle = '#ffe9c4';
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  const pxPerDeg = tapeW / 90;
  for (let d = -60; d <= 60; d += 1) {
    const deg = ((headingDeg + d) % 360 + 360) % 360;
    if (deg % 5 !== 0) continue;
    const x = w / 2 + d * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.fillRect(x - 1, 14, 2, major ? 13 : 8);
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W'
        : String(deg / 10).padStart(2, '0');
      ctx.fillText(label, x, 48);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 14); ctx.lineTo(w / 2 + 8, 14); ctx.lineTo(w / 2, 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff7e8';
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${String(headingDeg).padStart(3, '0')}°`, w / 2, 76);

  // Score / rings / timer, top left.
  panel(ctx, 16, 14, 238, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('SCORE', 32, 38);
  ctx.fillText('RINGS', 128, 38);
  ctx.fillText('TIME', 188, 38);
  ctx.fillStyle = '#fff7e8';
  ctx.font = `800 27px ${FONT}`;
  ctx.fillText(String(s.score).padStart(5, '0'), 30, 72);
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText(`${Math.min(s.nextRing, RINGS.length)}/${RINGS.length}`, 126, 72);
  const t = Math.max(0, s.timeLeft);
  ctx.fillStyle = t < 20 && s.mode === 'play' ? '#ff7a66' : '#fff7e8';
  ctx.fillText(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, 186, 72);
  // Ring pips.
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(34 + i * 17, 90, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = i < s.nextRing ? '#7be495' : i === s.nextRing ? PALETTE.ringNext : 'rgba(255,247,232,0.28)';
    ctx.fill();
  }

  // Course map, top right.
  const mapW = 168, mapH = 196, mx = w - mapW - 16, my = 14;
  panel(ctx, mx, my, mapW, mapH);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('COURSE', mx + 12, my + 20);
  const toMap = (x, z) => [
    mx + mapW / 2 + x * 0.085,
    my + mapH - 18 - (z + 620) * 0.082,
  ];
  ctx.strokeStyle = 'rgba(255,217,160,0.5)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  RINGS.forEach((r, i) => {
    const [px, py] = toMap(r.x, r.z);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  RINGS.forEach((r, i) => {
    const [px, py] = toMap(r.x, r.z);
    ctx.beginPath(); ctx.arc(px, py, i === s.nextRing ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i < s.nextRing ? '#7be495' : i === s.nextRing ? PALETTE.ringNext : '#37e0c8';
    ctx.fill();
  });
  const [rx, ry] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#fff7e8';
  ctx.fillRect(rx - 3, ry - 9, 6, 18);
  const [px, py] = toMap(s.x, s.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(s.heading);
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Gauges along the bottom: airspeed, attitude, altimeter, throttle.
  const gy = h - 86, gr = 62;
  const gx0 = w / 2 - 300;
  // Airspeed 0..180 kt.
  dial(ctx, gx0, gy, gr, 'KNOTS', String(knots));
  for (let v = 0; v <= 180; v += 20) {
    const a = -Math.PI * 0.75 + (v / 180) * Math.PI * 1.5;
    ctx.strokeStyle = v < 78 ? '#ff7a66' : '#ffd9a0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx0 + Math.sin(a) * gr * 0.78, gy - Math.cos(a) * gr * 0.78);
    ctx.lineTo(gx0 + Math.sin(a) * gr * 0.9, gy - Math.cos(a) * gr * 0.9);
    ctx.stroke();
  }
  needle(ctx, gx0, gy, gr, -Math.PI * 0.75 + clamp(knots / 180, 0, 1) * Math.PI * 1.5);

  // Artificial horizon.
  const ax = w / 2 - 100;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, gy, gr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(ax, gy);
  ctx.rotate(s.roll);
  const pitchPx = clamp(s.pitch, -0.7, 0.7) * gr * 1.15;
  ctx.fillStyle = '#4a90c4';
  ctx.fillRect(-gr * 1.5, -gr * 1.5 + pitchPx, gr * 3, gr * 1.5);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-gr * 1.5, pitchPx, gr * 3, gr * 1.5);
  ctx.fillStyle = '#fff7e8';
  ctx.fillRect(-gr * 1.5, pitchPx - 1.5, gr * 3, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(ax, gy, gr, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,205,140,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = PALETTE.ringNext;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax - gr * 0.55, gy); ctx.lineTo(ax - gr * 0.18, gy);
  ctx.lineTo(ax, gy + 7); ctx.lineTo(ax + gr * 0.18, gy); ctx.lineTo(ax + gr * 0.55, gy);
  ctx.stroke();
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', ax, gy + gr + 16);

  // Altimeter.
  const lx = w / 2 + 100;
  dial(ctx, lx, gy, gr, 'FEET', feet.toLocaleString('en-US'));
  for (let v = 0; v < 10; v++) {
    const a = (v / 10) * Math.PI * 2;
    ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx + Math.sin(a) * gr * 0.8, gy - Math.cos(a) * gr * 0.8);
    ctx.lineTo(lx + Math.sin(a) * gr * 0.92, gy - Math.cos(a) * gr * 0.92);
    ctx.stroke();
  }
  needle(ctx, lx, gy, gr, ((feet % 1000) / 1000) * Math.PI * 2);

  // Throttle + vertical speed.
  const tx = w / 2 + 262;
  panel(ctx, tx - 66, gy - gr - 6, 132, gr * 2 + 28);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', tx - 28, gy - gr + 14);
  ctx.fillText('V/S', tx + 34, gy - gr + 14);
  const barH = gr * 1.55, barY = gy + gr - 14;
  ctx.fillStyle = 'rgba(255,247,232,0.16)';
  ctx.fillRect(tx - 42, barY - barH, 26, barH);
  const tGrad = ctx.createLinearGradient(0, barY, 0, barY - barH);
  tGrad.addColorStop(0, '#37e0c8');
  tGrad.addColorStop(0.7, PALETTE.ringNext);
  tGrad.addColorStop(1, PALETTE.coral);
  ctx.fillStyle = tGrad;
  ctx.fillRect(tx - 42, barY - barH * s.throttle, 26, barH * s.throttle);
  ctx.fillStyle = '#fff7e8';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText(`${Math.round(s.throttle * 100)}%`, tx - 29, barY + 20);
  const vs = Math.round(s.verticalSpeed * 55 / 10) * 10;
  ctx.fillText(vs > 0 ? `+${vs}` : String(vs), tx + 34, barY + 20);
  ctx.strokeStyle = 'rgba(255,217,160,0.6)';
  ctx.beginPath();
  ctx.moveTo(tx + 34, barY - barH / 2);
  ctx.lineTo(tx + 34, barY - barH / 2 - clamp(vs / 1600, -1, 1) * barH / 2);
  ctx.lineWidth = 5; ctx.stroke();

  // Next-ring guidance arrow + distance.
  if (s.mode === 'play' && s.nextRing < RINGS.length) {
    const r = RINGS[s.nextRing];
    const dist = Math.round(Math.hypot(r.x - s.x, r.y - s.y, r.z - s.z));
    const bearing = Math.atan2(r.x - s.x, r.z - s.z);
    let rel = bearing - s.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ay = 118;
    ctx.save();
    ctx.translate(w / 2, ay);
    ctx.rotate(rel);
    ctx.fillStyle = PALETTE.ringNext;
    ctx.shadowColor = PALETTE.ringNext;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 10); ctx.lineTo(0, 4); ctx.lineTo(-11, 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff7e8';
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
    ctx.fillText(`RING ${s.nextRing + 1} · ${dist} m`, w / 2, ay + 38);
    ctx.shadowBlur = 0;
  } else if (s.mode === 'play') {
    ctx.fillStyle = '#fff7e8';
    ctx.font = `800 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
    ctx.fillText('ALL RINGS CLEAR — LAND ON THE RUNWAY', w / 2, 122);
    ctx.shadowBlur = 0;
  }

  if (s.stall && s.mode === 'play') {
    const blink = Math.sin(s.time * 10) > 0;
    if (blink) {
      ctx.fillStyle = '#ff5147';
      ctx.font = `900 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('⚠ STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.3);
    }
  }
  if (s.message && s.messageT > 0) {
    ctx.globalAlpha = clamp(s.messageT, 0, 1);
    ctx.fillStyle = '#fff7e8';
    ctx.font = `900 ${Math.min(44, w * 0.04)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 12;
    ctx.fillText(s.message, w / 2, h * 0.3);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

function bigTitle(ctx, w, lines, y) {
  ctx.textAlign = 'center';
  lines.forEach(([text, size, colour, weight = 900], i) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = colour;
    ctx.shadowColor = 'rgba(10,25,40,0.55)';
    ctx.shadowBlur = 14;
    ctx.fillText(text, w / 2, y + i * (size * 1.18));
  });
  ctx.shadowBlur = 0;
}

export function drawOverlay(ctx, w, h, s) {
  if (s.mode === 'play') return;
  ctx.fillStyle = s.mode === 'title' ? 'rgba(10,24,40,0.34)' : 'rgba(10,24,40,0.52)';
  ctx.fillRect(0, 0, w, h);

  if (s.mode === 'title') {
    bigTitle(ctx, w, [
      ['SUNRISE', Math.min(96, w * 0.085), '#fff7e8'],
      ['RING RUNNER', Math.min(96, w * 0.085), PALETTE.ringNext],
    ], h * 0.2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9c4';
    ctx.font = `600 ${Math.min(21, w * 0.02)}px ${FONT}`;
    ctx.fillText('Thread nine golden rings over the dawn archipelago, then land on the island runway.', w / 2, h * 0.2 + 150);
    const bw = Math.min(640, w * 0.86);
    panel(ctx, w / 2 - bw / 2, h * 0.52, bw, 168, 18);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff7e8';
    ctx.font = `600 17px ${FONT}`;
    const rows = [
      ['← →  or  A / D', 'bank and turn'],
      ['↑ ↓  or  W / S', 'climb and dive'],
      ['Mouse', 'steer toward the pointer'],
      ['Shift / Ctrl or wheel', 'throttle up / down'],
      ['C camera · P pause · M mute · R restart', ''],
    ];
    rows.forEach(([k, v], i) => {
      ctx.fillStyle = PALETTE.ringNext;
      ctx.fillText(k, w / 2 - bw / 2 + 34, h * 0.52 + 38 + i * 28);
      ctx.fillStyle = '#fff7e8';
      ctx.fillText(v, w / 2 - bw / 2 + 300, h * 0.52 + 38 + i * 28);
    });
    const pulse = 0.75 + Math.sin(s.time * 3.2) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 27px ${FONT}`;
    ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, h * 0.52 + 212);
    ctx.globalAlpha = 1;
    if (s.best > 0) {
      ctx.font = `600 16px ${FONT}`;
      ctx.fillStyle = '#ffe9c4';
      ctx.fillText(`Best score ${s.best.toLocaleString('en-US')}`, w / 2, h * 0.52 + 242);
    }
  } else if (s.mode === 'pause') {
    bigTitle(ctx, w, [['PAUSED', 64, '#fff7e8']], h * 0.42);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9c4';
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('Press P to keep flying · R to restart', w / 2, h * 0.42 + 52);
  } else if (s.mode === 'over' || s.mode === 'win') {
    const win = s.mode === 'win';
    bigTitle(ctx, w, [
      [win ? 'BEAUTIFUL LANDING!' : s.endTitle, Math.min(66, w * 0.06), win ? PALETTE.ringNext : '#ff8a76'],
    ], h * 0.3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff7e8';
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText(s.endLine, w / 2, h * 0.3 + 54);
    const bw = 420;
    panel(ctx, w / 2 - bw / 2, h * 0.44, bw, 176, 18);
    const stats = [
      ['Rings threaded', `${Math.min(s.nextRing, RINGS.length)} / ${RINGS.length}`],
      ['Centre hits', String(s.centreHits)],
      ['Time left', `${Math.max(0, Math.ceil(s.timeLeft))} s`],
      ['Final score', s.score.toLocaleString('en-US')],
      ['Best score', Math.max(s.best, s.score).toLocaleString('en-US')],
    ];
    ctx.font = `600 18px ${FONT}`;
    stats.forEach(([k, v], i) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText(k, w / 2 - bw / 2 + 36, h * 0.44 + 42 + i * 30);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff7e8';
      ctx.font = `800 18px ${FONT}`;
      ctx.fillText(v, w / 2 + bw / 2 - 36, h * 0.44 + 42 + i * 30);
      ctx.font = `600 18px ${FONT}`;
    });
    const pulse = 0.75 + Math.sin(s.time * 3.2) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText('PRESS ENTER OR R TO FLY AGAIN', w / 2, h * 0.44 + 232);
    ctx.globalAlpha = 1;
  }
}
