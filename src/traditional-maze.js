// Traditional (hedge / corn-field / hay-bale) maze generator.
//
// Algorithm: recursive backtracker (iterative, stack-based) over a square grid of
// cells, where only cells whose full footprint (all 4 corners + center) lies inside
// the input polygon are "active" and eligible to be carved. This is what keeps every
// corridor inside the outline — a cell is never carved if any part of it would poke
// outside the shape. Carving the spanning tree from the recursive backtracker
// guarantees exactly one path exists between any two active cells (a tree has a
// unique path between any two nodes); an optional `braid` factor afterwards removes
// some extra walls between already-connected cells to add loops without breaking
// entry->exit reachability (reachability can only improve when you add edges to an
// already-connected graph).

import { mulberry32, hashSeed } from './rng.js';
import { pointInPolygon, polygonBounds, nearestPoint } from './polygon.js';

const DIRS = [
  { name: 'N', dx: 0, dz: -1, opp: 'S' },
  { name: 'S', dx: 0, dz: 1, opp: 'N' },
  { name: 'E', dx: 1, dz: 0, opp: 'W' },
  { name: 'W', dx: -1, dz: 0, opp: 'E' },
];

function cellFullyInside(cx, cz, half, polygon) {
  const corners = [
    { x: cx - half, z: cz - half }, { x: cx + half, z: cz - half },
    { x: cx + half, z: cz + half }, { x: cx - half, z: cz + half },
    { x: cx, z: cz },
  ];
  return corners.every((p) => pointInPolygon(p, polygon));
}

/**
 * @param {number|string} seed
 * @param {{x:number,z:number}[]} polygon simple outline, XZ plane
 * @param {{x:number,z:number}} entryPoint approximate entry location
 * @param {{x:number,z:number}} exitPoint approximate exit location
 * @param {{cellSize?:number, braid?:number}} [options]
 */
export function generateTraditionalMaze(seed, polygon, entryPoint, exitPoint, options = {}) {
  const cellSize = options.cellSize ?? 2;
  const braid = Math.max(0, Math.min(1, options.braid ?? 0));
  const rand = mulberry32(typeof seed === 'number' ? seed >>> 0 : hashSeed(seed));

  const bounds = polygonBounds(polygon);
  const gridW = Math.max(1, Math.ceil(bounds.width / cellSize));
  const gridH = Math.max(1, Math.ceil(bounds.depth / cellSize));
  const half = cellSize / 2;

  /** @type {any[][]} */
  const cells = [];
  for (let iz = 0; iz < gridH; iz++) {
    const row = [];
    for (let ix = 0; ix < gridW; ix++) {
      const x = bounds.minX + (ix + 0.5) * cellSize;
      const z = bounds.minZ + (iz + 0.5) * cellSize;
      const active = cellFullyInside(x, z, half, polygon);
      row.push({ ix, iz, x, z, active, open: { N: false, S: false, E: false, W: false }, visited: false });
    }
    cells.push(row);
  }

  const activeCells = [];
  for (const row of cells) for (const c of row) if (c.active) activeCells.push(c);
  if (activeCells.length === 0) {
    throw new Error('generateTraditionalMaze: no grid cell fits entirely inside the polygon — lower cellSize');
  }

  const snap = (point) => nearestPoint(point, activeCells);
  const entryCell = snap(entryPoint);
  const exitCell = snap(exitPoint);

  const at = (ix, iz) => (iz >= 0 && iz < gridH && ix >= 0 && ix < gridW ? cells[iz][ix] : null);

  // --- Recursive backtracker (iterative) -----------------------------------
  const stack = [entryCell];
  entryCell.visited = true;
  const parentOf = new Map();
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const neighbors = DIRS
      .map((d) => ({ d, cell: at(cur.ix + d.dx, cur.iz + d.dz) }))
      .filter(({ cell }) => cell && cell.active && !cell.visited);
    if (neighbors.length === 0) {
      stack.pop();
      continue;
    }
    const idx = Math.floor(rand() * neighbors.length) % neighbors.length;
    const { d, cell: next } = neighbors[idx];
    cur.open[d.name] = true;
    next.open[d.opp] = true;
    next.visited = true;
    parentOf.set(next, cur);
    stack.push(next);
  }

  // --- Braid pass: open some extra walls between already-reachable cells ---
  if (braid > 0) {
    for (const c of activeCells) {
      for (const d of DIRS) {
        if (c.open[d.name]) continue;
        const nb = at(c.ix + d.dx, c.iz + d.dz);
        if (!nb || !nb.active) continue;
        if (rand() < braid) {
          c.open[d.name] = true;
          nb.open[d.opp] = true;
        }
      }
    }
  }

  // Unique spanning-tree path from entry to exit (BFS over the tree edges we recorded).
  const solutionPath = reconstructTreePath(entryCell, exitCell, parentOf);

  return {
    cellSize, gridW, gridH, bounds, polygon,
    cells, activeCells, entryCell, exitCell, solutionPath,
    braid,
  };
}

function reconstructTreePath(entryCell, exitCell, parentOf) {
  // exitCell must be reachable since the backtracker visits every active cell
  // connected to entryCell by construction (it only stops when every reachable
  // cell has been visited) — walk parent pointers up from exitCell to entryCell.
  const path = [exitCell];
  let cur = exitCell;
  while (cur !== entryCell) {
    const p = parentOf.get(cur);
    if (!p) break; // disconnected component — solvable() test will catch this
    path.push(p);
    cur = p;
  }
  path.reverse();
  return path;
}

/** BFS solvability check used by tests: is there any open-wall path from entry to exit? */
export function isSolvable(maze) {
  const { entryCell, exitCell, gridW, gridH, cells } = maze;
  const seen = new Set([key(entryCell)]);
  const queue = [entryCell];
  while (queue.length) {
    const c = queue.shift();
    if (c === exitCell) return true;
    for (const d of DIRS) {
      if (!c.open[d.name]) continue;
      const nb = cells[c.iz + d.dz]?.[c.ix + d.dx];
      if (nb && !seen.has(key(nb))) { seen.add(key(nb)); queue.push(nb); }
    }
  }
  return seen.has(key(exitCell));
}

function key(c) { return `${c.ix},${c.iz}`; }

export { DIRS as TRADITIONAL_DIRS };
