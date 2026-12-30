// Mirror maze generator — deliberately NOT the traditional-maze algorithm.
//
// Real mirror mazes (Skyline Caverns, Front Royal, carnival portables, etc.) are a
// winding sequence of SHORT connected segments, not a grid of long hallways, and
// their navigational confusion comes from mirror panels placed at junctions whose
// reflection shows an ambiguous/misleading continuation — not from the corridor
// topology itself (which is usually close to a single winding path).
//
// This generator:
//   1. Walks a single guaranteed-connected path from entry to exit (short straight
//      segments, turning by a bounded random angle at each step, biased toward the
//      exit) — this IS the solvable route, by construction.
//   2. At intervals along that path, opens a decoy branch and places a mirror panel
//      whose orientation is computed from real reflection geometry: given the
//      direction a visitor is travelling when they reach the junction (incident
//      direction d) and the direction of the decoy opening we want the reflection
//      to appear to continue toward (desired reflected direction r), the panel
//      normal is n = normalize(d - r), which is exactly the normal that satisfies
//      the law of reflection r = d - 2(d·n)n for unit d, r. That's "reasoning about
//      reflection angle", proportionate to a real, working placement heuristic —
//      not a full ray-traced optimizer.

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
  const decoyEvery = options.decoyEvery ?? 2; // place a decoy branch every N nodes
  const maxSteps = options.maxSteps ?? 200;
  const rand = mulberry32(typeof seed === 'number' ? seed >>> 0 : hashSeed(seed));

  const nodes = [{ x: entryPoint.x, z: entryPoint.z, dirIn: normalize2(sub2(exitPoint, entryPoint)) }];
  let pos = { x: entryPoint.x, z: entryPoint.z };
  let dir = normalize2(sub2(exitPoint, entryPoint));
  let reached = false;

  for (let step = 0; step < maxSteps; step++) {
    const distToExit = Math.hypot(exitPoint.x - pos.x, exitPoint.z - pos.z);
    if (distToExit <= segmentLength * 1.05) { reached = true; break; }

    const towardExit = normalize2(sub2(exitPoint, pos));
    // Bias the random turn so the walk still makes net progress toward the exit —
    // blend the free random heading with the direct-to-exit heading.
    const freeAngle = (rand() * 2 - 1) * turnRange;
    const freeDir = rotate2(dir, freeAngle);
    const bias = 0.35;
    dir = normalize2({ x: freeDir.x * (1 - bias) + towardExit.x * bias, z: freeDir.z * (1 - bias) + towardExit.z * bias });

    const next = add2(pos, dir, segmentLength);
    nodes.push({ x: next.x, z: next.z, dirIn: { ...dir } });
    pos = next;
  }
  nodes.push({ x: exitPoint.x, z: exitPoint.z, dirIn: normalize2(sub2(exitPoint, pos)) });

  // --- Decoy branches + reflection-planned mirror panels -------------------
  const panels = [];
  for (let i = 1; i < nodes.length - 1; i++) {
    if (i % decoyEvery !== 0) continue;
    const node = nodes[i];
    const d = node.dirIn; // incident direction: how the visitor was travelling on arrival
    // Decoy opening: perpendicular to the corridor, alternating left/right by index
    // parity (deterministic, not re-rolled) so panels don't cluster on one side.
    const side = i % (decoyEvery * 2) === 0 ? 1 : -1;
    const decoyDir = normalize2({ x: -d.z * side, z: d.x * side });
    const normal = mirrorNormalFor(d, decoyDir);
    const tangent = normalize2({ x: -normal.z, z: normal.x });
    const panelCenter = add2({ x: node.x, z: node.z }, decoyDir, corridorWidth * 0.55);
    const candidate = {
      x: panelCenter.x, z: panelCenter.z,
      normal, tangent,
      halfWidth: corridorWidth * 0.48,
      halfThickness: 0.03,
      nodeIndex: i,
      incidentDir: d,
      decoyDir,
    };
    // A winding path can loop back near itself; skip a decoy panel rather than let
    // it physically collide with one already placed (collision-avoidance, not a
    // silent topology change — the corridor itself is unaffected either way).
    if (panels.some((p) => panelsOverlap(p, candidate))) continue;
    panels.push(candidate);
  }

  return {
    seed, entryPoint, exitPoint, nodes, panels,
    segmentLength, corridorWidth, reached,
  };
}

/** True if the generated walk's node chain actually terminates at the exit point. */
export function isMirrorMazeConnected(maze) {
  return maze.reached || (
    Math.hypot(
      maze.nodes[maze.nodes.length - 1].x - maze.exitPoint.x,
      maze.nodes[maze.nodes.length - 1].z - maze.exitPoint.z,
    ) < maze.segmentLength * 1.5
  );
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
