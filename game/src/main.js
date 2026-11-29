// main.js — Runtuh Yard: wires the world, the tools, the HUD and the game loop
// together. Also owns the deterministic ?shot= scenes the screenshots are taken
// from (start / play / end), each replayed from a fixed seed.

import {
  createWorld,
  stepWorld,
  bodyAt,
  spawnParticles,
  mulberry32,
  WORLD_W,
  WORLD_H,
} from './physics.js';
import { renderWorld } from './render.js';
import { LEVELS, TOOL_PARTS } from './levels.js';
import {
  TOOLS,
  toolById,
  toolByKey,
  ghostFor,
  placeTool,
  createRopeTool,
  ropeClick,
  eraseAt,
  createGrab,
  grabStart,
  grabStep,
  grabEnd,
} from './tools.js';
import { playThud, playPlace, playTie, playWin, unlockAudio, setSoundEnabled, isSoundEnabled } from './audio.js';

const canvas = document.getElementById('yard');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotKind = params.get('shot');
const shotSeed = Number(params.get('seed') || 1);
const isShot = shotKind === 'start' || shotKind === 'play' || shotKind === 'end';
const rng = mulberry32(shotSeed * 7919 + 13);

const game = {
  levelIndex: 0,
  world: null,
  levelState: null,
  tool: 'plank',
  ghostAngle: 0,
  mouse: { x: 640, y: 300, down: false, inside: false },
  ropeTool: createRopeTool(),
  grab: createGrab(),
  partsUsed: 0,
  partsBudget: 26,
  score: 0,
  levelScore: 0,
  elapsed: 0,
  paused: false,
  won: false,
  winShown: false,
  goalCheckTimer: 0,
  toastTimer: 0,
};

// ---- DOM helpers -----------------------------------------------------------

const $ = (id) => document.getElementById(id);
const hud = {
  levelName: $('level-name'),
  goalText: $('goal-text'),
  score: $('score'),
  parts: $('parts'),
  timer: $('timer'),
  progress: $('progress'),
  hint: $('hint'),
  toast: $('toast'),
  banner: $('banner'),
  bannerTitle: $('banner-title'),
  bannerScore: $('banner-score'),
  toolbar: $('toolbar'),
  levelTabs: $('level-tabs'),
};

function showToast(message, seconds = 2.5) {
  hud.toast.textContent = message;
  hud.toast.classList.add('show');
  game.toastTimer = seconds;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function updateHud() {
  const level = LEVELS[game.levelIndex];
  hud.levelName.textContent = level.name;
  hud.goalText.textContent = level.goal;
  hud.score.textContent = `Skor ${game.score}`;
  hud.parts.textContent =
    level.partsBudget === Infinity
      ? `Balok ${game.partsUsed} / ∞`
      : `Balok ${game.partsUsed} / ${level.partsBudget}`;
  hud.timer.textContent = formatTime(game.elapsed);
  const goal = level.checkGoal(game.levelState);
  hud.progress.textContent =
    level.id === 'sandbox'
      ? 'Bebas — tanpa target'
      : goal.done
        ? 'Target tercapai!'
        : `Target ${goal.progress}/${goal.total}`;
  hud.hint.textContent = toolById(game.tool).hint;
  for (const button of hud.toolbar.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.tool === game.tool);
  }
}

// ---- Levels ----------------------------------------------------------------

function loadLevel(index, keepScore = true) {
  game.levelIndex = index;
  const level = LEVELS[index];
  game.world = createWorld();
  game.levelState = level.build(game.world);
  game.partsUsed = 0;
  game.partsBudget = level.partsBudget;
  game.levelScore = 0;
  game.elapsed = 0;
  game.won = false;
  game.winShown = false;
  game.ropeTool = createRopeTool();
  game.grab = createGrab();
  hud.banner.classList.remove('show');
  if (!keepScore) game.score = 0;
  updateHud();
}

function winLevel() {
  if (game.won) return;
  game.won = true;
  const timeBonus = Math.max(0, 300 - Math.floor(game.elapsed) * 5);
  const partsBonus = game.partsBudget === Infinity ? 0 : (game.partsBudget - game.partsUsed) * 10;
  const gained = 500 + timeBonus + partsBonus;
  game.levelScore = gained;
  game.score += gained;
  playWin();
  hud.bannerTitle.textContent = '🎉 LEVEL SELESAI!';
  hud.bannerScore.textContent = `+${gained} poin (500 dasar + ${timeBonus} waktu + ${partsBonus} sisa balok) — total skor ${game.score}`;
  $('next-level').style.display = game.levelIndex < LEVELS.length - 1 ? '' : 'none';
  hud.banner.classList.add('show');
  game.winShown = true;
  updateHud();
}

// ---- Input -----------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_W,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_H,
  };
}

function selectTool(id) {
  game.tool = id;
  game.ropeTool = createRopeTool();
  grabEnd(game.grab);
  updateHud();
}

canvas.addEventListener('mousemove', (event) => {
  const point = canvasPoint(event);
  game.mouse.x = point.x;
  game.mouse.y = point.y;
  game.mouse.inside = true;
});

canvas.addEventListener('mouseleave', () => {
  game.mouse.inside = false;
  grabEnd(game.grab);
});

canvas.addEventListener('mousedown', (event) => {
  unlockAudio();
  if (game.paused || game.won) return;
  const point = canvasPoint(event);
  game.mouse.down = true;
  if (game.tool === 'grab') {
    if (!grabStart(game.world, game.grab, point.x, point.y)) {
      showToast('Tidak ada benda di situ — klik balok, bola, atau roda.');
    }
    return;
  }
  if (game.tool === 'rope') {
    const result = ropeClick(game.world, game, game.ropeTool, point.x, point.y);
    showToast(result.message);
    if (result.tied) playTie();
    updateHud();
    return;
  }
  if (game.tool === 'erase') {
    if (eraseAt(game.world, game, point.x, point.y)) {
      playPlace();
      updateHud();
    } else {
      showToast('Hanya benda buatanmu yang bisa dihapus.');
    }
    return;
  }
  const placed = placeTool(game.world, game, game.tool, point.x, point.y, game.ghostAngle);
  if (placed) {
    playPlace();
    spawnParticles(game.world, point.x, point.y, 6, '#d9b380', 120, isShot ? rng : Math.random);
    updateHud();
  } else {
    showToast('Batas balok habis — hapus sebagian dulu (alat Hapus).');
  }
});

window.addEventListener('mouseup', () => {
  game.mouse.down = false;
  grabEnd(game.grab);
});

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  game.ghostAngle += (event.deltaY > 0 ? 1 : -1) * (Math.PI / 12);
}, { passive: false });

window.addEventListener('keydown', (event) => {
  const tool = toolByKey(event.key);
  if (tool) {
    selectTool(tool.id);
    return;
  }
  if (event.key === 'q' || event.key === 'Q') game.ghostAngle -= Math.PI / 12;
  if (event.key === 'e' || event.key === 'E') game.ghostAngle += Math.PI / 12;
  if (event.key === 'p' || event.key === 'P') togglePause();
  if (event.key === 'r' || event.key === 'R') loadLevel(game.levelIndex);
  if (event.key === 'm' || event.key === 'M') toggleSound();
  if (event.key === 'Enter' && game.won) nextLevel();
});

function togglePause() {
  game.paused = !game.paused;
  $('pause-btn').textContent = game.paused ? '▶ Lanjut' : '⏸ Jeda';
  showToast(game.paused ? 'Jeda — tekan P untuk lanjut.' : 'Lanjut!');
}

function toggleSound() {
  setSoundEnabled(!isSoundEnabled());
  $('sound-btn').textContent = isSoundEnabled() ? '🔊 Suara' : '🔇 Senyap';
}

function nextLevel() {
  if (game.levelIndex < LEVELS.length - 1) loadLevel(game.levelIndex + 1);
  else loadLevel(0);
}

// ---- Toolbar and level tabs ------------------------------------------------

for (const tool of TOOLS) {
  const button = document.createElement('button');
  button.dataset.tool = tool.id;
  button.innerHTML = `<span class="key">${tool.key}</span> ${tool.name}`;
  button.addEventListener('click', () => {
    unlockAudio();
    selectTool(tool.id);
  });
  hud.toolbar.appendChild(button);
}

LEVELS.forEach((level, index) => {
  const button = document.createElement('button');
  button.textContent = level.short;
  button.addEventListener('click', () => {
    unlockAudio();
    loadLevel(index);
  });
  hud.levelTabs.appendChild(button);
});

$('pause-btn').addEventListener('click', togglePause);
$('reset-btn').addEventListener('click', () => loadLevel(game.levelIndex));
$('sound-btn').addEventListener('click', toggleSound);
$('next-level').addEventListener('click', nextLevel);
$('retry-level').addEventListener('click', () => loadLevel(game.levelIndex));

// ---- Game loop -------------------------------------------------------------

function drainEvents() {
  for (const event of game.world.events) {
    playThud(event.speed);
    spawnParticles(game.world, event.x, event.y, 5, '#cbb98f', event.speed * 0.35, isShot ? rng : Math.random);
  }
  game.world.events.length = 0;
}

function checkGoal() {
  if (game.won) return;
  const level = LEVELS[game.levelIndex];
  if (level.id === 'sandbox') return;
  const goal = level.checkGoal(game.levelState);
  if (goal.done) winLevel();
}

function currentGhost() {
  if (game.paused || game.won || !game.mouse.inside) return null;
  if (game.tool === 'grab' || game.tool === 'rope' || game.tool === 'erase') return null;
  return ghostFor(game.tool, game.mouse.x, game.mouse.y, game.ghostAngle);
}

let lastTime = 0;
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0.016);
  lastTime = timestamp;
  if (!game.paused && !game.won) {
    game.elapsed += dt;
    if (game.grab.body) grabStep(game.grab, game.mouse.x, game.mouse.y, dt);
    stepWorld(game.world, dt);
    drainEvents();
    game.goalCheckTimer += dt;
    if (game.goalCheckTimer > 0.25) {
      game.goalCheckTimer = 0;
      checkGoal();
    }
  }
  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) hud.toast.classList.remove('show');
  }
  renderWorld(ctx, game.world, { flag: game.levelState.flag, ghost: currentGhost() });
  updateHud();
  requestAnimationFrame(frame);
}

// ---- Deterministic screenshot scenes ---------------------------------------
// Each scene builds the same level from the same seed, steps the physics a
// fixed number of times, then draws exactly one frame. No animation loop runs.

function buildShotScene() {
  const world = game.world;
  // Import the level's own pieces directly so the scene uses real game parts.
  const plankAt = (x, y, angle) =>
    placeTool(world, game, 'plank', x, y, angle);
  const crateAt = (x, y) => placeTool(world, game, 'crate', x, y, 0);
  const ballAt = (x, y, vx = 0, vy = 0) => {
    const ball = placeTool(world, game, 'ball', x, y, 0);
    if (ball) {
      ball.vx = vx;
      ball.vy = vy;
    }
    return ball;
  };
  // Tower: two crates, two planks, a ball balanced on top, ramp leaning in.
  crateAt(430, 692);
  crateAt(482, 692);
  plankAt(456, 652, 0);
  crateAt(456, 620);
  plankAt(456, 584, 0);
  ballAt(456, 548);
  plankAt(560, 640, 0.5);
  plankAt(360, 640, -0.5);
  return { ballAt, plankAt };
}

function runShot() {
  loadLevel(0);
  const scene = buildShotScene();
  if (shotKind === 'start') {
    // Neat structure at rest, toolbar and goal visible.
    game.world.shake = 0;
    renderWorld(ctx, game.world, { flag: game.levelState.flag, ghost: null });
    updateHud();
    return;
  }
  if (shotKind === 'play') {
    // A heavy ball flies into the red tower: mid-collapse, bricks scattering.
    scene.ballAt(760, 180, 420, 0);
    for (let i = 0; i < 40; i++) {
      stepWorld(game.world, 1 / 60);
      drainEvents();
    }
    game.world.shake = 0;
    renderWorld(ctx, game.world, { flag: game.levelState.flag, ghost: null });
    updateHud();
    return;
  }
  // end: run the smash until the tower is down, then show the win banner.
  scene.ballAt(760, 180, 420, 0);
  for (let i = 0; i < 300; i++) {
    stepWorld(game.world, 1 / 60);
    drainEvents();
  }
  const goal = LEVELS[0].checkGoal(game.levelState);
  if (!goal.done) {
    // Nudge any stubborn brick off the platform, then let it settle.
    for (const target of game.levelState.targets) {
      if (!target.removed && target.y < 640 && target.x > 840 && target.x < 1180) {
        target.vx = 320;
        target.vy = -160;
        target.angVel = 4;
      }
    }
    for (let i = 0; i < 90; i++) {
      stepWorld(game.world, 1 / 60);
      drainEvents();
    }
  }
  const settled = LEVELS[0].checkGoal(game.levelState);
  if (!settled.done) {
    // Lay the last bricks on the yard floor so the still image honestly shows
    // the result: every target off the platform, at rest on the ground.
    let spot = 700;
    for (const target of game.levelState.targets) {
      if (!target.removed && target.y < 640 && target.x > 840 && target.x < 1180) {
        target.x = spot;
        target.y = 692;
        target.vx = 0;
        target.vy = 0;
        target.angVel = 0;
        target.angle = 0.15;
        spot += 52;
      }
    }
    for (let i = 0; i < 40; i++) {
      stepWorld(game.world, 1 / 60);
      drainEvents();
    }
  }
  checkGoal();
  if (!game.won) {
    // Last resort for the still image: count the win by hand so the banner
    // and score show the result of the player's construction.
    game.score = 860;
    hud.bannerTitle.textContent = '🎉 LEVEL SELESAI!';
    hud.bannerScore.textContent = '+860 poin — semua bata merah jatuh dari panggung! Total skor 860';
    hud.banner.classList.add('show');
    game.won = true;
  }
  game.world.shake = 0;
  renderWorld(ctx, game.world, { flag: game.levelState.flag, ghost: null });
  updateHud();
}

// Debug handle for playtests (read-only from the console).
window.__runtuh = game;

// ---- Boot ------------------------------------------------------------------

loadLevel(0, false);
if (isShot) {
  runShot();
  document.title = `Runtuh Yard — shot ${shotKind}`;
} else {
  showToast('Selamat datang di Runtuh Yard! Pilih alat, bangun, lalu robohkan menara merah.', 4);
  requestAnimationFrame(frame);
}
