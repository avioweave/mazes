// AvioWeave Mazes demo — generates a traditional or mirror maze from UI controls,
// click-to-place entry/exit on the overhead map, and toggles between a real
// overhead (top-down orbit) view and a first-person walkthrough view.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

import {
  PRESET_SHAPES, polygonBounds,
  generateTraditionalMaze, buildTraditionalThemeGroup,
  generateMirrorMaze, buildMirrorThemeGroup,
  mulberry32, hashSeed, moveWalker,
} from './src/index.js';

const main = document.querySelector('main');
const stats = document.getElementById('stats');
const hint = document.getElementById('hint');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
main.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0e11);
const sky = new THREE.HemisphereLight(0xe3edff, 0xbac49c, 1.6);
scene.add(sky);
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(10, 20, 5);
scene.add(sun);

let mazeGroup = new THREE.Group();
scene.add(mazeGroup);

let themeGroup, route, mirrorFaces, ceiling;
let currentBounds = { minX: -12, maxX: 12, minZ: -8, maxZ: 8 };
let entryPoint = { x: -10, z: -6 };
let exitPoint = { x: 10, z: 6 };

// --- Cameras ----------------------------------------------------------------

const overheadCam = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
const overheadControls = new OrbitControls(overheadCam, renderer.domElement);
overheadControls.target.set(0, 0, 0);
overheadControls.maxPolarAngle = Math.PI / 2.3; // keep it a top-down-ish view
overheadControls.enablePan = true;
overheadControls.enableDamping = true;

function resetOverheadCam() {
  const b = currentBounds;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const span = Math.max((b.maxX - b.minX) / overheadCam.aspect, b.maxZ - b.minZ, 4);
  overheadCam.position.set(cx, span * 1.3, cz + 0.01);
  overheadControls.target.set(cx, 0, cz);
  overheadCam.near = 0.1; overheadCam.far = span * 10;
  overheadCam.updateProjectionMatrix();
  overheadControls.update();
}

// Grounded first-person camera. Both input paths use the same collision sweep.
const fpCam = new THREE.PerspectiveCamera(70, 1, 0.05, 500);
const fp = {
  yaw: 0, pitch: 0,
  pos: new THREE.Vector3(0, 1.7, 0),
  moveSpeed: 3.2, // m/s, constant — never multiplied by wheel input
  keys: new Set(),
  dragging: false,
  lastX: 0, lastY: 0,
};
function fpForward() {
  return new THREE.Vector3(Math.sin(fp.yaw) * Math.cos(fp.pitch), Math.sin(fp.pitch), Math.cos(fp.yaw) * Math.cos(fp.pitch));
}
function resetFirstPersonCam() {
  dirty = true;
  const start = route[0];
  const target = route[1] ?? start;
  fp.pos.set(start.x, 1.7, start.z);
  fp.yaw = Math.atan2(target.x - start.x, target.z - start.z);
  fp.pitch = -0.14;
  applyFpCamera();
}
function applyFpCamera() {
  fpCam.position.copy(fp.pos);
  const f = fpForward();
  fpCam.lookAt(fp.pos.x + f.x, fp.pos.y + f.y, fp.pos.z + f.z);
}

// Geometry and lights are static between generations. Reuse the last frame
// while idle instead of redrawing every reflection on every animation tick.
let dirty = true;
overheadControls.addEventListener('change', () => { dirty = true; });
let activeCam = overheadCam;
let mode = 'overhead';

function setMode(next) {
  dirty = true;
  mode = next;
  fp.keys.clear();
  fp.dragging = false;
  if (ceiling) ceiling.visible = mode === 'firstPerson';
  if (mirrorFaces) mirrorFaces.visible = mode === 'firstPerson';
  document.getElementById('viewOverhead').classList.toggle('active', mode === 'overhead');
  document.getElementById('viewFirstPerson').classList.toggle('active', mode === 'firstPerson');
  if (mode === 'overhead') {
    activeCam = overheadCam;
    overheadControls.enabled = true;
    hint.textContent = 'Click the overhead map to place entry/exit, then Generate.';
  } else {
    activeCam = fpCam;
    overheadControls.enabled = false;
    hint.textContent = 'WASD or arrows to walk · Drag to look · Wheel to step · R to restart';
  }
}
document.getElementById('viewOverhead').addEventListener('click', () => setMode('overhead'));
document.getElementById('viewFirstPerson').addEventListener('click', () => setMode('firstPerson'));

// --- First-person input handlers --------------------------------------------

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (mode !== 'firstPerson') return;
  fp.dragging = true; fp.lastX = e.clientX; fp.lastY = e.clientY;
});
window.addEventListener('pointerup', () => { fp.dragging = false; });
window.addEventListener('pointermove', (e) => {
  if (mode !== 'firstPerson' || !fp.dragging) return;
  const dx = e.clientX - fp.lastX, dy = e.clientY - fp.lastY;
  fp.lastX = e.clientX; fp.lastY = e.clientY;
  dirty = true;
  fp.yaw -= dx * 0.004;
  fp.pitch = Math.max(-1.3, Math.min(1.3, fp.pitch - dy * 0.004));
});
window.addEventListener('blur', () => fp.keys.clear());
window.addEventListener('keydown', (e) => {
  if (mode !== 'firstPerson' || e.target.matches('input,select') || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === 'r') resetFirstPersonCam();
  if (key.startsWith('arrow')) e.preventDefault();
  fp.keys.add(key);
});
window.addEventListener('keyup', (e) => fp.keys.delete(e.key.toLowerCase()));
renderer.domElement.addEventListener('wheel', (e) => {
  if (mode !== 'firstPerson') return;
  e.preventDefault();
  // Dolly along the forward vector; a fixed step per tick, not a speed multiplier.
  const step = Math.max(-0.6, Math.min(0.6, -e.deltaY * 0.0015));
  walk(new THREE.Vector3(Math.sin(fp.yaw), 0, Math.cos(fp.yaw)).multiplyScalar(step));
}, { passive: false });

function walk(delta) {
  const { x, z } = moveWalker(fp.pos, delta, themeGroup.userData.obstacles);
  if (fp.pos.x !== x || fp.pos.z !== z) dirty = true;
  fp.pos.set(x, fp.pos.y, z);
}

function updateFirstPerson(dt) {
  if (mode !== 'firstPerson') return;
  const f = new THREE.Vector3(Math.sin(fp.yaw), 0, Math.cos(fp.yaw));
  const right = new THREE.Vector3(-f.z, 0, f.x);
  const move = new THREE.Vector3();
  if (fp.keys.has('w') || fp.keys.has('arrowup')) move.add(f);
  if (fp.keys.has('s') || fp.keys.has('arrowdown')) move.sub(f);
  if (fp.keys.has('d') || fp.keys.has('arrowright')) move.add(right);
  if (fp.keys.has('a') || fp.keys.has('arrowleft')) move.sub(right);
  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(fp.moveSpeed * dt);
    walk(move);
  }
  if (!dirty) return;
  const arches = themeGroup.userData.arches ?? [];
  const distance = Math.min(...arches.map(a => Math.hypot(fp.pos.x - a.x, fp.pos.z - a.z)));
  fp.pos.y = 1.7 - 0.18 * (1 - THREE.MathUtils.smoothstep(distance, 0.2, 0.7));
  if (mirrorFaces) {
    for (const face of mirrorFaces.children) face.visible = fp.pos.distanceToSquared(face.position) < 36;
  }
  applyFpCamera();
}

// --- Overhead click-to-place entry/exit -------------------------------------

const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();
renderer.domElement.addEventListener('click', (e) => {
  if (mode !== 'overhead') return;
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, overheadCam);
  const hitPoint = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return;
  const which = document.querySelector('input[name=placeMode]:checked').value;
  if (which === 'entry') entryPoint = { x: hitPoint.x, z: hitPoint.z };
  else exitPoint = { x: hitPoint.x, z: hitPoint.z };
  updateEntryExitLabels();
});

function updateEntryExitLabels() {
  document.getElementById('entryLabel').textContent = `(${entryPoint.x.toFixed(1)}, ${entryPoint.z.toFixed(1)})`;
  document.getElementById('exitLabel').textContent = `(${exitPoint.x.toFixed(1)}, ${exitPoint.z.toFixed(1)})`;
}

// --- Maze type toggle ---------------------------------------------------------

for (const radio of document.querySelectorAll('input[name=mazeType]')) {
  radio.addEventListener('change', () => {
    const isTraditional = document.querySelector('input[name=mazeType]:checked').value === 'traditional';
    document.getElementById('traditionalOptions').style.display = isTraditional ? '' : 'none';
    document.getElementById('mirrorOptions').style.display = isTraditional ? 'none' : '';
  });
}

// --- Generate ------------------------------------------------------------------

function addGroundQuad(bounds, color = 0x1a2018) {
  const w = (bounds.maxX - bounds.minX) + 2, d = (bounds.maxZ - bounds.minZ) + 2;
  const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(cx, -0.01, cz);
  return mesh;
}

function markPoint(p, color) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 }));
  mesh.position.set(p.x, 0.3, p.z);
  return mesh;
}

function generate() {
  scene.remove(mazeGroup);
  mazeGroup.traverse(obj => {
    obj.geometry?.dispose();
    if (obj.isReflector || obj.isInstancedMesh) obj.dispose();
    if (!obj.isReflector) obj.material?.dispose();
  });
  mazeGroup = new THREE.Group();
  const seed = document.getElementById('seedInput').value || 'seed';
  const mazeType = document.querySelector('input[name=mazeType]:checked').value;

  const dark = mazeType === 'mirror' && document.getElementById('darkMode').checked;
  sun.intensity = dark ? 0.06 : 1.1;
  sky.intensity = dark ? 0.1 : 1.6;
  scene.background.set(mazeType === 'traditional' ? 0x9dbdd1 : 0x0c0e11);

  if (mazeType === 'traditional') {
    const shapeKey = document.getElementById('shapeSelect').value;
    const theme = document.getElementById('traditionalTheme').value;
    const braid = parseFloat(document.getElementById('braid').value);
    const polygon = PRESET_SHAPES[shapeKey](mulberry32(hashSeed(seed)));
    currentBounds = polygonBounds(polygon);
    const maze = generateTraditionalMaze(seed, polygon, entryPoint, exitPoint, { cellSize: 2, braid });
    const group = buildTraditionalThemeGroup(maze, theme, hashSeed(seed + ':theme'));
    themeGroup = group;
    mazeGroup.add(group);
    mazeGroup.add(addGroundQuad(currentBounds));
    mazeGroup.add(markPoint({ x: maze.entryCell.x, z: maze.entryCell.z }, 0x33dd66));
    mazeGroup.add(markPoint({ x: maze.exitCell.x, z: maze.exitCell.z }, 0xdd3333));
    stats.textContent = [
      `Traditional maze — ${shapeKey} outline, "${theme}" theme`,
      `grid: ${maze.gridW}x${maze.gridH}, active cells: ${maze.activeCells.length}`,
      `braid: ${braid}, solution path length: ${maze.solutionPath.length} cells`,
      `wall segments: ${group.userData.wallSegmentCount}, wall height: ${group.userData.wallHeight}m`,
    ].join('\n');
    route = maze.solutionPath;
  } else {
    const theme = document.getElementById('mirrorTheme').value;
    const maze = generateMirrorMaze(seed, entryPoint, exitPoint);
    const group = buildMirrorThemeGroup(maze, theme, { seed: hashSeed(seed + ':theme'), dark });
    themeGroup = group;
    mazeGroup.add(group);
    const b = polygonBounds(maze.nodes.flatMap(p => [
      { x: p.x - 2, z: p.z - 2 }, { x: p.x + 2, z: p.z + 2 },
    ]));
    currentBounds = b;
    mazeGroup.add(addGroundQuad(b, dark ? 0x05070a : 0x11141a));
    mazeGroup.add(markPoint(entryPoint, 0x33dd66));
    mazeGroup.add(markPoint(exitPoint, 0xdd3333));
    stats.textContent = [
      `Mirror maze — "${theme}" variant${dark ? ' (dark section)' : ''}`,
      `path nodes: ${maze.nodes.length}, mirror panels placed: ${maze.panels.length}`,
      `clearance height: ${group.userData.clearanceHeight}m${theme === 'skyline-caverns' ? ' (duck-under arches)' : ''}`,
      `connected entry->exit: ${maze.reached}`,
    ].join('\n');
    route = maze.nodes;
  }

  scene.add(mazeGroup);
  resetOverheadCam();
  mirrorFaces = themeGroup.getObjectByName('mirror-faces');
  ceiling = themeGroup.getObjectByName('ceiling');
  resetFirstPersonCam();
  setMode(mode);
}

document.getElementById('regen').addEventListener('click', generate);
document.getElementById('newSeed').addEventListener('click', () => {
  document.getElementById('seedInput').value = `seed-${Math.floor(Math.random() * 1e6)}`;
  generate();
});

// --- Resize + render loop -----------------------------------------------------

function resize() {
  const w = main.clientWidth, h = main.clientHeight;
  dirty = true;
  renderer.setSize(w, h);
  for (const cam of [overheadCam, fpCam]) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
}
window.addEventListener('resize', resize);
resize();

let lastT = performance.now();
function tick(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000);
  lastT = t;
  if (mode === 'overhead') overheadControls.update();
  else updateFirstPerson(dt);
  if (dirty) {
    renderer.render(scene, activeCam);
    dirty = false;
  }
  requestAnimationFrame(tick);
}

updateEntryExitLabels();
generate();
requestAnimationFrame(tick);
