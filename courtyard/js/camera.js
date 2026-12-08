// Camera — which part of the board is on screen.
// Normal levels: the canvas is the whole board, so the camera never moves.
// `camera: true` levels: an 800x600 window that follows the player once they get near a side.
// `autoScroll: { speed, speedEnd }` levels: the window moves right by itself. Anything left behind
// is pushed along; if a wall is in the way the player is squished. Coins that scroll off are gone.

function maxCamX() { return Math.max(0, COLS * T - canvas.width); }
function maxCamY() { return Math.max(0, ROWS * T - canvas.height); }

function followPlayer() {
  const px = player.x + player.w / 2, py = player.y + player.h / 2;
  if (px - camX < CAM_MARGIN_X) camX = px - CAM_MARGIN_X;
  if (camX + canvas.width - px < CAM_MARGIN_X) camX = px + CAM_MARGIN_X - canvas.width;
  if (py - camY < CAM_MARGIN_Y) camY = py - CAM_MARGIN_Y;
  if (camY + canvas.height - py < CAM_MARGIN_Y) camY = py + CAM_MARGIN_Y - canvas.height;
  camX = Math.max(0, Math.min(maxCamX(), camX));
  camY = Math.max(0, Math.min(maxCamY(), camY));
}

// Called on level load and respawn
function resetCamera() {
  camX = 0;
  camY = 0;
  scrollDelay = levels[currentLevel].autoScroll ? SCROLL_START_DELAY : 0;
  if (!levels[currentLevel].autoScroll) followPlayer();
}

// Current auto-scroll speed — eases from `speed` up to `speedEnd` across the level
function scrollSpeed() {
  const s = levels[currentLevel].autoScroll;
  const end = s.speedEnd ?? s.speed;
  const progress = maxCamX() ? camX / maxCamX() : 1;
  return s.speed + (end - s.speed) * progress;
}

// Coins still on the board that haven't scrolled off the left edge
function coinsStillReachable() {
  let n = 0;
  const firstCol = Math.floor(camX / T);
  for (let r = 0; r < ROWS; r++)
    for (let c = Math.max(0, firstCol); c < COLS; c++)
      if (tileMatches(map[r][c], 2)) n++;
  return n;
}

// Moves the camera for this frame. Returns false if the player died.
function updateCamera(dt) {
  if (!levels[currentLevel].autoScroll) {
    followPlayer();
    return true;
  }

  if (scrollDelay > 0) {
    scrollDelay -= dt;
  } else {
    camX = Math.min(maxCamX(), camX + scrollSpeed() * dt);
  }

  // The left edge pushes the player along — straight into a wall means squished
  if (player.x < camX) {
    if (hitsWall(camX, player.y, player.w, player.h)) {
      killPlayer('SQUISHED!');
      return false;
    }
    player.x = camX;
    if (player.slide === 'left') player.slide = null; // the moving edge stops a slide like a wall would
  }
  // Can't run off the right-hand side of the screen
  const rightLimit = camX + canvas.width - player.w;
  if (player.x > rightLimit) {
    player.x = rightLimit;
    if (player.slide === 'right') player.slide = null;
  }

  // Too many coins have scrolled away — the exit can never open now
  if (player.coins < coinsNeeded() && player.coins + coinsStillReachable() < coinsNeeded()) {
    killPlayer('TOO FEW COINS');
    return false;
  }
  return true;
}

// Crumbling-wall effect along the left edge of an auto-scroll level (drawn in screen space)
function drawScrollEdge() {
  if (!levels[currentLevel].autoScroll) return;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, 46, 0);
  grad.addColorStop(0, 'rgba(231,76,60,0.55)');
  grad.addColorStop(1, 'rgba(231,76,60,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 46, h);
  // jagged rock face, shifting as it grinds forward
  ctx.fillStyle = '#120a0a';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let y = 0; y <= h; y += 20) {
    const jag = 8 + 6 * Math.sin(y * 0.11 + camX * 0.15) + 4 * Math.sin(y * 0.37 - camX * 0.07);
    ctx.lineTo(jag, y);
  }
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  // falling debris
  ctx.fillStyle = '#6b4a3a';
  for (let i = 0; i < 9; i++) {
    const y = (tick * (2 + (i % 3)) + i * 97) % h;
    ctx.fillRect(10 + ((i * 13) % 20), y, 4, 4);
  }

  if (scrollDelay > 0 && !player.won && deathTimer <= 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, h / 2 - 40, canvas.width, 80);
    ctx.fillStyle = '#f0b429';
    ctx.font = 'bold 30px Courier New';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GET READY — KEEP MOVING →', canvas.width / 2, h / 2);
  }
}
