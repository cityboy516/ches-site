const keys = {};
// Space = lamp (dark levels). Only swallowed while playing, so Space still presses overlay buttons.
window.addEventListener('keydown', e => {
  if (e.key !== ' ' || player.won || gameOver) return;
  e.preventDefault();
  if (!e.repeat) useLamp();
});
const ARROW_DIRS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
let lastArrow = null; // most recently pressed arrow — decides the slide direction on ice
window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    if (!keys[e.key]) lastArrow = e.key;
  }
  keys[e.key] = true;
});

// The direction the player is asking for: newest held arrow first, then any held arrow
function heldDirection() {
  if (lastArrow && keys[lastArrow]) return ARROW_DIRS[lastArrow];
  for (const k in ARROW_DIRS) if (keys[k]) return ARROW_DIRS[k];
  return null;
}
window.addEventListener('keyup', e => { delete keys[e.key]; });

// D-pad touch + click controls
function bindBtn(id, key) {
  const btn = document.getElementById(id);
  const press   = e => { e.preventDefault(); keys[key] = true; lastArrow = key; btn.classList.add('pressed'); };
  const release = e => { e.preventDefault(); delete keys[key]; btn.classList.remove('pressed'); };
  btn.addEventListener('touchstart',  press,   { passive: false });
  btn.addEventListener('touchend',    release, { passive: false });
  btn.addEventListener('touchcancel', release, { passive: false });
  btn.addEventListener('mousedown',   press);
  btn.addEventListener('mouseup',     release);
  btn.addEventListener('mouseleave',  release);
}
bindBtn('btn-up',    'ArrowUp');
bindBtn('btn-down',  'ArrowDown');
bindBtn('btn-left',  'ArrowLeft');
bindBtn('btn-right', 'ArrowRight');

// Centre d-pad button = lamp (only shown on levels with lamps)
const actionBtn = document.getElementById('btn-action');
const pressAction = e => { e.preventDefault(); useLamp(); actionBtn.classList.add('pressed'); };
const releaseAction = e => { e.preventDefault(); actionBtn.classList.remove('pressed'); };
actionBtn.addEventListener('touchstart', pressAction, { passive: false });
actionBtn.addEventListener('touchend', releaseAction, { passive: false });
actionBtn.addEventListener('mousedown', pressAction);
actionBtn.addEventListener('mouseup', releaseAction);
actionBtn.addEventListener('mouseleave', releaseAction);

function releaseDpadKeys() {
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) delete keys[key];
  for (const id of ['btn-up', 'btn-down', 'btn-left', 'btn-right']) {
    document.getElementById(id).classList.remove('pressed');
  }
}

// ============================================================
// DEV MODE — type DEV_CODE during play to enable level-skip keys.
const DEV_CODE = 'debug';
let devBuffer = '';
let devModeEnabled = false;
window.addEventListener('keydown', e => {
  if (!devModeEnabled && e.key.length === 1) {
    devBuffer = (devBuffer + e.key.toLowerCase()).slice(-DEV_CODE.length);
    if (devBuffer === DEV_CODE) devModeEnabled = true;
  }
  if (!devModeEnabled) return;
  if (e.key === 'n' || e.key === 'N') {
    player.won = false; gameOver = false;
    loadLevel(Math.min(currentLevel + 1, levels.length - 1));
  }
  if (e.key === 'b' || e.key === 'B') {
    player.won = false; gameOver = false;
    loadLevel(Math.max(currentLevel - 1, 0));
  }
  if (e.key === '+' || e.key === '=') {
    lives++;
    document.getElementById('livesCount').textContent = lives;
  }
  if (e.key === 'c' || e.key === 'C') {
    devCelebrate();
  }
  if (e.key === '-' || e.key === '_') {
    lives = Math.max(0, lives - 1);
    document.getElementById('livesCount').textContent = lives;
  }
});
// ============================================================
