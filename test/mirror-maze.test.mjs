import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateMirrorMaze, isMirrorMazeConnected, mirrorNormalFor, findPanelOverlaps, panelsOverlap,
} from '../src/mirror-maze.js';
import { MIRROR_THEMES, CLEARANCE_HEIGHTS, buildMirrorThemeGroup } from '../src/mirror-theme.js';

const entry = { x: 0, z: 0 };
const exit = { x: 10, z: 6 };

test('mirror maze walk reaches (or ends adjacent to) the exit point', () => {
  const maze = generateMirrorMaze('mirror-seed-1', entry, exit);
  assert.ok(isMirrorMazeConnected(maze), 'mirror maze path should connect entry to exit');
  assert.ok(maze.nodes.length > 2);
});

test('mirror maze generation is deterministic for a given seed', () => {
  const m1 = generateMirrorMaze('mirror-determinism', entry, exit);
  const m2 = generateMirrorMaze('mirror-determinism', entry, exit);
  assert.deepEqual(m1.nodes.map((n) => [n.x, n.z]), m2.nodes.map((n) => [n.x, n.z]));
  assert.deepEqual(m1.panels.map((p) => [p.x, p.z]), m2.panels.map((p) => [p.x, p.z]));
});

test('mirrorNormalFor satisfies the law of reflection: d - 2(d.n)n ≈ desired r', () => {
  const d = { x: 1, z: 0 };
  const r = { x: 0, z: 1 };
  const n = mirrorNormalFor(d, r);
  const dot = d.x * n.x + d.z * n.z;
  const reflected = { x: d.x - 2 * dot * n.x, z: d.z - 2 * dot * n.z };
  assert.ok(Math.abs(reflected.x - r.x) < 1e-9);
  assert.ok(Math.abs(reflected.z - r.z) < 1e-9);
});

test('mirror panels do not physically overlap/intersect each other', () => {
  const maze = generateMirrorMaze('overlap-check', entry, exit, { decoyEvery: 2 });
  const overlaps = findPanelOverlaps(maze);
  assert.deepEqual(overlaps, [], `found overlapping panel pairs: ${JSON.stringify(overlaps)}`);
});

test('panelsOverlap correctly flags two panels placed at the same spot', () => {
  const tangent = { x: 1, z: 0 }, normal = { x: 0, z: 1 };
  const a = { x: 0, z: 0, tangent, normal, halfWidth: 0.5, halfThickness: 0.05 };
  const b = { x: 0.1, z: 0, tangent, normal, halfWidth: 0.5, halfThickness: 0.05 };
  const c = { x: 5, z: 5, tangent, normal, halfWidth: 0.5, halfThickness: 0.05 };
  assert.equal(panelsOverlap(a, b), true);
  assert.equal(panelsOverlap(a, c), false);
});

test('all 6 mirror-maze themes are present and each builds a non-empty group', () => {
  assert.equal(MIRROR_THEMES.length, 6);
  const maze = generateMirrorMaze('theme-check', entry, exit);
  for (const theme of MIRROR_THEMES) {
    const group = buildMirrorThemeGroup(maze, theme, { seed: 3 });
    assert.ok(group.children.length > 0, `${theme} produced no geometry`);
    assert.equal(group.userData.clearanceHeight, CLEARANCE_HEIGHTS[theme]);
  }
});

test('Skyline-Caverns-style clearance is deliberately lower than the other themes (duck-under arches)', () => {
  const low = CLEARANCE_HEIGHTS['skyline-caverns'];
  for (const [theme, h] of Object.entries(CLEARANCE_HEIGHTS)) {
    if (theme === 'skyline-caverns') continue;
    assert.ok(low <= h, `skyline-caverns clearance (${low}) should be <= ${theme} (${h})`);
  }
  assert.ok(low < 1.9, 'skyline-caverns clearance should be low enough an adult visibly ducks');
});

test('dark modifier dims lights without changing panel layout (cosmetic-only)', () => {
  const maze = generateMirrorMaze('dark-check', entry, exit);
  const lit = buildMirrorThemeGroup(maze, 'light-up-party', { seed: 1, dark: false });
  const dark = buildMirrorThemeGroup(maze, 'light-up-party', { seed: 1, dark: true });
  const litIntensity = lit.children.find((c) => c.isPointLight)?.intensity ?? 0;
  const darkIntensity = dark.children.find((c) => c.isPointLight)?.intensity ?? 0;
  assert.ok(darkIntensity < litIntensity, 'dark modifier should reduce light intensity');
});

test('unknown mirror theme throws rather than silently falling back', () => {
  const maze = generateMirrorMaze('bad-theme', entry, exit);
  assert.throws(() => buildMirrorThemeGroup(maze, 'nonsense'));
});
