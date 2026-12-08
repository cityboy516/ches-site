let map = [], ROWS, COLS, TOTAL_COINS, TOTAL_KEYS;
let currentLevel = 0;
let lives = 3;
let gameOver = false;
let enemies = [];
let deathTimer = 0;
let deathReason = 'YOU DIED'; // text shown during the death pause
const DEATH_PAUSE = 38;
let camX = 0, camY = 0;       // top-left of the visible window, in board pixels (0,0 unless the level scrolls)
let scrollDelay = 0;          // auto-scroll levels: frames left before the screen starts moving
let levelBonusLives = 0;      // bonus lives already given on this level (kept across auto-scroll restarts)
let flashText = '', flashTimer = 0; // short pop-up message, e.g. "+1 LIFE!"
let levelStats = { fireKills: 0, waterKills: 0 };

const player = {
  x: 46, y: 46,
  w: 28, h: 28,
  speed: 3,
  facing: 'right',
  air: 1,
  inWater: false,
  slide: null, // direction while sliding on ice, otherwise null
  portalLock: null, // portal tile we just arrived on — no teleport until we step off it
  hasTorch: false,
  lamps: 0,         // lamps being carried (dark levels)
  coins: 0,
  keys: 0,
  won: false,
};

function resetLevelStats() {
  levelStats = { fireKills: 0, waterKills: 0 };
}

function openExitTiles() {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (map[r][c] === 3) map[r][c] = 4;
}

// Coins needed to open the exit — all of them, unless the level sets a coinTarget (auto-scroll levels)
function coinsNeeded() {
  const target = levels[currentLevel].coinTarget;
  return target ? Math.min(target, TOTAL_COINS) : TOTAL_COINS;
}

function updateObjectiveStatus() {
  const el = document.getElementById('statusMsg');
  const need = coinsNeeded();
  const coinsLeft = Math.max(0, need - player.coins);
  if (coinsLeft === 0) {
    el.textContent = '✓ Exit unlocked — reach the door!' + bonusLifeHint();
    el.classList.add('unlocked');
  } else if (coinsLeft === need && need < TOTAL_COINS) {
    el.textContent = 'Grab ' + need + ' of the ' + TOTAL_COINS + ' coins to unlock the exit';
    el.classList.remove('unlocked');
  } else if (coinsLeft === TOTAL_COINS) {
    el.textContent = 'Find all ' + TOTAL_COINS + ' coins to unlock the exit';
    el.classList.remove('unlocked');
  } else {
    el.textContent = 'Exit locked — collect ' + coinsLeft + ' more coin' + (coinsLeft === 1 ? '' : 's') + '.';
    el.classList.remove('unlocked');
  }
}

// Bonus lives (levels with `bonusLives: { every, max }`): one life for every `every` coins beyond the target
function bonusLivesEarned() {
  const b = levels[currentLevel].bonusLives;
  if (!b) return 0;
  return Math.min(b.max, Math.max(0, Math.floor((player.coins - coinsNeeded()) / b.every)));
}

function bonusLifeHint() {
  const b = levels[currentLevel].bonusLives;
  if (!b || levelBonusLives >= b.max) return '';
  const nextAt = coinsNeeded() + (levelBonusLives + 1) * b.every;
  const left = nextAt - player.coins;
  return ' Bonus: ' + left + ' more coin' + (left === 1 ? '' : 's') + ' = +1 life (' + levelBonusLives + '/' + b.max + ')';
}

function awardBonusLives() {
  const earned = bonusLivesEarned();
  if (earned <= levelBonusLives) return;
  lives += earned - levelBonusLives;
  levelBonusLives = earned;
  document.getElementById('livesCount').textContent = lives;
  flashText = '+1 LIFE!';
  flashTimer = 90;
}

function tryUnlockExit() {
  if (player.coins >= coinsNeeded()) openExitTiles();
  updateObjectiveStatus();
}

function resetPlayerAir() {
  player.air = 1;
  player.inWater = false;
}

function resetEnemies(preserveDead) {
  const previousEnemies = enemies;
  enemies = (levels[currentLevel].enemies || []).map((e, i) => {
    const wasDead = preserveDead && previousEnemies[i] && previousEnemies[i].dead;
    return {
      ...e,
      pathIndex: 0,
      facing: e.facing || 'right',
      mode: 'patrol',
      air: 1,
      inWater: false,
      slide: null,
      dead: !!wasDead,
      deathTimer: wasDead ? ENEMY_DEATH_ANIM_FRAMES : 0,
      deathCause: wasDead ? previousEnemies[i].deathCause : null,
      deathFallDir: wasDead ? previousEnemies[i].deathFallDir : 1,
    };
  });
}

function countTiles(val) {
  let total = 0;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (map[r][c] === val) total++;
  return total;
}

// restart = true when an auto-scroll level starts again after a death (bonus lives already given stay given)
function loadLevel(n, restart) {
  currentLevel = n;
  if (!restart) levelBonusLives = 0;
  flashTimer = 0;
  deathTimer = 0;
  // Deep-copy map so collected coins / opened exits don't persist across respawns
  map = levels[n].map.map(row => [...row]);
  ROWS = map.length;
  COLS = map[0].length;
  // Bigger levels get a bigger canvas; scaleCanvas() then shrinks it to fit the screen.
  // Scrolling levels (camera / autoScroll) keep an 800x600 window instead and the camera moves over the board.
  const scrolling = !!(levels[n].camera || levels[n].autoScroll);
  const viewW = scrolling ? Math.min(COLS * T, VIEW_MAX_W) : COLS * T;
  const viewH = scrolling ? Math.min(ROWS * T, VIEW_MAX_H) : ROWS * T;
  if (canvas.width !== viewW || canvas.height !== viewH) {
    canvas.width = viewW;
    canvas.height = viewH;
    if (typeof scaleCanvas === 'function') scaleCanvas();
  }
  buildPortals();
  TOTAL_COINS = levels[n].totalCoins;
  TOTAL_KEYS = countTiles(6);
  resetLevelStats();

  // Reset player
  player.x = levels[n].playerStart.x;
  player.y = levels[n].playerStart.y;
  player.coins = 0;
  player.keys = 0;
  player.hasTorch = false;
  player.lamps = 0;
  player.won = false;
  player.facing = 'right';
  player.slide = null;
  player.portalLock = null;
  resetPlayerAir();

  // Reset enemies — shallow spread is safe: path array is read-only, only runtime fields change
  resetEnemies(false);

  // Update HUD
  document.getElementById('levelTitle').textContent = 'LEVEL ' + (n + 1) + ' — ' + levels[n].name;
  document.getElementById('coinCount').textContent = '0';
  document.getElementById('coinTotal').textContent = coinsNeeded();
  document.getElementById('livesCount').textContent = lives;
  document.getElementById('keyCount').textContent = '0';
  document.getElementById('keyTotal').textContent = TOTAL_KEYS;
  document.getElementById('keyHud').style.display = TOTAL_KEYS > 0 ? '' : 'none';
  document.getElementById('torchHud').style.display = countTiles(TILE_TORCH) > 0 ? '' : 'none';
  document.getElementById('torchState').textContent = 'no';
  const hasLamps = countTiles(TILE_LAMP) > 0;
  document.getElementById('lampHud').style.display = hasLamps ? '' : 'none';
  document.getElementById('lampCount').textContent = '0';
  document.getElementById('btn-action').style.visibility = hasLamps ? 'visible' : 'hidden';
  document.getElementById('hint').textContent = 'Arrow keys' + (hasLamps ? ' · Space puts down / picks up a lamp' : '') + ' · optional touch controls · M mutes music';
  resetCamera();
  tryUnlockExit();

  // Hide overlays
  document.getElementById('winOverlay').classList.remove('active');
  document.getElementById('gameOverOverlay').classList.remove('active');

  gameOver = false;
}

function respawnPlayer(n) {
  deathTimer = 0;

  // Auto-scroll levels can't be resumed half-way (coins have scrolled away) — start the level again
  if (levels[n].autoScroll) {
    loadLevel(n, true);
    return;
  }

  // Preserve map state (collected coins, opened exits, opened gates) and player.coins/keys
  player.x = levels[n].playerStart.x;
  player.y = levels[n].playerStart.y;
  player.won = false;
  player.facing = 'right';
  player.slide = null;
  player.portalLock = null;
  resetPlayerAir();

  // Reset living enemies to start; killed enemies stay gone, like collected coins.
  resetEnemies(true);

  // Update HUD lives only — coins and keys are unchanged
  document.getElementById('livesCount').textContent = lives;
  resetCamera();
  tryUnlockExit();

  // Hide overlays
  document.getElementById('winOverlay').classList.remove('active');
  document.getElementById('gameOverOverlay').classList.remove('active');

  gameOver = false;
}
