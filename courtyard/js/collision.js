function tile(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return 1;
  return map[r][c];
}

function hitsWall(x, y, w, h) {
  const r0 = Math.floor(y / T),         r1 = Math.floor((y + h - 1) / T);
  const c0 = Math.floor(x / T),         c1 = Math.floor((x + w - 1) / T);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const t = tile(r, c);
      // 1=wall, 3=locked exit, and 7=key gate are solid. Fire/water are passable hazards.
      if (t === 1 || t === 3 || t === 7) return true;
    }
  return false;
}

// Returns true if tile t counts as val — handles combined water+coin tile
function tileMatches(t, val) {
  if (t === val) return true;
  if (t === TILE_WATER_COIN && (val === TILE_WATER || val === 2)) return true;
  if (t === TILE_ICE_COIN && (val === TILE_ICE || val === 2)) return true;
  return false;
}

function touchingAny(x, y, w, h, val) {
  const r0 = Math.floor(y / T),         r1 = Math.floor((y + h - 1) / T);
  const c0 = Math.floor(x / T),         c1 = Math.floor((x + w - 1) / T);
  let touched = 0;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++)
      if (tileMatches(tile(r, c), val)) touched++;
  return touched > 0;
}

function touching(x, y, w, h, val) {
  const r0 = Math.floor(y / T),         r1 = Math.floor((y + h - 1) / T);
  const c0 = Math.floor(x / T),         c1 = Math.floor((x + w - 1) / T);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++)
      if (tileMatches(tile(r, c), val)) return {r, c};
  return null;
}

function overlapsPlayer(e) {
  return player.x < e.x + e.w && player.x + player.w > e.x &&
         player.y < e.y + e.h && player.y + player.h > e.y;
}

function overlapsEntity(ax, ay, aw, ah, b) {
  return ax < b.x + b.w && ax + aw > b.x &&
         ay < b.y + b.h && ay + ah > b.y;
}

// True if entity e can't stand at (x, y): a wall, or another living entity in the way
function entityBlocked(e, x, y, others) {
  if (hitsWall(x, y, e.w, e.h)) return true;
  if (others) for (const o of others) if (o !== e && !o.dead && overlapsEntity(x, y, e.w, e.h, o)) return true;
  return false;
}

function moveEntity(e, mx, my, others) {
  const blocked = (x, y) => entityBlocked(e, x, y, others);
  let moved = false;
  if (!blocked(e.x + mx, e.y)) { e.x += mx; moved = true; }
  if (!blocked(e.x, e.y + my)) { e.y += my; moved = true; }
  return moved;
}

function hasLineOfSight(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return true;
  const nx = dx / dist, ny = dy / dist;
  const step = T / 4;
  const steps = Math.floor(dist / step);
  for (let i = 1; i <= steps; i++) {
    const px = x0 + nx * step * i, py = y0 + ny * step * i;
    const tv = tile(Math.floor(py / T), Math.floor(px / T));
    if (tv === 1 || tv === 3 || tv === 7) return false;
  }
  return true;
}
