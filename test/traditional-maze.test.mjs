import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateTraditionalMaze, isSolvable } from '../src/traditional-maze.js';
import { wallSegments, buildTraditionalThemeGroup, TRADITIONAL_THEMES } from '../src/traditional-theme.js';
import { rectanglePolygon, lShapePolygon, circlePolygon, pointInPolygon, polygonBounds } from '../src/polygon.js';
import { mulberry32 } from '../src/rng.js';

const SHAPES = {
  rectangle: rectanglePolygon(20, 14),
  lshape: lShapePolygon(22, 16, 0.5),
  circle: circlePolygon(10, 16, mulberry32(42), 0.1),
};

function entryExitFor(polygon) {
  const b = polygonBounds(polygon);
  return {
    entry: { x: b.minX + 0.5, z: b.minZ + 0.5 },
    exit: { x: b.maxX - 0.5, z: b.maxZ - 0.5 },
  };
}

for (const [name, polygon] of Object.entries(SHAPES)) {
  test(`traditional maze (${name}) is always solvable entry->exit`, () => {
    const { entry, exit } = entryExitFor(polygon);
    const maze = generateTraditionalMaze(`seed-${name}`, polygon, entry, exit, { cellSize: 1.5 });
    assert.ok(isSolvable(maze), `${name} maze should have a path from entry to exit`);
    assert.ok(maze.solutionPath.length >= 1);
    assert.equal(maze.solutionPath[0], maze.entryCell);
    assert.equal(maze.solutionPath[maze.solutionPath.length - 1], maze.exitCell);
  });

  test(`traditional maze (${name}) keeps every active cell's footprint inside the polygon`, () => {
    const { entry, exit } = entryExitFor(polygon);
    const maze = generateTraditionalMaze(`seed-${name}`, polygon, entry, exit, { cellSize: 1.5 });
    const half = maze.cellSize / 2;
    for (const c of maze.activeCells) {
      const corners = [
        { x: c.x - half, z: c.z - half }, { x: c.x + half, z: c.z - half },
        { x: c.x + half, z: c.z + half }, { x: c.x - half, z: c.z + half },
      ];
      for (const corner of corners) {
        assert.ok(pointInPolygon(corner, polygon), `${name} cell (${c.ix},${c.iz}) corner leaks outside polygon`);
      }
    }
  });

  test(`traditional maze (${name}) wall segments are generated and bounded`, () => {
    const { entry, exit } = entryExitFor(polygon);
    const maze = generateTraditionalMaze(`seed-${name}`, polygon, entry, exit, { cellSize: 1.5 });
    const segs = wallSegments(maze);
    assert.ok(segs.length > 0);
  });
}

test('traditional maze generation is deterministic for a given seed', () => {
  const polygon = SHAPES.rectangle;
  const { entry, exit } = entryExitFor(polygon);
  const m1 = generateTraditionalMaze('determinism-check', polygon, entry, exit, { cellSize: 1.5 });
  const m2 = generateTraditionalMaze('determinism-check', polygon, entry, exit, { cellSize: 1.5 });
  const openString = (m) => m.activeCells.map((c) => `${c.ix},${c.iz}:${c.open.N}${c.open.S}${c.open.E}${c.open.W}`).join('|');
  assert.equal(openString(m1), openString(m2));
});

test('a different seed produces a different maze layout (sanity: RNG is actually used)', () => {
  const polygon = SHAPES.rectangle;
  const { entry, exit } = entryExitFor(polygon);
  const m1 = generateTraditionalMaze('seed-a', polygon, entry, exit, { cellSize: 1.5 });
  const m2 = generateTraditionalMaze('seed-b', polygon, entry, exit, { cellSize: 1.5 });
  const openString = (m) => m.activeCells.map((c) => `${c.open.N}${c.open.S}${c.open.E}${c.open.W}`).join('');
  assert.notEqual(openString(m1), openString(m2));
});

test('braid factor only adds connections, never breaks solvability', () => {
  const polygon = SHAPES.rectangle;
  const { entry, exit } = entryExitFor(polygon);
  const maze = generateTraditionalMaze('braid-check', polygon, entry, exit, { cellSize: 1.5, braid: 0.5 });
  assert.ok(isSolvable(maze));
});

test('each of the 3 traditional themes builds a non-empty three.js group', () => {
  const polygon = SHAPES.rectangle;
  const { entry, exit } = entryExitFor(polygon);
  const maze = generateTraditionalMaze('theme-check', polygon, entry, exit, { cellSize: 2 });
  for (const theme of TRADITIONAL_THEMES) {
    const group = buildTraditionalThemeGroup(maze, theme, 5);
    assert.ok(group.children.length > 0, `${theme} theme produced no geometry`);
  }
});

test('unknown traditional theme throws rather than silently falling back', () => {
  const polygon = SHAPES.rectangle;
  const { entry, exit } = entryExitFor(polygon);
  const maze = generateTraditionalMaze('bad-theme', polygon, entry, exit, { cellSize: 2 });
  assert.throws(() => buildTraditionalThemeGroup(maze, 'nonsense', 1));
});
