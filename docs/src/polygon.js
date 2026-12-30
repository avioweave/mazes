// Polygon helpers for maze generation constrained to an arbitrary simple outline.
// Points are {x, z} — the maze footprint lives in the XZ ground plane, y is height.

/** Ray-casting point-in-polygon test. `polygon` is an array of {x,z}, implicitly closed. */
export function pointInPolygon(point, polygon) {
  let inside = false;
  const { x, z } = point;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, zi = polygon[i].z;
    const xj = polygon[j].x, zj = polygon[j].z;
    const intersects = (zi > z) !== (zj > z) &&
      x < ((xj - xi) * (z - zi)) / (zj - zi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** A point counts as "inside" if it is inside the polygon OR within `tol` of an edge. */
export function pointInOrNearPolygon(point, polygon, tol = 1e-6) {
  if (pointInPolygon(point, polygon)) return true;
  return distanceToPolygonEdges(point, polygon) <= tol;
}

export function distanceToPolygonEdges(point, polygon) {
  let min = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    min = Math.min(min, distanceToSegment(point, polygon[j], polygon[i]));
  }
  return min;
}

function distanceToSegment(p, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z;
  const apx = p.x - a.x, apz = p.z - a.z;
  const lenSq = abx * abx + abz * abz;
  let t = lenSq === 0 ? 0 : (apx * abx + apz * abz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + t * abx, cz = a.z + t * abz;
  return Math.hypot(p.x - cx, p.z - cz);
}

export function polygonBounds(polygon) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of polygon) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  return { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ };
}

/** Nearest point in `points` (array of {x,z}) to `target`, by squared distance. */
export function nearestPoint(target, points) {
  let best = null, bestD = Infinity;
  for (const p of points) {
    const d = (p.x - target.x) ** 2 + (p.z - target.z) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// --- Preset outline shapes, used by the demo + tests -----------------------

export function rectanglePolygon(width, depth) {
  const hw = width / 2, hd = depth / 2;
  return [
    { x: -hw, z: -hd }, { x: hw, z: -hd }, { x: hw, z: hd }, { x: -hw, z: hd },
  ];
}

/** An L-shaped outline: a width x depth rectangle with a (width*bite) x (depth*bite) corner removed. */
export function lShapePolygon(width, depth, bite = 0.5) {
  const hw = width / 2, hd = depth / 2;
  const bx = -hw + width * bite, bz = -hd + depth * bite;
  return [
    { x: -hw, z: -hd }, { x: hw, z: -hd }, { x: hw, z: bz }, { x: bx, z: bz },
    { x: bx, z: hd }, { x: -hw, z: hd },
  ];
}

/** A rough, slightly-irregular "circle-ish" polygon (deterministic jitter per seed). */
export function circlePolygon(radius, sides = 14, rand = Math.random, jitter = 0.08) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const r = radius * (1 - jitter / 2 + rand() * jitter);
    pts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return pts;
}

export const PRESET_SHAPES = {
  rectangle: (rand) => rectanglePolygon(24, 16),
  lshape: (rand) => lShapePolygon(26, 20, 0.55),
  circle: (rand) => circlePolygon(13, 16, rand, 0.12),
};
