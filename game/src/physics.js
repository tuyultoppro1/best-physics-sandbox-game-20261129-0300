// physics.js — a small original 2D rigid-body engine for Runtuh Yard.
// No library: boxes and circles, gravity, SAT collisions, impulse + friction,
// rope (distance) constraints, impact events for sound, particles and shake.
// Units are pixels, seconds and kilograms-ish mass derived from area.

export const WORLD_W = 1280;
export const WORLD_H = 800;
export const GROUND_Y = 720;
export const GRAVITY = 1500;

let nextBodyId = 1;

/** Deterministic PRNG (mulberry32) so ?shot scenes replay identically. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld() {
  return {
    bodies: [],
    ropes: [],
    particles: [],
    events: [],
    time: 0,
    shake: 0,
  };
}

function areaMass(kind, w, h, r, density) {
  const area = kind === 'circle' ? Math.PI * r * r : w * h;
  return Math.max(0.05, (area / 1000) * density);
}

/**
 * Make one body. opts: kind 'box' | 'circle', x, y, angle, w, h, r,
 * isStatic, density, restitution, friction, color, material, target, label,
 * playerPlaced.
 */
export function createBody(opts) {
  const kind = opts.kind || 'box';
  const density = opts.density ?? 1;
  const mass = opts.isStatic
    ? 0
    : areaMass(kind, opts.w || 0, opts.h || 0, opts.r || 0, density);
  const inertia =
    kind === 'circle'
      ? 0.5 * mass * (opts.r || 0) * (opts.r || 0)
      : (mass * ((opts.w || 0) ** 2 + (opts.h || 0) ** 2)) / 12;
  return {
    id: nextBodyId++,
    kind,
    x: opts.x,
    y: opts.y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    angle: opts.angle || 0,
    angVel: opts.angVel || 0,
    w: opts.w || 0,
    h: opts.h || 0,
    r: opts.r || 0,
    mass,
    invMass: mass > 0 ? 1 / mass : 0,
    inertia,
    invInertia: inertia > 0 ? 1 / inertia : 0,
    isStatic: !!opts.isStatic,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.55,
    color: opts.color || '#c98f4e',
    dark: opts.dark || '#8a5a28',
    material: opts.material || 'wood',
    target: !!opts.target,
    label: opts.label || '',
    playerPlaced: !!opts.playerPlaced,
    removed: false,
  };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function addBox(world, opts) {
  return addBody(world, createBody({ kind: 'box', ...opts }));
}

export function addCircle(world, opts) {
  return addBody(world, createBody({ kind: 'circle', ...opts }));
}

export function removeBody(world, body) {
  body.removed = true;
  world.bodies = world.bodies.filter((b) => b !== body);
  world.ropes = world.ropes.filter((r) => r.a !== body && r.b !== body);
}

/** A rope: a distance constraint that only pulls, never pushes. */
export function addRope(world, a, ax, ay, b, bx, by, length) {
  const rope = { a, ax, ay, b, bx, by, length, color: '#7a5a33' };
  world.ropes.push(rope);
  return rope;
}

/** World point of a body's local offset (rotated by the body angle). */
export function localPoint(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function spawnParticles(world, x, y, count, color, speed, random) {
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const v = (0.3 + random() * 0.7) * speed;
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.35,
      life: 0.45 + random() * 0.5,
      age: 0,
      size: 2 + random() * 4,
      color,
    });
  }
}

function boxVertices(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const corners = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return corners.map(([lx, ly]) => ({
    x: body.x + lx * c - ly * s,
    y: body.y + lx * s + ly * c,
  }));
}

function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function projectVertices(vertices, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of vertices) {
    const d = v.x * axis.x + v.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInBox(px, py, body) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2;
}

/**
 * Resolve one contact: positional correction plus a normal impulse with
 * restitution and a tangential friction impulse, both with rotation.
 */
function resolveContact(world, a, b, nx, ny, penetration, cx, cy, dt) {
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return;

  // Positional correction (split by inverse mass, with a little slop).
  const slop = 0.4;
  const correction = Math.max(penetration - slop, 0) * 0.7;
  const cxA = (correction * a.invMass) / totalInv;
  const cxB = (correction * b.invMass) / totalInv;
  a.x -= nx * cxA;
  a.y -= ny * cxA;
  b.x += nx * cxB;
  b.y += ny * cxB;

  // Relative velocity at the contact point.
  const rax = cx - a.x;
  const ray = cy - a.y;
  const rbx = cx - b.x;
  const rby = cy - b.y;
  const vax = a.vx - a.angVel * ray;
  const vay = a.vy + a.angVel * rax;
  const vbx = b.vx - b.angVel * rby;
  const vby = b.vy + b.angVel * rbx;
  const rvx = vbx - vax;
  const rvy = vby - vay;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal >= 0) return;

  const raCrossN = rax * ny - ray * nx;
  const rbCrossN = rbx * ny - rby * nx;
  const normalMass =
    totalInv +
    raCrossN * raCrossN * a.invInertia +
    rbCrossN * rbCrossN * b.invInertia;

  const restitution = Math.max(a.restitution, b.restitution);
  const bounce = velAlongNormal < -60 ? restitution : 0;
  const jn = (-(1 + bounce) * velAlongNormal) / normalMass;
  const ix = jn * nx;
  const iy = jn * ny;
  a.vx -= ix * a.invMass;
  a.vy -= iy * a.invMass;
  a.angVel -= a.invInertia * (rax * iy - ray * ix);
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  b.angVel += b.invInertia * (rbx * iy - rby * ix);

  // Friction, capped by Coulomb's law.
  const tx = -ny;
  const ty = nx;
  const velAlongTangent = rvx * tx + rvy * ty;
  const mu = Math.sqrt(a.friction * b.friction);
  const jt = Math.max(-mu * jn, Math.min(mu * jn, -velAlongTangent / normalMass));
  const fx = jt * tx;
  const fy = jt * ty;
  a.vx -= fx * a.invMass;
  a.vy -= fy * a.invMass;
  a.angVel -= a.invInertia * (rax * fy - ray * fx);
  b.vx += fx * b.invMass;
  b.vy += fy * b.invMass;
  b.angVel += b.invInertia * (rbx * fy - rby * fx);

  const impact = -velAlongNormal;
  if (impact > 140) {
    world.events.push({ type: 'impact', x: cx, y: cy, speed: impact });
    if (impact > 420) world.shake = Math.min(9, world.shake + impact / 160);
  }
}

function collideCircleCircle(world, a, b, dt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radii = a.r + b.r;
  if (distSq >= radii * radii || distSq === 0) return;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  resolveContact(world, a, b, nx, ny, radii - dist, a.x + nx * a.r, a.y + ny * a.r, dt);
}

function collideCircleBox(world, circle, box, dt) {
  // Circle centre in the box's local frame, clamped to the box.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const clampedX = Math.max(-hw, Math.min(hw, lx));
  const clampedY = Math.max(-hh, Math.min(hh, ly));
  const inside = clampedX === lx && clampedY === ly;
  let nx;
  let ny;
  let penetration;
  let contact;
  if (inside) {
    // Push out along the smallest penetration axis.
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    const cb = Math.cos(box.angle);
    const sb = Math.sin(box.angle);
    if (px < py) {
      const sign = lx >= 0 ? 1 : -1;
      nx = cb * sign;
      ny = sb * sign;
      penetration = px + circle.r;
      contact = { x: circle.x - nx * circle.r, y: circle.y - ny * circle.r };
    } else {
      const sign = ly >= 0 ? 1 : -1;
      nx = -sb * sign;
      ny = cb * sign;
      penetration = py + circle.r;
      contact = { x: circle.x - nx * circle.r, y: circle.y - ny * circle.r };
    }
  } else {
    const cb = Math.cos(box.angle);
    const sb = Math.sin(box.angle);
    const wx = box.x + clampedX * cb - clampedY * sb;
    const wy = box.y + clampedX * sb + clampedY * cb;
    const ddx = circle.x - wx;
    const ddy = circle.y - wy;
    const distSq = ddx * ddx + ddy * ddy;
    if (distSq >= circle.r * circle.r) return;
    const dist = Math.sqrt(distSq) || 0.001;
    nx = ddx / dist;
    ny = ddy / dist;
    penetration = circle.r - dist;
    contact = { x: wx, y: wy };
  }
  // resolveContact expects (a, b) with the normal pointing from a to b:
  // here from the box toward the circle, which is what (nx, ny) already is.
  resolveContact(world, box, circle, nx, ny, penetration, contact.x, contact.y, dt);
}

function collideBoxBox(world, a, b, dt) {
  const vertsA = boxVertices(a);
  const vertsB = boxVertices(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectVertices(vertsA, axis);
    const pb = projectVertices(vertsB, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal must point from a to b.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (bestAxis.x * dx + bestAxis.y * dy < 0) {
    bestAxis = { x: -bestAxis.x, y: -bestAxis.y };
  }
  // Contact point: average of the vertices of each box that lie inside the other.
  const contacts = [];
  for (const v of vertsA) if (pointInBox(v.x, v.y, b)) contacts.push(v);
  for (const v of vertsB) if (pointInBox(v.x, v.y, a)) contacts.push(v);
  let cx;
  let cy;
  if (contacts.length > 0) {
    cx = contacts.reduce((sum, v) => sum + v.x, 0) / contacts.length;
    cy = contacts.reduce((sum, v) => sum + v.y, 0) / contacts.length;
  } else {
    cx = (a.x + b.x) / 2;
    cy = (a.y + b.y) / 2;
  }
  resolveContact(world, a, b, bestAxis.x, bestAxis.y, minOverlap, cx, cy, dt);
}

function collidePair(world, a, b, dt) {
  if (a.isStatic && b.isStatic) return;
  if (a.kind === 'circle' && b.kind === 'circle') collideCircleCircle(world, a, b, dt);
  else if (a.kind === 'circle') collideCircleBox(world, a, b, dt);
  else if (b.kind === 'circle') collideCircleBox(world, b, a, dt);
  else collideBoxBox(world, a, b, dt);
}

function solveRopes(world) {
  for (const rope of world.ropes) {
    const pa = rope.a ? localPoint(rope.a, rope.ax, rope.ay) : { x: rope.ax, y: rope.ay };
    const pb = rope.b ? localPoint(rope.b, rope.bx, rope.by) : { x: rope.bx, y: rope.by };
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= rope.length || dist === 0) continue;
    const nx = dx / dist;
    const ny = dy / dist;
    const diff = dist - rope.length;
    const invA = rope.a ? rope.a.invMass : 0;
    const invB = rope.b ? rope.b.invMass : 0;
    const total = invA + invB;
    if (total === 0) continue;
    if (rope.a) {
      rope.a.x += nx * diff * (invA / total);
      rope.a.y += ny * diff * (invA / total);
    }
    if (rope.b) {
      rope.b.x -= nx * diff * (invB / total);
      rope.b.y -= ny * diff * (invB / total);
    }
  }
}

/** Advance the world by dt seconds (fixed step, two substeps). */
export function stepWorld(world, dt) {
  const substeps = 2;
  const h = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const body of world.bodies) {
      if (body.isStatic) continue;
      body.vy += GRAVITY * h;
      body.vx *= 0.9995;
      body.vy *= 0.9995;
      body.angVel *= 0.998;
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.angVel * h;
    }
    const bodies = world.bodies;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          collidePair(world, bodies[i], bodies[j], h);
        }
      }
    }
    for (let iter = 0; iter < 3; iter++) solveRopes(world);
    world.time += h;
  }
  // Particles.
  for (const p of world.particles) {
    p.age += dt;
    p.vy += GRAVITY * 0.45 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
  world.shake = Math.max(0, world.shake - dt * 22);
  // Bodies that fell out of the yard are gone.
  for (const body of [...world.bodies]) {
    if (body.y > WORLD_H + 160 && !body.isStatic) removeBody(world, body);
  }
}

/** Topmost body whose shape contains (x, y), or null. */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (body.isStatic) continue;
    if (body.kind === 'circle') {
      if (Math.hypot(x - body.x, y - body.y) <= body.r) return body;
    } else if (pointInBox(x, y, body)) {
      return body;
    }
  }
  return null;
}

/** A static body whose shape contains (x, y), for rope anchoring. */
export function staticAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (!body.isStatic) continue;
    if (body.kind === 'circle') {
      if (Math.hypot(x - body.x, y - body.y) <= body.r) return body;
    } else if (pointInBox(x, y, body)) {
      return body;
    }
  }
  return null;
}
