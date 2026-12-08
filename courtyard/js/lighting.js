// Darkness — levels with `dark: true`.
// You only see a small circle around yourself (stopped by walls) — once you walk away, it's dark again.
// Torch (tile 13): a long beam the way you face — but shining it on a watcher alerts it.
// Lamps (tile 14): walk over one to pick it up, press Space to put it down where you stand; a placed lamp
// (tile 15) lights its area for good. Space on a placed lamp picks it back up.
// Guards carry lanterns (you can always see them and a watcher's lit vision cone); fire glows;
// coins, the torch and lamps glint faintly through the dark so you know where you're heading, not how.

let shadeCanvas = null, shadeCtx = null;

const FACE_ANGLE = { right: 0, left: Math.PI, up: -Math.PI / 2, down: Math.PI / 2 };

function isDarkLevel() {
  return !!levels[currentLevel].dark;
}

// Is a living watcher caught in the player's torch beam?
function torchShinesOn(e) {
  if (!isDarkLevel() || !player.hasTorch || e.dead) return false;
  const px = player.x + player.w / 2, py = player.y + player.h / 2;
  const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
  const dx = ex - px, dy = ey - py;
  if (Math.hypot(dx, dy) > TORCH_RANGE) return false;
  let diff = Math.abs(Math.atan2(dy, dx) - FACE_ANGLE[player.facing]);
  if (diff > Math.PI) diff = 2 * Math.PI - diff;
  if (diff > TORCH_HALF_ANGLE) return false;
  return hasLineOfSight(px, py, ex, ey);
}

// ── Lamps ────────────────────────────────────────────────────────────────────
function updateLampHud() {
  document.getElementById('lampCount').textContent = player.lamps;
}

// Space: put a lamp down on the tile you're standing on, or pick up the placed lamp you're standing on
function useLamp() {
  if (player.won || gameOver || deathTimer > 0) return;
  const { r, c } = centreTile(player);
  if (map[r][c] === TILE_LAMP_LIT) {
    map[r][c] = 0;
    player.lamps++;
  } else if (player.lamps > 0 && map[r][c] === 0) {
    map[r][c] = TILE_LAMP_LIT;
    player.lamps--;
  }
  updateLampHud();
}

// Lamp tile — an unlit lantern lying on the floor, or a lit one you've placed
function drawLampTile(x, y, lit) {
  const cx = x + T / 2, cy = y + T / 2;
  ctx.save();
  if (lit) {
    const glow = 0.75 + 0.25 * Math.sin(tick * 0.1 + x * 0.05);
    ctx.shadowColor = '#ffcf6b';
    ctx.shadowBlur = 22 * glow;
  }
  ctx.strokeStyle = '#8a7a55';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy - 11, 4, Math.PI, 0); ctx.stroke(); // handle
  ctx.fillStyle = '#3d3a33';
  ctx.fillRect(cx - 7, cy - 8, 14, 3);  // cap
  ctx.fillRect(cx - 8, cy + 9, 16, 3);  // base
  ctx.fillStyle = lit ? '#ffd27a' : '#4b4a52';
  roundRect(cx - 6, cy - 5, 12, 14, 3);
  ctx.fill();
  if (lit) {
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.ellipse(cx, cy + 3, 2.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ── Drawing the dark ─────────────────────────────────────────────────────────
// Cuts a soft-edged hole in the shade: polygon `pts` lit from (cx, cy) out to `radius`
function cutLight(pts, cx, cy, radius, strength) {
  const g = shadeCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, `rgba(0,0,0,${strength})`);
  g.addColorStop(0.55, `rgba(0,0,0,${strength})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  shadeCtx.fillStyle = g;
  shadeCtx.beginPath();
  shadeCtx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shadeCtx.lineTo(pts[i][0], pts[i][1]);
  shadeCtx.closePath();
  shadeCtx.fill();
}

// core: fraction of the radius that stays at full strength before fading
function cutGlow(cx, cy, radius, strength, core = 0) {
  const g = shadeCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, `rgba(0,0,0,${strength})`);
  if (core) g.addColorStop(core, `rgba(0,0,0,${strength})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  shadeCtx.fillStyle = g;
  shadeCtx.beginPath();
  shadeCtx.arc(cx, cy, radius, 0, Math.PI * 2);
  shadeCtx.fill();
}

// Drawn after the board, in screen space
function drawDarkness() {
  if (!isDarkLevel()) return;
  if (!shadeCanvas) {
    shadeCanvas = document.createElement('canvas');
    shadeCtx = shadeCanvas.getContext('2d');
  }
  if (shadeCanvas.width !== canvas.width || shadeCanvas.height !== canvas.height) {
    shadeCanvas.width = canvas.width;
    shadeCanvas.height = canvas.height;
  }

  shadeCtx.globalCompositeOperation = 'source-over';
  shadeCtx.clearRect(0, 0, shadeCanvas.width, shadeCanvas.height);
  shadeCtx.fillStyle = 'rgba(3,3,10,0.97)';
  shadeCtx.fillRect(0, 0, shadeCanvas.width, shadeCanvas.height);
  shadeCtx.globalCompositeOperation = 'destination-out';
  shadeCtx.save();
  shadeCtx.translate(-Math.round(camX), -Math.round(camY));

  // Your own light — a small circle that stops at walls (reaching just into their faces),
  // plus a glow on yourself so you're never half in shadow when hugging a wall
  const px = player.x + player.w / 2, py = player.y + player.h / 2;
  if (deathTimer <= 0) {
    cutLight(castConePolygon(px, py, 0, LIGHT_RADIUS, Math.PI, 120, 12), px, py, LIGHT_RADIUS, 1);
    cutGlow(px, py, 30, 1, 0.75); // full light out to ~22px — covers the whole 28px body
    if (player.hasTorch) {
      const beam = castConePolygon(px, py, FACE_ANGLE[player.facing], TORCH_RANGE, TORCH_HALF_ANGLE, 40, 8);
      cutLight(beam, px, py, TORCH_RANGE, 0.92);
    }
  }

  // Guards' lanterns, and the lit vision cone of watchers
  for (const e of enemies) {
    if (e.dead) continue;
    const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
    cutGlow(ex, ey, 34, 0.95);
    if (e.chaseSpeed !== undefined) {
      const cone = castConePolygon(ex, ey, FACE_ANGLE[e.facing], CONE_RANGE, CONE_HALF_ANGLE);
      cutLight(cone, ex, ey, CONE_RANGE, 0.6);
    }
  }

  // Placed lamps (looked for a little beyond the view, since their light spills in), fire, exits
  const pad = Math.ceil(LAMP_RADIUS / T);
  const r0 = Math.max(0, Math.floor(camY / T) - pad), r1 = Math.min(ROWS - 1, Math.ceil((camY + canvas.height) / T) + pad);
  const c0 = Math.max(0, Math.floor(camX / T) - pad), c1 = Math.min(COLS - 1, Math.ceil((camX + canvas.width) / T) + pad);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const t = map[r][c], cx = c * T + T / 2, cy = r * T + T / 2;
      if (t === TILE_LAMP_LIT) cutLight(castConePolygon(cx, cy, 0, LAMP_RADIUS, Math.PI, 120, 12), cx, cy, LAMP_RADIUS, 0.95);
      else if (t === TILE_FIRE) cutGlow(cx, cy, 58 + 4 * Math.sin(tick * 0.2 + c + r), 0.85);
      else if (t === 3 || t === 4) cutGlow(cx, cy, 30, 0.5);
    }
  shadeCtx.restore();

  ctx.drawImage(shadeCanvas, 0, 0);

  // Glints on top of the dark: coins, the torch and lamps twinkle, so you can see goals but not the way
  ctx.save();
  ctx.translate(-Math.round(camX), -Math.round(camY));
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const t = map[r][c];
      if (!(tileMatches(t, 2) || t === TILE_TORCH || t === TILE_LAMP)) continue;
      const tw = 0.35 + 0.35 * Math.sin(tick * 0.09 + c * 1.7 + r * 1.3);
      const x = c * T + T / 2, y = r * T + T / 2;
      ctx.strokeStyle = tileMatches(t, 2) ? `rgba(255,224,102,${tw})` : `rgba(255,236,160,${tw})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4);
      ctx.stroke();
    }
  ctx.restore();
}

// Torch pickup tile — a small yellow torch
function drawTorchTile(x, y, c) {
  const bob = Math.sin(tick * 0.08 + c) * 2;
  ctx.save();
  ctx.translate(x + T / 2, y + T / 2 + bob);
  ctx.rotate(-0.5);
  ctx.shadowColor = '#ffe9a0'; ctx.shadowBlur = 12;
  ctx.fillStyle = '#5a5a6e';
  roundRect(-11, -4, 16, 8, 2); ctx.fill();
  ctx.fillStyle = '#f0b429';
  ctx.beginPath();
  ctx.moveTo(5, -6); ctx.lineTo(12, -8); ctx.lineTo(12, 8); ctx.lineTo(5, 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,170,0.5)';
  ctx.beginPath();
  ctx.moveTo(12, -8); ctx.lineTo(22, -12); ctx.lineTo(22, 12); ctx.lineTo(12, 8);
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}
