// render.js — draws the whole yard on one canvas: sky, hills, ground, every
// body with its material look, sagging ropes, dust particles and the flag zone.

import { WORLD_W, WORLD_H, GROUND_Y } from './physics.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#a8d8f5');
  sky.addColorStop(1, '#e8f3d8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Sun with a soft halo.
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 96, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(1120, 96, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 12) % (WORLD_W + 260)) - 130;
    const cy = 70 + i * 52;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 42, cy + 6, 44, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 44, cy + 8, 38, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far hills.
  ctx.fillStyle = '#8fb573';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(260, 560, 560, GROUND_Y);
  ctx.quadraticCurveTo(860, 600, 1120, GROUND_Y);
  ctx.quadraticCurveTo(1220, 660, WORLD_W, GROUND_Y);
  ctx.lineTo(WORLD_W, WORLD_H);
  ctx.lineTo(0, WORLD_H);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  // The grass-topped ground slab (drawn under the physics ground body).
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#7d9b57';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 26);
  ctx.fillStyle = '#6b8a49';
  for (let x = 14; x < WORLD_W; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 26);
    ctx.lineTo(x + 5, GROUND_Y + 12);
    ctx.lineTo(x + 10, GROUND_Y + 26);
    ctx.fill();
  }
  // Pit shading for the bridge level: dark strip where the ground body is missing.
  const hasPit = world.bodies.some(
    (b) => b.isStatic && b.material === 'grass' && b.w < 700,
  );
  if (hasPit) {
    ctx.fillStyle = '#4a3421';
    ctx.fillRect(620, GROUND_Y, 160, 80);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(620, GROUND_Y, 160, 10);
  }
}

function drawBoxBody(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  ctx.fillStyle = body.color;
  roundRect(ctx, -hw, -hh, body.w, body.h, 4);
  ctx.fill();
  ctx.strokeStyle = body.dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  if (body.material === 'wood') {
    // Grain lines and end bolts.
    ctx.strokeStyle = 'rgba(90,50,15,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw + 8, -hh / 3);
    ctx.lineTo(hw - 8, -hh / 3);
    ctx.moveTo(-hw + 8, hh / 3);
    ctx.lineTo(hw - 8, hh / 3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(60,32,8,0.7)';
    ctx.beginPath();
    ctx.arc(-hw + 9, 0, 2.4, 0, Math.PI * 2);
    ctx.arc(hw - 9, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.material === 'target') {
    // Red target brick: white star in the middle.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 1);
  } else if (body.material === 'stone') {
    ctx.strokeStyle = 'rgba(70,80,90,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw + 14, -hh);
    ctx.lineTo(-hw + 14, hh);
    ctx.moveTo(hw - 14, -hh);
    ctx.lineTo(hw - 14, hh);
    ctx.stroke();
  } else if (body.material === 'grass') {
    ctx.fillStyle = '#7d9b57';
    ctx.fillRect(-hw, -hh, body.w, 12);
  }
  ctx.restore();
}

function drawCircleBody(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.beginPath();
  ctx.arc(0, 0, body.r, 0, Math.PI * 2);
  ctx.fillStyle = body.color;
  ctx.fill();
  ctx.strokeStyle = body.dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Shine and a spoke so spin is visible.
  ctx.rotate(body.angle);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-body.r * 0.35, -body.r * 0.4, body.r * 0.32, body.r * 0.2, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = body.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(body.r * 0.85, 0);
  ctx.stroke();
  if (body.material === 'rubber') {
    // Wheel hub.
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5f6a75';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawRope(ctx, rope) {
  const pa = rope.a
    ? { x: rope.a.x, y: rope.a.y }
    : { x: rope.ax, y: rope.ay };
  const pb = rope.b
    ? { x: rope.b.x, y: rope.b.y }
    : { x: rope.bx, y: rope.by };
  // Rope endpoints follow their bodies' local anchors.
  const aPoint = rope.a
    ? (() => {
        const c = Math.cos(rope.a.angle);
        const s = Math.sin(rope.a.angle);
        return {
          x: rope.a.x + rope.ax * c - rope.ay * s,
          y: rope.a.y + rope.ax * s + rope.ay * c,
        };
      })()
    : pa;
  const bPoint = rope.b
    ? (() => {
        const c = Math.cos(rope.b.angle);
        const s = Math.sin(rope.b.angle);
        return {
          x: rope.b.x + rope.bx * c - rope.by * s,
          y: rope.b.y + rope.bx * s + rope.by * c,
        };
      })()
    : pb;
  const dist = Math.hypot(bPoint.x - aPoint.x, bPoint.y - aPoint.y);
  const sag = Math.max(0, rope.length - dist) * 0.55;
  const midX = (aPoint.x + bPoint.x) / 2;
  const midY = (aPoint.y + bPoint.y) / 2 + sag;
  ctx.strokeStyle = rope.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(aPoint.x, aPoint.y);
  ctx.quadraticCurveTo(midX, midY, bPoint.x, bPoint.y);
  ctx.stroke();
  ctx.fillStyle = '#5d4322';
  ctx.beginPath();
  ctx.arc(aPoint.x, aPoint.y, 4, 0, Math.PI * 2);
  ctx.arc(bPoint.x, bPoint.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawFlagZone(ctx, flag, time) {
  if (!flag) return;
  const pulse = 0.1 + 0.06 * Math.sin(time * 3);
  ctx.save();
  ctx.fillStyle = `rgba(46,160,67,${0.16 + pulse})`;
  ctx.strokeStyle = '#2ea043';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  roundRect(ctx, flag.x - flag.w / 2, flag.y - flag.h / 2, flag.w, flag.h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  // Flag pole and waving flag.
  const px = flag.x + flag.w / 2 - 14;
  const py = flag.y + flag.h / 2;
  ctx.strokeStyle = '#5d4322';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px, py - flag.h - 6);
  ctx.stroke();
  const wave = Math.sin(time * 5) * 5;
  ctx.fillStyle = '#2ea043';
  ctx.beginPath();
  ctx.moveTo(px, py - flag.h - 6);
  ctx.quadraticCurveTo(px + 22, py - flag.h - 10 + wave, px + 42, py - flag.h - 2 + wave);
  ctx.lineTo(px, py - flag.h + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1d6b2e';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BENDERA', flag.x, flag.y - flag.h / 2 - 12);
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 - p.age / p.life * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle || 0);
  ctx.fillStyle = ghost.valid ? '#4caf50' : '#d8443c';
  if (ghost.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, ghost.r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    roundRect(ctx, -ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h, 4);
    ctx.fill();
  }
  ctx.restore();
  // Rotation hint.
  ctx.fillStyle = 'rgba(20,30,40,0.75)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('roda mouse / Q E untuk putar', ghost.x, ghost.y - (ghost.r || ghost.h / 2) - 10);
}

/** Draw one frame of the world onto ctx. */
export function renderWorld(ctx, world, view) {
  ctx.save();
  if (world.shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawSky(ctx, world.time);
  drawGround(ctx, world);
  drawFlagZone(ctx, view.flag, world.time);
  for (const body of world.bodies) {
    if (body.material === 'wall') continue;
    if (body.kind === 'circle') drawCircleBody(ctx, body);
    else drawBoxBody(ctx, body);
  }
  for (const rope of world.ropes) drawRope(ctx, rope);
  drawParticles(ctx, world);
  drawGhost(ctx, view.ghost);
  ctx.restore();
}
