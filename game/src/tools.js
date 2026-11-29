// tools.js — the build toolbar: what each tool spawns, what it costs, and how
// the mouse places, drags, ropes and erases. The game state lives in main.js;
// this file only knows tools.

import { addBox, addCircle, addRope, bodyAt, localPoint, removeBody, staticAt } from './physics.js';
import { PLANK, CRATE, TOOL_PARTS, WOOD, WOOD_DARK, STEEL, RUBBER } from './levels.js';

export const TOOLS = [
  { id: 'plank', key: '1', name: 'Balok', hint: 'Klik untuk letakkan balok kayu. Roda mouse / Q E memutar.' },
  { id: 'crate', key: '2', name: 'Kotak', hint: 'Klik untuk letakkan kotak kayu.' },
  { id: 'ball', key: '3', name: 'Bola Baja', hint: 'Klik untuk jatuhkan bola baja berat.' },
  { id: 'wheel', key: '4', name: 'Roda', hint: 'Klik untuk letakkan roda — menggelinding!' },
  { id: 'rope', key: '5', name: 'Tali', hint: 'Klik dua benda (atau tiang) untuk mengikatnya dengan tali.' },
  { id: 'grab', key: '6', name: 'Pegang', hint: 'Seret benda dengan mouse. Tahan untuk mengangkat.' },
  { id: 'erase', key: '7', name: 'Hapus', hint: 'Klik benda buatanmu untuk menghapusnya.' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) || TOOLS[0];
}

export function toolByKey(key) {
  return TOOLS.find((t) => t.key === key);
}

/** The ghost preview shape for the current tool at (x, y, angle). */
export function ghostFor(toolId, x, y, angle) {
  if (toolId === 'plank') return { kind: 'box', x, y, angle, w: PLANK.w, h: PLANK.h, valid: true };
  if (toolId === 'crate') return { kind: 'box', x, y, angle: 0, w: CRATE.w, h: CRATE.h, valid: true };
  if (toolId === 'ball') return { kind: 'circle', x, y, angle: 0, r: 24, valid: true };
  if (toolId === 'wheel') return { kind: 'circle', x, y, angle: 0, r: 30, valid: true };
  return null;
}

/**
 * Place the tool's part in the world. Returns the body (or rope) placed, or
 * null when the budget is spent. `state` carries partsUsed and partsBudget.
 */
export function placeTool(world, state, toolId, x, y, angle) {
  const part = TOOL_PARTS[toolId];
  if (part && state.partsUsed + part.cost > state.partsBudget) return null;
  let made = null;
  if (toolId === 'plank') {
    made = addBox(world, { x, y, angle, w: PLANK.w, h: PLANK.h, ...WOOD, playerPlaced: true });
  } else if (toolId === 'crate') {
    made = addBox(world, { x, y, w: CRATE.w, h: CRATE.h, ...WOOD_DARK, playerPlaced: true });
  } else if (toolId === 'ball') {
    made = addCircle(world, { x, y, r: 24, ...STEEL, playerPlaced: true });
  } else if (toolId === 'wheel') {
    made = addCircle(world, { x, y, r: 30, ...RUBBER, playerPlaced: true, label: 'wheel' });
  }
  if (made && part) {
    made.cost = part.cost;
    state.partsUsed += part.cost;
  }
  return made;
}

/** Rope tool state machine: first click picks an anchor, second ties the rope. */
export function createRopeTool() {
  return { first: null };
}

function anchorOf(world, x, y) {
  const body = bodyAt(world, x, y) || staticAt(world, x, y);
  if (body) {
    // Local offset of the click inside the body, so the knot follows the body.
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    const dx = x - body.x;
    const dy = y - body.y;
    return { body, lx: dx * c - dy * s, ly: dx * s + dy * c };
  }
  return { body: null, lx: x, ly: y };
}

export function ropeClick(world, state, ropeTool, x, y) {
  const anchor = anchorOf(world, x, y);
  if (!ropeTool.first) {
    ropeTool.first = anchor;
    return { tied: false, message: 'Titik pertama terikat — klik benda kedua.' };
  }
  const first = ropeTool.first;
  ropeTool.first = null;
  if (first.body === anchor.body && first.body !== null) {
    return { tied: false, message: 'Tali butuh dua benda berbeda.' };
  }
  const p1 = first.body ? localPoint(first.body, first.lx, first.ly) : { x: first.lx, y: first.ly };
  const p2 = anchor.body ? localPoint(anchor.body, anchor.lx, anchor.ly) : { x: anchor.lx, y: anchor.ly };
  const length = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (length < 24) return { tied: false, message: 'Terlalu dekat untuk diikat.' };
  if (state.partsUsed + TOOL_PARTS.rope.cost > state.partsBudget) {
    return { tied: false, message: 'Batas balok habis — hapus sebagian dulu.' };
  }
  addRope(world, first.body, first.lx, first.ly, anchor.body, anchor.lx, anchor.ly, length);
  state.partsUsed += TOOL_PARTS.rope.cost;
  return { tied: true, message: 'Tali terikat!' };
}

/** Erase one player-placed body under the cursor (never scenery or targets). */
export function eraseAt(world, state, x, y) {
  const body = bodyAt(world, x, y);
  if (body && body.playerPlaced) {
    state.partsUsed = Math.max(0, state.partsUsed - (body.cost || 0));
    removeBody(world, body);
    return true;
  }
  return false;
}

/**
 * Grab spring: while the mouse holds a body, pull its grabbed point toward the
 * cursor with a damped spring, so lifting feels weighty instead of teleporting.
 */
export function createGrab() {
  return { body: null, lx: 0, ly: 0 };
}

export function grabStart(world, grab, x, y) {
  const body = bodyAt(world, x, y);
  if (!body) return false;
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = x - body.x;
  const dy = y - body.y;
  grab.body = body;
  grab.lx = dx * c - dy * s;
  grab.ly = dx * s + dy * c;
  return true;
}

export function grabStep(grab, mx, my, dt) {
  if (!grab.body || grab.body.removed) return;
  const body = grab.body;
  const point = localPoint(body, grab.lx, grab.ly);
  const stiffness = 420;
  const damping = 14;
  const fx = (mx - point.x) * stiffness - body.vx * damping * 0.4;
  const fy = (my - point.y) * stiffness - body.vy * damping * 0.4;
  body.vx += fx * body.invMass * dt * 60 * 0.16;
  body.vy += fy * body.invMass * dt * 60 * 0.16;
  // A little torque toward the cursor so the piece follows the hand.
  const rx = point.x - body.x;
  const ry = point.y - body.y;
  body.angVel += (rx * fy - ry * fx) * body.invInertia * dt * 0.6;
  body.vx = Math.max(-900, Math.min(900, body.vx));
  body.vy = Math.max(-900, Math.min(900, body.vy));
}

export function grabEnd(grab) {
  grab.body = null;
}
