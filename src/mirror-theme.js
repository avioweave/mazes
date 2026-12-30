// Six real-world mirror-maze variants Lewis named, as cosmetic/geometry themes
// over the same reflection-planned layout generator (mirror-maze.js). Each theme
// also declares its ceiling clearance height, validated by tests against the
// mirror-panel layout (e.g. Skyline-Caverns-style arches are deliberately low
// enough that a tall adult has to duck).

import * as THREE from 'three';
import { mulberry32 } from './rng.js';

export const MIRROR_THEMES = [
  'skyline-caverns', 'straight-mirror', 'light-up-party',
  'front-royal', 'glass-enclosed', 'portable-carnival',
];

// Clearance height = the usable headroom under the lowest feature (an arch crown,
// a truss, a glass ceiling panel) — NOT the wall height. Average adult height is
// ~1.75m; anything below ~1.9m means a tall visitor visibly has to duck.
export const CLEARANCE_HEIGHTS = {
  'skyline-caverns': 1.85,   // stone arches — duck a little, per Lewis's description
  'straight-mirror': 2.3,
  'light-up-party': 2.3,
  'front-royal': 2.4,        // canopy overhead, but no low archway to duck under
  'glass-enclosed': 2.2,
  'portable-carnival': 2.0,  // compact truss-based temporary structure
};

const MIRROR_MAT = new THREE.MeshStandardMaterial({
  color: 0xdfefff, metalness: 0.9, roughness: 0.05, envMapIntensity: 1,
});

function panelMesh(panel, height) {
  const geo = new THREE.BoxGeometry(panel.halfWidth * 2, height, panel.halfThickness * 2);
  const mesh = new THREE.Mesh(geo, MIRROR_MAT);
  mesh.position.set(panel.x, height / 2, panel.z);
  mesh.lookAt(panel.x + panel.normal.x, height / 2, panel.z + panel.normal.z);
  mesh.name = 'mirror-panel';
  return mesh;
}

function floorNodes(maze, width) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, maze.segmentLength * 1.05);
  for (const node of maze.nodes) {
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3a3a3f, roughness: 1 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(node.x, 0, node.z);
    const angle = Math.atan2(node.dirIn.x, node.dirIn.z);
    mesh.rotation.z = -angle;
    group.add(mesh);
  }
  return group;
}

/** The 2-foot glowing egg on a ring of small rocks — the Front-Royal prop named explicitly. */
export function buildGlowingEggProp(rand) {
  const group = new THREE.Group();
  group.name = 'glowing-egg-prop';
  const eggGeo = new THREE.SphereGeometry(0.3, 16, 16);
  eggGeo.scale(1, 1.3, 1); // ~0.6m tall ≈ 2 ft
  const eggMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c0, emissive: 0xffdd77, emissiveIntensity: 1.4, roughness: 0.3,
  });
  const egg = new THREE.Mesh(eggGeo, eggMat);
  egg.position.y = 0.4;
  group.add(egg);
  const light = new THREE.PointLight(0xffdd77, 1.2, 2.5);
  light.position.y = 0.4;
  group.add(light);
  const rockGeo = new THREE.DodecahedronGeometry(0.1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6b66, roughness: 1 });
  const rockCount = 10;
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(Math.cos(a) * 0.45, 0.08, Math.sin(a) * 0.45);
    rock.scale.setScalar(0.7 + (rand ? rand() : 0.5) * 0.6);
    group.add(rock);
  }
  return group;
}

/** The dragon head with baby dragons — the glass-enclosed display piece named explicitly. */
export function buildDragonDisplayProp(rand) {
  const group = new THREE.Group();
  group.name = 'dragon-display-prop';
  const scaleMat = new THREE.MeshStandardMaterial({ color: 0x2e6b4f, roughness: 0.6, metalness: 0.2 });
  const headGeo = new THREE.ConeGeometry(0.28, 0.6, 6);
  const head = new THREE.Mesh(headGeo, scaleMat);
  head.rotation.x = Math.PI / 2;
  head.position.y = 0.5;
  group.add(head);
  const hornGeo = new THREE.ConeGeometry(0.04, 0.18, 4);
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, scaleMat);
    horn.position.set(side * 0.12, 0.72, -0.05);
    horn.rotation.x = -0.3;
    group.add(horn);
  }
  const babyGeo = new THREE.ConeGeometry(0.1, 0.22, 6);
  const babyCount = 3;
  for (let i = 0; i < babyCount; i++) {
    const baby = new THREE.Mesh(babyGeo, scaleMat);
    const a = (i / babyCount) * Math.PI * 2;
    baby.rotation.x = Math.PI / 2;
    baby.position.set(Math.cos(a) * 0.3, 0.18, Math.sin(a) * 0.3 + 0.35);
    baby.scale.setScalar(0.6 + (rand ? rand() : 0.5) * 0.3);
    group.add(baby);
  }
  return group;
}

function buildArches(maze, clearance) {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a867d, roughness: 1 });
  const colGeo = new THREE.CylinderGeometry(0.18, 0.2, clearance, 10);
  const archGeo = new THREE.TorusGeometry(maze.corridorWidth / 2, 0.14, 8, 12, Math.PI);
  for (const node of maze.nodes.filter((_, i) => i % 2 === 0)) {
    const angle = Math.atan2(node.dirIn.x, node.dirIn.z);
    const perp = { x: Math.cos(angle), z: -Math.sin(angle) };
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(colGeo, stoneMat);
      col.position.set(node.x + perp.x * side * maze.corridorWidth / 2, clearance / 2, node.z + perp.z * side * maze.corridorWidth / 2);
      group.add(col);
    }
    const arch = new THREE.Mesh(archGeo, stoneMat);
    arch.position.set(node.x, clearance, node.z);
    arch.rotation.z = Math.PI;
    arch.rotation.y = -angle;
    group.add(arch);
  }
  return group;
}

function buildTrussFrame(maze, clearance) {
  const group = new THREE.Group();
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.6, roughness: 0.4 });
  const barGeo = new THREE.CylinderGeometry(0.04, 0.04, clearance, 6);
  for (const node of maze.nodes.filter((_, i) => i % 2 === 0)) {
    const bar = new THREE.Mesh(barGeo, trussMat);
    bar.position.set(node.x, clearance / 2, node.z);
    group.add(bar);
  }
  return group;
}

function buildTreeCanopySection(maze, rand) {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2e5a2a, roughness: 0.9 });
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.18, 2.4, 8);
  const canopyGeo = new THREE.SphereGeometry(1.1, 10, 8);
  const treeNodes = maze.nodes.filter((_, i) => i % 3 === 0);
  for (const node of treeNodes) {
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(node.x, 1.2, node.z);
    group.add(trunk);
  }
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(treeNodes[0]?.x ?? 0, 2.6, treeNodes[0]?.z ?? 0);
  canopy.scale.set(2.2, 0.6, 1.6);
  group.add(canopy);
  return group;
}

/** Sparse red floor-arrow decals — decorative wayfinding hints, not a guaranteed solve-assist. */
function buildArrowDecals(maze, rand, chance = 0.12) {
  const group = new THREE.Group();
  group.name = 'arrow-decals';
  const geo = new THREE.ConeGeometry(0.08, 0.2, 3);
  const mat = new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.6 });
  for (const node of maze.nodes) {
    if (rand() > chance) continue;
    const arrow = new THREE.Mesh(geo, mat);
    arrow.rotation.x = -Math.PI / 2;
    const angle = Math.atan2(node.dirIn.x, node.dirIn.z);
    arrow.rotation.z = -angle;
    arrow.position.set(node.x, 0.01, node.z);
    group.add(arrow);
  }
  return group;
}

function applyGlassEnclosure(group, maze) {
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff, transparent: true, opacity: 0.25, roughness: 0.05,
    metalness: 0, transmission: 0.6, thickness: 0.05,
  });
  const n = maze.nodes.length;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(maze.corridorWidth + 0.4, CLEARANCE_HEIGHTS['glass-enclosed'], maze.segmentLength * n * 0.4),
    glassMat,
  );
  const mid = maze.nodes[Math.floor(n / 2)];
  box.position.set(mid.x, CLEARANCE_HEIGHTS['glass-enclosed'] / 2, mid.z);
  box.name = 'glass-enclosure';
  group.add(box);
}

/**
 * @param {ReturnType<typeof import('./mirror-maze.js').generateMirrorMaze>} maze
 * @param {string} theme one of MIRROR_THEMES
 * @param {{seed?:number|string, dark?:boolean}} [options] `dark` is the independent
 *   dim-lighting modifier Lewis described as its own mood, not a 7th theme.
 */
export function buildMirrorThemeGroup(maze, theme, options = {}) {
  if (!MIRROR_THEMES.includes(theme)) throw new Error(`unknown mirror theme: ${theme}`);
  const rand = mulberry32(typeof options.seed === 'number' ? options.seed >>> 0 : 7);
  const clearance = CLEARANCE_HEIGHTS[theme];
  const group = new THREE.Group();
  group.name = `mirror-${theme}`;
  group.userData.clearanceHeight = clearance;
  group.userData.dark = !!options.dark;

  group.add(floorNodes(maze, maze.corridorWidth));
  for (const panel of maze.panels) group.add(panelMesh(panel, clearance));

  if (theme === 'skyline-caverns') {
    group.add(buildArches(maze, clearance));
  } else if (theme === 'straight-mirror') {
    // plain upright panels with thin connector strips, no columns/arches
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.4, roughness: 0.6 });
    const stripGeo = new THREE.BoxGeometry(0.06, clearance, 0.06);
    for (const panel of maze.panels) {
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(panel.x + panel.tangent.x * panel.halfWidth, clearance / 2, panel.z + panel.tangent.z * panel.halfWidth);
      group.add(strip);
    }
  } else if (theme === 'light-up-party') {
    const colors = [0xff3b6b, 0x3bb0ff, 0xffe23b, 0x7bff3b];
    maze.nodes.forEach((node, i) => {
      const light = new THREE.PointLight(colors[i % colors.length], 1.1, 3.5);
      light.position.set(node.x, clearance * 0.7, node.z);
      group.add(light);
    });
  } else if (theme === 'front-royal') {
    group.add(buildTreeCanopySection(maze, rand));
    const egg = buildGlowingEggProp(rand);
    const propNode = maze.nodes[Math.floor(maze.nodes.length * 0.6)];
    if (propNode) egg.position.set(propNode.x + 0.6, 0, propNode.z);
    group.add(egg);
    group.add(buildArrowDecals(maze, rand, 0.12));
  } else if (theme === 'glass-enclosed') {
    applyGlassEnclosure(group, maze);
    const dragon = buildDragonDisplayProp(rand);
    const propNode = maze.nodes[Math.floor(maze.nodes.length / 2)];
    if (propNode) dragon.position.set(propNode.x, 0, propNode.z);
    group.add(dragon);
  } else if (theme === 'portable-carnival') {
    group.add(buildTrussFrame(maze, clearance));
  }

  if (options.dark) {
    group.traverse((obj) => {
      if (obj.isPointLight) obj.intensity *= 0.3;
    });
    group.add(new THREE.AmbientLight(0x202030, 0.15));
  } else {
    group.add(new THREE.AmbientLight(0x404050, 0.5));
  }

  return group;
}
