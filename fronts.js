// Proceduralne fronty do wiatraka w hero. Każdy front jest budowany w układzie:
// X = szerokość, Y = wysokość, Z = grubość (lico po stronie +Z, tył na Z = 0).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CURVE_SEGMENTS = 32;

// Kontury jako funkcje wcięcia od krawędzi frontu (ix, iy), żeby rowek był
// po prostu tym samym kształtem z wcięciem mniejszym o szerokość rowka.
function rectShape(W, H, ix, iy, r = 0) {
  const w = W / 2 - ix, h = H / 2 - iy;
  const s = new THREE.Shape();
  if (r <= 0) {
    s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); s.closePath();
    return s;
  }
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

// Prostokąt z łukiem u góry (front „kapitański”).
function archShape(W, H, ix, iy, rise) {
  const w = W / 2 - ix, h = H / 2 - iy;
  const s = new THREE.Shape();
  s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h - rise);
  s.quadraticCurveTo(0, h + rise, -w, h - rise);
  s.closePath();
  return s;
}

// Owal o prostych bokach (stadion).
function stadiumShape(W, H, ix, iy) {
  const w = W / 2 - ix, h = H / 2 - iy;
  const r = w;
  const s = new THREE.Shape();
  s.moveTo(w, -h + r);
  s.lineTo(w, h - r);
  s.absarc(0, h - r, r, 0, Math.PI, false);
  s.lineTo(-w, -h + r);
  s.absarc(0, -h + r, r, Math.PI, Math.PI * 2, false);
  return s;
}

const toPath = (shape) => new THREE.Path(shape.getPoints(CURVE_SEGMENTS));

// Bryła wyciągnięta od z0 na głębokość depth, z zaokrągloną krawędzią (bevel nie poszerza konturu).
function extrude(shape, z0, depth, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0001, depth - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: CURVE_SEGMENTS,
  });
  geo.translate(0, 0, z0 + bevel);
  return geo;
}

// Front z rowkami: kolejne poziomy to coraz mniejsze kontury, między nimi rowek
// szerokości g do płyty bazowej. Ostatni poziom to płycina (opcjonalnie fazowana).
function grooved({ W, H, T }, levels, { g, panelBevel = 0, panelLift = 0 } = {}) {
  const base = T * 0.6;
  const top = T - base;
  const edge = Math.min(top * 0.35, g * 0.4);
  const parts = [extrude(levels[0](0), 0, base + 0.001, 0)];
  for (let k = 0; k < levels.length - 1; k++) {
    const ring = levels[k](0);
    ring.holes.push(toPath(levels[k + 1](-g)));
    parts.push(extrude(ring, base, top, edge));
  }
  const panel = levels[levels.length - 1](0);
  parts.push(extrude(panel, base, top + panelLift, panelBevel || edge));
  return mergeAll(parts);
}

// Front ryflowany: płyta + walce do połowy zatopione w licu.
function fluted({ W, H, T }, { count, radius, flatten = 1, margin = 0 }) {
  const base = T * 0.55;
  const parts = [extrude(rectShape(W, H, 0, 0), 0, base, Math.min(base * 0.15, 0.004))];
  const span = W - 2 * margin - 2 * radius;
  for (let i = 0; i < count; i++) {
    const x = -W / 2 + margin + radius + (count === 1 ? span / 2 : (span * i) / (count - 1));
    const rib = new THREE.CylinderGeometry(radius, radius, H, 20, 1, false);
    rib.scale(1, 1, flatten);
    rib.translate(x, 0, base);
    parts.push(rib);
  }
  return mergeAll(parts);
}

function mergeAll(parts) {
  const flat = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    // Atrybuty muszą się zgadzać przy łączeniu: zostawiamy tylko pozycję, normalne i UV.
    for (const name of Object.keys(n.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) n.deleteAttribute(name);
    }
    return n;
  });
  const merged = mergeGeometries(flat, false);
  merged.computeBoundingSphere();
  return merged;
}

// 8 rodzajów, w kolejności łopatek wiatraka.
export const FRONT_TYPES = [
  {
    name: 'ramka z płyciną',
    build: (d) => grooved(d, [
      (o) => rectShape(d.W, d.H, o, o),
      (o) => rectShape(d.W, d.H, 0.045 * d.W + o, 0.045 * d.W + o),
      (o) => rectShape(d.W, d.H, 0.21 * d.W + o, 0.16 * d.H + o),
    ], { g: 0.014 * d.W }),
  },
  { name: 'ryflowany gęsty', build: (d) => fluted(d, { count: 15, radius: d.W / 30 * 0.98 }) },
  {
    name: 'płycina fazowana',
    build: (d) => grooved(d, [
      (o) => rectShape(d.W, d.H, o, o),
      (o) => rectShape(d.W, d.H, 0.17 * d.W + o, 0.13 * d.H + o),
    ], { g: 0.016 * d.W, panelBevel: 0.055 * d.W, panelLift: d.T * 0.12 }),
  },
  {
    name: 'łuk',
    build: (d) => grooved(d, [
      (o) => rectShape(d.W, d.H, o, o),
      (o) => rectShape(d.W, d.H, 0.03 * d.W + o, 0.03 * d.W + o),
      (o) => archShape(d.W, d.H, 0.16 * d.W + o, 0.13 * d.H + o, 0.06 * d.H),
    ], { g: 0.014 * d.W, panelBevel: 0.03 * d.W }),
  },
  {
    name: 'owal',
    build: (d) => grooved(d, [
      (o) => rectShape(d.W, d.H, o, o),
      (o) => stadiumShape(d.W, d.H, 0.1 * d.W + o, 0.07 * d.H + o),
    ], { g: 0.016 * d.W, panelBevel: 0.04 * d.W }),
  },
  { name: 'ryflowany z odstępami', build: (d) => fluted(d, { count: 10, radius: d.W / 42, margin: d.W * 0.03 }) },
  { name: 'ryflowany falisty', build: (d) => fluted(d, { count: 14, radius: d.W / 28 * 0.98, flatten: 0.7 }) },
  { name: 'gładki', build: (d) => extrude(rectShape(d.W, d.H, 0, 0, d.W * 0.01), 0, d.T, d.T * 0.12) },
];
