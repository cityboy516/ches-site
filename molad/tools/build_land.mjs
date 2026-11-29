// Build assets/data/land-110m.json (simplified coastline rings) from Natural Earth via world-atlas.
// Usage: npm install world-atlas@2 topojson-client@3 (in a scratch folder), then
//   node molad/tools/build_land.mjs /path/to/scratch/node_modules
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const nm = process.argv[2];
const require = createRequire(path.join(nm, 'x.js'));
const topojson = require('topojson-client');
const topo = JSON.parse(fs.readFileSync(path.join(nm, 'world-atlas/land-110m.json'), 'utf8'));
const land = topojson.feature(topo, topo.objects.land);
const rings = [];
for (const f of land.features) {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of polys) for (const ring of p) {
    const flat = [];
    for (const [lon, lat] of ring) flat.push(Math.round(lon * 10) / 10, Math.round(lat * 10) / 10);
    if (flat.length >= 8) rings.push(flat);
  }
}
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '../assets/data/land-110m.json');
fs.writeFileSync(out, JSON.stringify({ source: 'Natural Earth 1:110m land (public domain), via world-atlas', rings }));
console.log(rings.length, 'rings', fs.statSync(out).size, 'bytes');
