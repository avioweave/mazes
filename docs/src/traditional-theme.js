// Cosmetic theme layer over a traditional maze graph — the same corridor graph
// (generateTraditionalMaze) rendered three different ways. Theme never touches
// topology, only materials/geometry placed along closed walls.

import * as THREE from 'three';
import { rngFromSeed } from './rng.js';

const WALL_SPECS = [
  { name: 'N', dx: 0, dz: -1, along: 'x' },
  { name: 'S', dx: 0, dz: 1, along: 'x' },
  { name: 'E', dx: 1, dz: 0, along: 'z' },
  { name: 'W', dx: -1, dz: 0, along: 'z' },
];

/** Every closed-wall edge of the maze, deduplicated (each wall only emitted once). */
export function wallSegments(maze) {
  const { cells, cellSize } = maze;
  const half = cellSize / 2;
  const segs = [];
  const seen = new Set();
  for (const row of cells) {
    for (const c of row) {
      if (!c.active) continue;
      for (const w of WALL_SPECS) {
        if (c.open[w.name]) continue; // passage, not a wall
        const edgeKey = w.along === 'x'
          ? `x:${c.ix}:${Math.min(c.iz, c.iz + w.dz)}`
          : `z:${c.iz}:${Math.min(c.ix, c.ix + w.dx)}`;
        if (seen.has(edgeKey)) continue;
        seen.add(edgeKey);
        const cx = c.x + (w.dx * half);
        const cz = c.z + (w.dz * half);
        segs.push({
          x: cx, z: cz,
          length: cellSize,
          horizontal: w.along === 'x', // true: wall runs along X axis (N/S wall)
          cellIx: c.ix, cellIz: c.iz,
        });
      }
    }
  }
  return segs;
}

const THEME_HEIGHTS = { hedge: 2.2, corn: 2.8, hay: 1.6 };

/**
 * @param {ReturnType<typeof import('./traditional-maze.js').generateTraditionalMaze>} maze
 * @param {'hedge'|'corn'|'hay'} theme
 * @param {number|string} [seed]
 */
export function buildTraditionalThemeGroup(maze, theme, seed = 1) {
  if (!THEME_HEIGHTS[theme]) throw new Error(`unknown traditional theme: ${theme}`);
  const rand = rngFromSeed(seed);
  const group = new THREE.Group();
  group.name = `traditional-${theme}`;
  const segs = wallSegments(maze);
  const height = THEME_HEIGHTS[theme];

  for (const seg of segs) {
    let piece;
    if (theme === 'hedge') piece = buildHedgeSegment(seg, height);
    else if (theme === 'corn') piece = buildCornSegment(seg, height, rand);
    else piece = buildHaySegment(seg, height, rand);
    group.add(piece);
  }

  const X = { x: 1, z: 0 }, Z = { x: 0, z: 1 };
  group.userData.obstacles = segs.map(({ x, z, horizontal, length }) => ({
    x, z, tangent: horizontal ? X : Z, normal: horizontal ? Z : X,
    halfWidth: length / 2, halfThickness: { hedge: 0.25, corn: 0.15, hay: 0.4 }[theme],
  }));
  group.userData.wallHeight = height;
  group.userData.wallSegmentCount = segs.length;
  return group;
}

function buildHedgeSegment(seg, height) {
  const geo = new THREE.BoxGeometry(
    seg.horizontal ? seg.length : 0.5,
    height,
    seg.horizontal ? 0.5 : seg.length,
  );
  const mat = new THREE.MeshStandardMaterial({ color: 0x2f5c2a, roughness: 0.95 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(seg.x, height / 2, seg.z);
  mesh.name = 'hedge-wall';
  return mesh;
}

function buildCornSegment(seg, height, rand) {
  const group = new THREE.Group();
  group.name = 'corn-wall';
  const stalkCount = Math.max(4, Math.round(seg.length * 5));
  // A row of bare stalks leaves the whole solution visible. Fold tapered
  // leaves out from alternating sides of each stalk, batched per wall.
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 0.2, 0.19, -0.1, 0.22, 0.24, 0, 0.2, 0.19, 0.1, 0.46, 0.07, 0,
  ], 3));
  blade.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
  blade.computeVertexNormals();
  const leaves = new THREE.InstancedMesh(blade,
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), stalkCount * 12);
  leaves.name = 'corn-leaves';
  const leaf = new THREE.Object3D();
  group.add(leaves);
  const stalkGeo = new THREE.CylinderGeometry(0.03, 0.05, height, 5);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a9a3a, roughness: 0.9 });
  for (let i = 0; i < stalkCount; i++) {
    const t = (i + 0.5) / stalkCount - 0.5;
    const jitter = (rand() - 0.5) * 0.15;
    const mesh = new THREE.Mesh(stalkGeo, mat);
    if (seg.horizontal) {
      mesh.position.set(seg.x + t * seg.length, height / 2, seg.z + jitter);
    } else {
      mesh.position.set(seg.x + jitter, height / 2, seg.z + t * seg.length);
    }
    mesh.rotation.y = rand() * Math.PI;
    mesh.scale.y = 0.92 + rand() * 0.08;
    mesh.position.y = mesh.scale.y * height / 2;
    for (let j = 0; j < 12; j++) {
      const index = i * 12 + j;
      leaf.position.copy(mesh.position);
      leaf.position.y = (j + rand() * 0.6) * (mesh.scale.y * height - 0.25) / 12;
      leaf.rotation.set(0, (seg.horizontal ? 0 : Math.PI / 2) + (j % 2) * Math.PI + rand() - 0.5,
        rand() * 0.55 - 0.25);
      leaf.updateMatrix();
      leaves.setMatrixAt(index, leaf.matrix);
      leaves.setColorAt(index, new THREE.Color().setHSL(0.16 + rand() * 0.07, 0.58, 0.14 + rand() * 0.17));
    }
    group.add(mesh);
  }
  return group;
}

function buildHaySegment(seg, height, rand) {
  const group = new THREE.Group();
  group.name = 'hay-wall';
  const baleRadius = 0.4;
  const rows = Math.max(1, Math.round(height / (baleRadius * 2)));
  const baleCount = Math.max(1, Math.round(seg.length / (baleRadius * 1.9)));
  const length = seg.length / baleCount;
  const geo = new THREE.CylinderGeometry(baleRadius, baleRadius, length - 0.008, 14);
  const twine = new THREE.TorusGeometry(baleRadius, 0.012, 4, 14);
  const cord = new THREE.MeshStandardMaterial({ color: 0x846332 });
  const straw = [0xcaa24a, 0xc19443, 0xd7ac57].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < baleCount; i++) {
      const t = (i + 0.5) / baleCount - 0.5;
      const mesh = new THREE.Mesh(geo, straw[Math.floor(rand() * straw.length)]);
      mesh.rotation.z = Math.PI / 2;
      for (const side of [-1, 1]) {
        const tie = new THREE.Mesh(twine, cord);
        tie.rotation.x = Math.PI / 2;
        tie.position.y = side * length * 0.32;
        mesh.add(tie);
      }
      if (seg.horizontal) {
        mesh.rotation.y = 0;
        mesh.position.set(seg.x + t * seg.length, baleRadius + r * baleRadius * 2, seg.z);
      } else {
        mesh.rotation.y = Math.PI / 2;
        mesh.position.set(seg.x, baleRadius + r * baleRadius * 2, seg.z + t * seg.length);
      }
      group.add(mesh);
    }
  }
  return group;
}

export const TRADITIONAL_THEMES = Object.keys(THEME_HEIGHTS);
