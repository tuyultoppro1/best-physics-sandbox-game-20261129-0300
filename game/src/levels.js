// levels.js — the four yards of Runtuh Yard: three goal levels plus free sandbox.
// Each level builds its static scenery, its targets and its flag zone, and
// knows how to tell when the player has won. Nothing here copies another game.

import { addBox, addCircle, WORLD_W, GROUND_Y } from './physics.js';

export const PLANK = { w: 132, h: 16 };
export const CRATE = { w: 52, h: 52 };

const WOOD = { color: '#c98f4e', dark: '#8a5a28', material: 'wood' };
const WOOD_DARK = { color: '#a9713a', dark: '#6e451f', material: 'wood' };
const STONE = { color: '#9aa3ad', dark: '#5f6a75', material: 'stone', density: 1.6 };
const TARGET = {
  color: '#d8443c',
  dark: '#8f1f1a',
  material: 'target',
  target: true,
  restitution: 0.05,
};
const STEEL = {
  color: '#b9c4cf',
  dark: '#5f6a75',
  material: 'steel',
  density: 1.9,
  restitution: 0.25,
  friction: 0.35,
};
const RUBBER = {
  color: '#3d4450',
  dark: '#171b21',
  material: 'rubber',
  restitution: 0.55,
  friction: 0.9,
};

function ground(world) {
  addBox(world, {
    x: WORLD_W / 2,
    y: GROUND_Y + 40,
    w: WORLD_W + 80,
    h: 80,
    isStatic: true,
    color: '#7d9b57',
    dark: '#55703a',
    material: 'grass',
    friction: 0.9,
  });
}

function sideWalls(world) {
  addBox(world, { x: -30, y: 400, w: 60, h: 900, isStatic: true, color: '#0000', dark: '#0000', material: 'wall' });
  addBox(world, { x: WORLD_W + 30, y: 400, w: 60, h: 900, isStatic: true, color: '#0000', dark: '#0000', material: 'wall' });
}

function targetStack(world, baseX, baseY) {
  // A small pyramid of red target bricks.
  const s = 46;
  const bricks = [];
  for (let row = 0; row < 3; row++) {
    const count = 3 - row;
    for (let i = 0; i < count; i++) {
      const x = baseX + (i - (count - 1) / 2) * (s + 2);
      const y = baseY - row * (s + 2) - s / 2;
      bricks.push(addBox(world, { x, y, w: s, h: s, ...TARGET }));
    }
  }
  return bricks;
}

function flagZone(x, y, w, h) {
  return { x, y, w, h };
}

export const LEVELS = [
  {
    id: 'tower',
    name: '1 · Menara Merah',
    short: 'Menara Merah',
    goal: 'Robohkan semua bata merah dari panggung — bangun ketapel, dorong bola, atau jatuhkan balok dari atas!',
    partsBudget: 26,
    build(world) {
      ground(world);
      sideWalls(world);
      // The target platform on the right.
      addBox(world, { x: 1010, y: 600, w: 340, h: 26, isStatic: true, ...STONE });
      addBox(world, { x: 880, y: 660, w: 26, h: 120, isStatic: true, ...STONE });
      addBox(world, { x: 1140, y: 660, w: 26, h: 120, isStatic: true, ...STONE });
      const targets = targetStack(world, 1010, 587);
      // A starter ball the player can roll, and a couple of planks to begin with.
      const ball = addCircle(world, { x: 180, y: 660, r: 24, ...STEEL });
      return { targets, ball, flag: null };
    },
    checkGoal(state) {
      // Won when every target brick has left the platform (fallen or flung).
      const left = state.targets.filter(
        (t) => !t.removed && t.y < 640 && t.x > 840 && t.x < 1180,
      ).length;
      return { done: left === 0, progress: state.targets.length - left, total: state.targets.length };
    },
  },
  {
    id: 'flag',
    name: '2 · Bendera di Bukit',
    short: 'Bendera di Bukit',
    goal: 'Antar bola baja ke zona bendera hijau di atas bukit — bangun tanjakan dari balok dan tali!',
    partsBudget: 26,
    build(world) {
      ground(world);
      sideWalls(world);
      // A hill of stone steps on the right.
      addBox(world, { x: 1060, y: 640, w: 300, h: 160, isStatic: true, ...STONE });
      addBox(world, { x: 980, y: 560, w: 140, h: 40, isStatic: true, ...STONE });
      addBox(world, { x: 880, y: 640, w: 60, h: 40, isStatic: true, ...STONE });
      const ball = addCircle(world, { x: 170, y: 660, r: 24, ...STEEL });
      const flag = flagZone(1000, 470, 190, 90);
      return { targets: [], ball, flag };
    },
    checkGoal(state) {
      const b = state.ball;
      const f = state.flag;
      const inside =
        !b.removed &&
        b.x > f.x - f.w / 2 &&
        b.x < f.x + f.w / 2 &&
        b.y > f.y - f.h / 2 &&
        b.y < f.y + f.h / 2;
      return { done: inside, progress: inside ? 1 : 0, total: 1 };
    },
  },
  {
    id: 'bridge',
    name: '3 · Jembatan Gantung',
    short: 'Jembatan Gantung',
    goal: 'Seberangi jurang dengan roda — bentangkan jembatan balok, ikat dengan tali ke tiang, lalu gelindingkan rodanya!',
    partsBudget: 30,
    build(world) {
      ground(world);
      sideWalls(world);
      // The pit: two ground slabs with a gap between them.
      addBox(world, { x: 300, y: GROUND_Y + 40, w: 640, h: 80, isStatic: true, color: '#7d9b57', dark: '#55703a', material: 'grass', friction: 0.9 });
      addBox(world, { x: 1010, y: GROUND_Y + 40, w: 540, h: 80, isStatic: true, color: '#7d9b57', dark: '#55703a', material: 'grass', friction: 0.9 });
      // Two anchor posts for ropes.
      addBox(world, { x: 590, y: 560, w: 22, h: 320, isStatic: true, ...WOOD_DARK });
      addBox(world, { x: 890, y: 560, w: 22, h: 320, isStatic: true, ...WOOD_DARK });
      const ball = addCircle(world, { x: 170, y: 660, r: 30, ...RUBBER, label: 'wheel' });
      const flag = flagZone(1120, 620, 150, 100);
      return { targets: [], ball, flag };
    },
    checkGoal(state) {
      const b = state.ball;
      const f = state.flag;
      const inside =
        !b.removed &&
        b.x > f.x - f.w / 2 &&
        b.x < f.x + f.w / 2 &&
        b.y > f.y - f.h / 2 &&
        b.y < f.y + f.h / 2;
      return { done: inside, progress: inside ? 1 : 0, total: 1 };
    },
  },
  {
    id: 'sandbox',
    name: '4 · Halaman Bebas',
    short: 'Halaman Bebas',
    goal: 'Tanpa target, tanpa batas — bangun apa saja, robohkan, bangun lagi. Halaman ini milikmu.',
    partsBudget: Infinity,
    build(world) {
      ground(world);
      sideWalls(world);
      // A few starter props to play with.
      addBox(world, { x: 640, y: 690, w: 120, h: 30, ...WOOD_DARK });
      addCircle(world, { x: 900, y: 680, r: 26, ...STEEL });
      addCircle(world, { x: 300, y: 680, r: 30, ...RUBBER });
      return { targets: [], ball: null, flag: null };
    },
    checkGoal() {
      return { done: false, progress: 0, total: 0 };
    },
  },
];

/** The starter parts the toolbar can spawn, with their build cost. */
export const TOOL_PARTS = {
  plank: { cost: 1, label: 'Balok' },
  crate: { cost: 1, label: 'Kotak' },
  ball: { cost: 2, label: 'Bola Baja' },
  wheel: { cost: 2, label: 'Roda' },
  rope: { cost: 1, label: 'Tali' },
};

export { WOOD, WOOD_DARK, STONE, TARGET, STEEL, RUBBER };
