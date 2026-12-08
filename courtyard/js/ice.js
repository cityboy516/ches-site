// Ice — anyone who steps onto ice slides in a straight line and can't steer.
// A slide ends when something solid stops it (wall, locked exit, gate, another guard)
// or when the slider's centre reaches a tile that isn't ice (floor, water, key...).
// Fire still kills, so a slide that ends in fire is fatal — for guards too.

const SLIDE_DIRS = {
  left:  { x: -1, y: 0 },
  right: { x: 1,  y: 0 },
  up:    { x: 0,  y: -1 },
  down:  { x: 0,  y: 1 },
};

function isIceTile(t) {
  return t === TILE_ICE || t === TILE_ICE_COIN;
}

function centreTile(e) {
  return { r: Math.floor((e.y + e.h / 2) / T), c: Math.floor((e.x + e.w / 2) / T) };
}

function onIce(e) {
  const { r, c } = centreTile(e);
  return isIceTile(tile(r, c));
}

// Top-left coordinate that centres something of this size in tile index i
function laneOrigin(i, size) {
  return i * T + (T - size) / 2;
}

function towards(value, target, maxStep) {
  const diff = target - value;
  if (Math.abs(diff) <= maxStep) return target;
  return value + Math.sign(diff) * maxStep;
}

// Which way did e travel to get from tile `before` to where it is now?
// Prefers the tile edge it crossed; falls back to the bigger pixel movement.
function travelDirection(e, before, mx, my) {
  const now = centreTile(e);
  if (now.c !== before.c && now.r === before.r) return now.c > before.c ? 'right' : 'left';
  if (now.r !== before.r && now.c === before.c) return now.r > before.r ? 'down' : 'up';
  if (mx === 0 && my === 0) return e.facing;
  return Math.abs(mx) >= Math.abs(my) ? (mx > 0 ? 'right' : 'left') : (my > 0 ? 'down' : 'up');
}

function startSlide(e, dir) {
  e.slide = dir;
  e.facing = dir;
}

// Can e start a slide from rest in this direction? (Is the first step clear?)
function canSlide(e, dir, blocked) {
  const d = SLIDE_DIRS[dir];
  return !blocked(e.x + d.x, e.y + d.y);
}

// Moves a sliding entity one frame. `blocked(x, y)` says whether e can be at (x, y).
function stepSlide(e, dt, blocked) {
  const d = SLIDE_DIRS[e.slide];
  const { r, c } = centreTile(e);

  // 1) Ease sideways into the middle of the lane so the slide runs cleanly along one row/column.
  //    Moving towards the lane centre only ever shrinks what we overlap, so walls can't block it.
  let aligned, shifted = false;
  if (d.x !== 0) {
    const ty = towards(e.y, laneOrigin(r, e.h), ICE_ALIGN_SPEED * dt);
    if (ty !== e.y && !blocked(e.x, ty)) { e.y = ty; shifted = true; }
    aligned = e.y === laneOrigin(r, e.h);
  } else {
    const tx = towards(e.x, laneOrigin(c, e.w), ICE_ALIGN_SPEED * dt);
    if (tx !== e.x && !blocked(tx, e.y)) { e.x = tx; shifted = true; }
    aligned = e.x === laneOrigin(c, e.w);
  }

  // 2) Slide forward.
  const nx = e.x + d.x * ICE_SLIDE_SPEED * dt;
  const ny = e.y + d.y * ICE_SLIDE_SPEED * dt;
  if (!blocked(nx, ny)) {
    e.x = nx;
    e.y = ny;
  } else if (aligned || !shifted) {
    // Hit something solid — stop, settled in the middle of the tile we're on.
    const sx = laneOrigin(centreTile(e).c, e.w);
    const sy = laneOrigin(centreTile(e).r, e.h);
    if (!blocked(sx, sy)) { e.x = sx; e.y = sy; }
    e.slide = null;
    return;
  }

  // 3) Slid off the end of the ice onto something else — the slide is over.
  //    Portals don't stop a slide: you come out of the partner still sliding.
  if (!onIce(e) && !(typeof onPortal === 'function' && onPortal(e))) e.slide = null;
}
