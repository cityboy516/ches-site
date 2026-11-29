// Draw a horizon view: the sun below the horizon and the crescent at its altitude and azimuth.
import { CAT_COLOURS } from '../engine/sky.js';

/** Draw a lit crescent (fraction k lit) of radius r at (x, y), with the bright limb pointing at angle th. */
export function drawCrescent(g, x, y, r, k, th, colour) {
  g.save();
  g.translate(x, y); g.rotate(th);
  g.fillStyle = 'rgba(160,170,200,.18)';
  g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.fill();
  g.fillStyle = colour;
  g.beginPath();
  g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
  const rx = Math.max(0.0001, r * Math.abs(1 - 2 * k));
  g.ellipse(0, 0, rx, r, 0, Math.PI / 2, -Math.PI / 2, k < 0.5);
  g.closePath(); g.fill();
  g.restore();
}

/**
 * res: an eveningCrescent / morningCrescent result. opts: {title}
 * Horizontal axis is azimuth (degrees), centred between the sun and the moon; vertical is altitude.
 */
export function drawHorizon(canvas, res, opts = {}) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 300, H = canvas.clientHeight || 225;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const evening = res.kind === 'evening';
  const hasMoon = res.q !== null && res.moonAz !== undefined;
  const sunAz = hasMoon ? res.sunAz : (evening ? 270 : 90);
  const sunAlt = hasMoon ? res.sunAlt : -4;
  const centreAz = hasMoon ? sunAz + (((res.moonAz - sunAz + 540) % 360) - 180) / 2 : sunAz;
  const spanAz = 44, altMin = -10, altMax = 22;
  // keep east on the left for the morning (we face east) and the west sky as seen facing west
  const X = (az) => { const d = ((az - centreAz + 540) % 360) - 180; return W / 2 + d / spanAz * W; };
  const Y = (alt) => H - (alt - altMin) / (altMax - altMin) * H;
  // sky: brighter near the sun
  const tw = Math.max(0, Math.min(1, (sunAlt + 18) / 18)); // twilight strength
  const sky = g.createLinearGradient(0, 0, 0, Y(0));
  sky.addColorStop(0, `rgb(${10 + 20 * tw},${16 + 40 * tw},${40 + 70 * tw})`);
  sky.addColorStop(1, `rgb(${40 + 180 * tw},${40 + 110 * tw},${60 + 40 * tw})`);
  g.fillStyle = sky; g.fillRect(0, 0, W, Y(0));
  // glow around the sun's direction
  const glow = g.createRadialGradient(X(sunAz), Y(0), 2, X(sunAz), Y(0), W * 0.6);
  glow.addColorStop(0, `rgba(255,190,110,${0.55 * tw})`); glow.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, Y(0));
  // altitude grid
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '10px Inter, system-ui, sans-serif';
  g.textAlign = 'left'; g.textBaseline = 'middle';
  for (let a = 5; a <= 20; a += 5) { g.beginPath(); g.moveTo(0, Y(a)); g.lineTo(W, Y(a)); g.stroke(); g.fillText(`${a}°`, 3, Y(a)); }
  // ground
  g.fillStyle = '#121418'; g.fillRect(0, Y(0), W, H - Y(0));
  g.strokeStyle = 'rgba(255,220,170,.6)'; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke();
  // compass labels
  g.fillStyle = 'rgba(255,255,255,.6)'; g.textAlign = 'center';
  [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']].forEach(([az, t]) => {
    const x = X(az); if (x > 8 && x < W - 8) g.fillText(t, x, Y(0) + 10);
  });
  // sun (below the horizon), drawn as an outline
  g.strokeStyle = 'rgba(255,200,120,.85)'; g.setLineDash([3, 3]);
  g.beginPath(); g.arc(X(sunAz), Y(sunAlt), 7, 0, 6.2832); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(255,200,120,.85)'; g.fillText(`sun ${sunAlt.toFixed(1)}°`, X(sunAz), Math.min(H - 8, Y(sunAlt) + 16));
  if (hasMoon) {
    const col = CAT_COLOURS[res.catY] || '#ddd';
    const mx = X(res.moonAz), my = Y(res.moonAlt);
    const th = Math.atan2(Y(sunAlt) - my, X(sunAz) - mx);
    const r = 9; // exaggerated: the real moon would be about 3 px here
    drawCrescent(g, mx, my, r, Math.max(0.02, res.illum * 3), th, col);
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.fillText(`moon ${res.moonAlt.toFixed(1)}°`, mx, my - 16);
  } else {
    g.fillStyle = 'rgba(255,255,255,.75)'; g.textAlign = 'center';
    g.fillText(res.reason || 'Moon below the horizon', W / 2, H * 0.35);
  }
  if (opts.title) { g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText(opts.title, W - 5, 4); }
}
