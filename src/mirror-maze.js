// Short seeded switchbacks. At selected bends, bevel the outer wall with a
// mirror aimed down the next leg so it looks as if the current leg continues.
import { mulberry32, hashSeed } from './rng.js';

function normalize2(v) {
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}
function rotate2(v, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: v.x * c - v.z * s, z: v.x * s + v.z * c };
}
function sub2(a, b) { return { x: a.x - b.x, z: a.z - b.z }; }
function add2(a, b, s = 1) { return { x: a.x + b.x * s, z: a.z + b.z * s }; }

/**
 * Normal of a mirror panel that reflects incident direction `d` into desired
 * reflected direction `r` (both unit vectors). Degenerates gracefully when d≈r
 * (no real reflection needed) by falling back to a perpendicular normal.
 */
export function mirrorNormalFor(d, r) {
  const diff = { x: d.x - r.x, z: d.z - r.z };
  const len = Math.hypot(diff.x, diff.z);
  if (len < 1e-6) return normalize2({ x: -d.z, z: d.x }); // d ≈ r: no reflection bend needed
  return { x: diff.x / len, z: diff.z / len };
}

/**
 * @param {number|string} seed
 * @param {{x:number,z:number}} entryPoint
 * @param {{x:number,z:number}} exitPoint
 * @param {{segmentLength?:number, corridorWidth?:number, turnRange?:number,
 *          decoyEvery?:number, maxSteps?:number}} [options]
 */
export function generateMirrorMaze(seed, entryPoint, exitPoint, options = {}) {
  const segmentLength = options.segmentLength ?? 1.4;
  const corridorWidth = options.corridorWidth ?? 1.2;
  const turnRange = options.turnRange ?? (Math.PI / 2.2); // bounded random turn per step
  const decoyEvery = options.decoyEvery ?? 2; // starting at the first bend
  const maxSteps = options.maxSteps ?? 200;
  const rand = mulberry32(typeof seed === 'number' ? seed >>> 0 : hashSeed(seed));

  if (!(segmentLength > 0 && corridorWidth > 0 && maxSteps >= 1)) {
    throw new RangeError('Expected positive segment length, width and step budget');
  }

  const delta = sub2(exitPoint, entryPoint);
  const distance = Math.hypot(delta.x, delta.z);
  const axis = distance ? normalize2(delta) : { x: 0, z: 1 };
  const half = corridorWidth / 2;
  const angle = Math.max(0, Math.min(Math.PI / 2, turnRange)) / 2;
  // Each pair advances along the entry-exit axis. Randomize its length and
  // handedness, keeping enough space for the inside corners of adjacent bends.
  const minLeg = corridorWidth * 1.1;
  const span = distance / (2 * Math.cos(angle));
  const pairs = Math.min(Math.floor(maxSteps / 2), Math.floor(span / minLeg),
    Math.max(1, Math.round(span / segmentLength)));
  const weights = Array.from({ length: pairs }, () => 0.5 + rand());
  const total = weights.reduce((a, b) => a + b, 0);
  const nodes = [{ x: entryPoint.x, z: entryPoint.z, dirIn: axis }];
  function append(point) {
    const dirIn = normalize2(sub2(point, nodes.at(-1)));
    nodes.push({ x: point.x, z: point.z, dirIn });
  }
  let progress = 0;
  for (let i = 0; i < pairs; i++) {
    const length = minLeg + (span - pairs * minLeg) * weights[i] / total;
    const heading = rotate2(axis, rand() < 0.5 ? -angle : angle);
    append(add2(nodes.at(-1), heading, length));
    progress += 2 * length * Math.cos(angle);
    append(i === pairs - 1 ? exitPoint : add2(entryPoint, axis, progress));
  }
  // Coincident endpoints still have two end caps around a small landing.
  if (!pairs) nodes.push({ x: exitPoint.x, z: exitPoint.z, dirIn: axis });
  nodes[0].dirIn = nodes[1].dirIn;

  const walls = [], panels = [];
  const left = d => ({ x: -d.z, z: d.x });
  const dot = (a, b) => a.x * b.x + a.z * b.z;
  // Intersect adjacent offset lines to join the corridor without gaps.
  const joints = nodes.map((node, i) => {
    const d = node.dirIn, r = nodes[i + 1]?.dirIn ?? d;
    const bisector = normalize2(add2(d, r));
    const offset = half / dot(d, bisector);
    const center = add2(node, d, i === 0 ? -half : i === nodes.length - 1 ? half : 0);
    const sides = [-1, 1].map(side => {
      const corner = add2(center, left(bisector), side * offset);
      return { start: corner, end: corner };
    });
    const sin = Math.abs(dot(d, left(bisector)));
    if (i > 0 && (i - 1) % decoyEvery === 0 && sin > 0.5 && half >= 0.3) {
      const normal = mirrorNormalFor(d, r);
      // Leave the centerline walkable. The incoming ray strikes the bevel
      // before its far edge, then runs parallel to the real outgoing passage.
      const depth = Math.max(half * 0.43, 0.19);
      const trim = (offset - depth) / sin;
      const outside = dot(normal, left(bisector)) > 0 ? 1 : 0;
      const joint = sides[outside];
      const panelCenter = add2(node, normal, depth);
      const candidate = {
        ...panelCenter, normal, tangent: left(normal),
        halfWidth: trim * dot(d, bisector), halfThickness: 0.03,
        nodeIndex: i, incidentDir: d, decoyDir: r,
      };
      if (!panels.some(p => panelsOverlap(p, candidate))) {
        panels.push(candidate);
        joint.end = add2(joint.end, d, -trim);
        joint.start = add2(joint.start, r, trim);
      }
    }
    return sides;
  });
  function wall(a, b, leg, side) {
    const tangent = normalize2(sub2(b, a));
    walls.push({
      x: (a.x + b.x) / 2, z: (a.z + b.z) / 2,
      tangent, normal: left(tangent), leg, side,
      halfWidth: Math.hypot(a.x - b.x, a.z - b.z) / 2, halfThickness: 0.035,
    });
  }
  for (let i = 1; i < joints.length; i++) {
    for (const j of [0, 1]) wall(joints[i - 1][j].start, joints[i][j].end, i, j ? 1 : -1);
  }
  wall(joints[0][0].start, joints[0][1].start, 0, 0);
  wall(joints.at(-1)[0].end, joints.at(-1)[1].end, nodes.length, 0);

  return { seed, entryPoint, exitPoint, nodes, panels, walls, segmentLength, corridorWidth, reached: true };
}

export function isMirrorMazeConnected(maze) {
  const last = maze.nodes.at(-1);
  return !!last && Math.hypot(last.x - maze.exitPoint.x, last.z - maze.exitPoint.z) < 1e-6;
}

// --- 2D oriented-rectangle overlap test (SAT), used for panel-placement validity ---

function panelAxes(panel) { return [panel.tangent, panel.normal]; }
function panelCorners(panel) {
  const { x, z, tangent, normal, halfWidth, halfThickness } = panel;
  const corners = [];
  for (const sw of [-1, 1]) for (const st of [-1, 1]) {
    corners.push({
      x: x + tangent.x * sw * halfWidth + normal.x * st * halfThickness,
      z: z + tangent.z * sw * halfWidth + normal.z * st * halfThickness,
    });
  }
  return corners;
}
function projectOntoAxis(corners, axis) {
  let min = Infinity, max = -Infinity;
  for (const c of corners) {
    const p = c.x * axis.x + c.z * axis.z;
    min = Math.min(min, p); max = Math.max(max, p);
  }
  return [min, max];
}

/** True if two mirror panels' physical footprints overlap/intersect. */
export function panelsOverlap(a, b) {
  const cornersA = panelCorners(a), cornersB = panelCorners(b);
  const axes = [...panelAxes(a), ...panelAxes(b)];
  for (const axis of axes) {
    const [minA, maxA] = projectOntoAxis(cornersA, axis);
    const [minB, maxB] = projectOntoAxis(cornersB, axis);
    if (maxA < minB || maxB < minA) return false; // separating axis found
  }
  return true;
}

/** All pairwise-overlapping panel index pairs — empty means a valid, non-colliding layout. */
export function findPanelOverlaps(maze) {
  const bad = [];
  for (let i = 0; i < maze.panels.length; i++) {
    for (let j = i + 1; j < maze.panels.length; j++) {
      if (panelsOverlap(maze.panels[i], maze.panels[j])) bad.push([i, j]);
    }
  }
  return bad;
}
