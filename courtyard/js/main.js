// Scale canvas to fit smaller screens while keeping internal resolution
const controlsPanel = document.getElementById('controlsPanel');
const controlsToggle = document.getElementById('controlsToggle');
const dpad = document.getElementById('dpad');
let controlsVisible = false;

function viewportSize() {
  const vv = window.visualViewport;
  return {
    w: vv ? vv.width : window.innerWidth,
    h: vv ? vv.height : window.innerHeight,
  };
}

function shouldPlaceControlsSide() {
  const { w, h } = viewportSize();
  return w > h * 1.1 && w >= 520;
}

function applyControlsLayout() {
  const side = shouldPlaceControlsSide();
  document.body.classList.toggle('controls-side', side);
  document.body.classList.toggle('controls-stack', !side);
  document.body.classList.toggle('controls-visible', controlsVisible);
  dpad.hidden = !controlsVisible && !side;
  dpad.setAttribute('aria-hidden', controlsVisible ? 'false' : 'true');
  controlsToggle.setAttribute('aria-expanded', controlsVisible ? 'true' : 'false');
  controlsToggle.textContent = controlsVisible ? 'Hide Controls' : 'Controls';
}

function scaleCanvas() {
  applyControlsLayout();
  const { w, h } = viewportSize();
  const sideControls = document.body.classList.contains('controls-side');
  const stackedControls = !sideControls;
  const sideControlsWidth = sideControls ? controlsPanel.offsetWidth + 14 : 0;
  const maxW = Math.min(canvas.width, w - sideControlsWidth - 12);
  const verticalChrome = [
    document.getElementById('levelTitle'),
    document.getElementById('hud'),
    document.getElementById('hint'),
    document.getElementById('back'),
    document.getElementById('build'),
  ].reduce((total, el) => total + (el ? el.offsetHeight : 0), 0);
  const controlsHeight = stackedControls ? controlsPanel.offsetHeight + 10 : 0;
  const maxH = Math.min(canvas.height, h - verticalChrome - controlsHeight - 46);
  const scale = Math.max(0.3, Math.min(maxW / canvas.width, maxH / canvas.height));
  canvas.style.width  = Math.round(canvas.width * scale) + 'px';
  canvas.style.height = Math.round(canvas.height * scale) + 'px';
}
window.addEventListener('resize', scaleCanvas);
window.addEventListener('orientationchange', () => {
  setTimeout(scaleCanvas, 80);
  setTimeout(scaleCanvas, 300);
});
if (window.visualViewport) window.visualViewport.addEventListener('resize', scaleCanvas);
controlsToggle.addEventListener('click', () => {
  controlsVisible = !controlsVisible;
  if (!controlsVisible) releaseDpadKeys();
  scaleCanvas();
});
scaleCanvas();

// Overlay button handlers
document.getElementById('nextBtn').addEventListener('click', () => {
  stopCelebration();
  player.won = false;
  if (currentLevel + 1 < levels.length) {
    loadLevel(currentLevel + 1);
  } else {
    // All levels complete — reset to start
    lives = 3;
    loadLevel(0);
  }
});

document.getElementById('restartBtn').addEventListener('click', () => {
  lives = 3;
  loadLevel(0);
});

let lastTime = 0;
function loop(timestamp) {
  // dt: how many 60fps-frames worth of time passed (1.0 = perfect 60fps, 2.0 = 30fps, etc.)
  // Capped at 3 to prevent teleporting through walls if the tab was backgrounded
  const dt = lastTime ? Math.min((timestamp - lastTime) / (1000 / 60), 3) : 1;
  lastTime = timestamp;
  tick++;
  update(dt);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-Math.round(camX), -Math.round(camY)); // scrolling levels: draw the part of the board in view
  drawMap();
  drawEnemies(); // enemies render below player
  drawPlayer();  // player always on top
  ctx.restore();
  drawDarkness();   // dark levels only
  drawScrollEdge(); // auto-scroll levels only
  if (flashTimer > 0) { // pop-up message (e.g. bonus life)
    flashTimer -= dt;
    ctx.save();
    ctx.globalAlpha = Math.min(1, flashTimer / 30);
    ctx.font = 'bold 34px Courier New';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0b3d1f';
    ctx.fillText(flashText, canvas.width / 2 + 2, 92 - (90 - flashTimer) * 0.4 + 2);
    ctx.fillStyle = '#2ecc71';
    ctx.fillText(flashText, canvas.width / 2, 92 - (90 - flashTimer) * 0.4);
    ctx.restore();
  }
  if (deathTimer > 0) {
    const alpha = 0.16 + 0.18 * (deathTimer / DEATH_PAUSE);
    ctx.fillStyle = `rgba(231,76,60,${alpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffd6d1';
    ctx.font = 'bold 28px Courier New';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(deathReason, canvas.width / 2, canvas.height / 2);
  }
  // Dim canvas when paused (overlay showing)
  // Whole game finished: fireworks/confetti/dancing instead of the dim
  if (celebrating) {
    updateCelebration(dt);
    drawCelebration();
  } else if (player.won || gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(loop);
}

const _preview = localStorage.getItem('courtyard_preview');
if (_preview) {
  try {
    levels.push(JSON.parse(_preview));
    localStorage.removeItem('courtyard_preview');
    loadLevel(levels.length - 1);
  } catch { loadLevel(0); }
} else {
  loadLevel(0);
}
loop();
