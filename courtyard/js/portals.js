// Portals — tiles 20-25. Each value appears exactly twice in a map and the two are linked.
// Walk or slide into one and you come out of its partner, still moving the same way
// (so a slide carries on out of the far portal). Guards use portals too.
// After arriving you're "locked" to that portal until you step off it, so you don't bounce straight back.

const PORTAL_COLOURS = {
  20: '#3ee0ff', // cyan
  21: '#ff5ce1', // pink
  22: '#7dff5c', // green
  23: '#ffa63e', // orange
  24: '#a98bff', // violet
  25: '#fff15c', // yellow
};
const MAX_PORTAL_HOPS = 8; // safety: a slide can't bounce between portals forever

let portalLinks = {}; // "r,c" -> { r, c } of the partner

function isPortalTile(t) {
  return t >= PORTAL_MIN && t <= PORTAL_MAX;
}

function buildPortals() {
  portalLinks = {};
  const seen = {};
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const t = map[r][c];
      if (!isPortalTile(t)) continue;
      (seen[t] ||= []).push({ r, c });
    }
  for (const t in seen) {
    const ends = seen[t];
    if (ends.length !== 2) {
      console.warn('Portal ' + t + ' appears ' + ends.length + ' times — needs exactly 2');
      continue;
    }
    portalLinks[ends[0].r + ',' + ends[0].c] = ends[1];
    portalLinks[ends[1].r + ',' + ends[1].c] = ends[0];
  }
}

function onPortal(e) {
  const { r, c } = centreTile(e);
  return isPortalTile(tile(r, c));
}

// Teleport e if its centre has just entered a portal. `blocked(x, y)` guards against landing in something.
// Returns true if it teleported.
function checkPortal(e, blocked) {
  const { r, c } = centreTile(e);
  const here = r + ',' + c;
  if (e.portalLock && e.portalLock !== here) e.portalLock = null; // stepped off the portal we arrived on
  if (e.portalLock === here) return false;
  const dest = portalLinks[here];
  if (!dest) return false;
  const nx = laneOrigin(dest.c, e.w), ny = laneOrigin(dest.r, e.h);
  if (blocked && blocked(nx, ny)) return false; // something is standing on the far portal
  e.x = nx;
  e.y = ny;
  e.portalLock = dest.r + ',' + dest.c;
  e.portalHops = e.slide ? (e.portalHops || 0) + 1 : 0; // count hops within one slide only
  if (e.portalHops > MAX_PORTAL_HOPS) { e.slide = null; e.portalHops = 0; }
  return true;
}

// Swirling ring in the pair's colour
function drawPortal(x, y, t, r, c) {
  const col = PORTAL_COLOURS[t] || '#ffffff';
  const cx = x + T / 2, cy = y + T / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#05050c';
  ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = col;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;
  const spin = tick * 0.08 + (r + c);
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, 10 - i * 2.5, a, a + Math.PI * 0.9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
