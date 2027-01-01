import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import * as THREE from 'three';
import {
  buildMirrorThemeGroup, buildTraditionalThemeGroup, canStandAt, findPanelOverlaps,
  generateMirrorMaze, generateTraditionalMaze, moveWalker, rectanglePolygon, TRADITIONAL_THEMES,
} from '../src/index.js';

const entry = { x: -10, z: -6 }, exit = { x: 10, z: 6 };
const maze = generateMirrorMaze('front-royal-1', entry, exit);
const named = (group, name) => group.getObjectsByProperty('name', name);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`);
const vector = ({ x, z }, y = 0) => new THREE.Vector3(x, y, z);

function walkRoute(nodes, obstacles) {
  let point = nodes[0];
  for (const goal of nodes.slice(1)) {
    point = moveWalker(point, { x: goal.x - point.x, z: goal.z - point.z }, obstacles);
    near(point.x, goal.x);
    near(point.z, goal.z);
  }
}

test('generated approach rays hit the finite reflective faces and reflect down the next leg', () => {
  const group = buildMirrorThemeGroup(maze, 'straight-mirror');
  group.updateMatrixWorld();
  const faces = named(group, 'reflective-face');
  assert.ok(faces.length > 1);
  assert.equal(faces.length, maze.panels.length);
  for (const [index, panel] of maze.panels.entries()) {
    const i = panel.nodeIndex;
    const incoming = vector(maze.nodes[i].dirIn);
    const ray = new THREE.Raycaster(vector(maze.nodes[i - 1], 1.6), incoming);
    const hit = ray.intersectObject(group)[0];
    assert.equal(hit.object.uuid, faces[index].uuid);
    assert.ok(hit.object.isReflector);
    const normal = hit.object.getWorldDirection(new THREE.Vector3());
    near(incoming.clone().reflect(normal).distanceTo(vector(maze.nodes[i + 1].dirIn)), 0);
    // The continuation a visitor sees is impassable, including a long wheel step.
    const stopped = moveWalker(maze.nodes[i - 1], incoming.multiplyScalar(3), [panel]);
    assert.ok(canStandAt(stopped, [panel]));
    assert.ok(vector(stopped).sub(vector(panel)).dot(normal) > 0.15);
  }
});

test('even densely mirrored layouts leave the entire centerline walkable', () => {
  for (let seed = 0; seed < 100; seed++) {
    const layout = generateMirrorMaze(seed, entry, exit, { decoyEvery: 1 });
    assert.deepEqual(findPanelOverlaps(layout), []);
    walkRoute(layout.nodes, [...layout.walls, ...layout.panels]);
  }
});

test('short and coincident paths have a floor, solid boundaries and no spurious bend', () => {
  for (const x of [entry.x, entry.x + 0.5]) {
    const short = generateMirrorMaze(7, entry, { x, z: entry.z });
    assert.equal(short.panels.length, 0);
    assert.equal(short.walls.length, 4);
    const group = buildMirrorThemeGroup(short, 'straight-mirror');
    const floor = group.getObjectByName('walkway');
    floor.updateMatrixWorld();
    assert.ok(new THREE.Raycaster(vector(entry, 1), new THREE.Vector3(0, -1, 0)).intersectObject(floor).length);
    walkRoute(short.nodes, short.walls);
  }
});

test('stone arches are upright, span the route and match the advertised clearance', () => {
  const group = buildMirrorThemeGroup(maze, 'skyline-caverns');
  group.updateMatrixWorld();
  const arches = group.userData.arches;
  assert.ok(arches.length > 1);
  assert.equal(named(group, 'stone-column').length, 2 * arches.length);
  for (const arch of arches) {
    const up = new THREE.Raycaster(vector(arch), new THREE.Vector3(0, 1, 0));
    const hit = up.intersectObjects(named(group, 'arch-stone'))[0];
    assert.ok(Math.abs(hit.distance - group.userData.clearanceHeight) < 0.001, "crown within 1 mm");
  }
});

test('Front Royal has sections of paired trees, a two-foot egg on rocks and paired forward arrows', () => {
  const group = buildMirrorThemeGroup(maze, 'front-royal');
  const egg = group.getObjectByName('egg');
  near(new THREE.Box3().setFromObject(egg).getSize(new THREE.Vector3()).y, 0.6096);
  assert.ok(egg.material.emissiveIntensity > 1);
  assert.equal(named(egg.parent, 'rock').length, 10);
  assert.ok(egg.parent.position.z < 0, 'recessed into the wall');
  const legs = named(group, 'passage');
  const woods = legs.filter(leg => leg.getObjectByName('canopy'));
  assert.ok(woods.length > 1 && woods.length < legs.length);
  for (const leg of woods) {
    assert.deepEqual(named(leg, 'tree-trunk').map(t => t.position.x), [-0.6, 0.6]);
  }
  const marked = legs.filter(leg => leg.getObjectByName('red-arrow'));
  assert.ok(marked.length > 0 && marked.length < legs.length / 2);
  for (const leg of marked) {
    const arrows = named(leg, 'red-arrow');
    assert.equal(arrows.length, 2);
    for (const arrow of arrows) {
      const tip = new THREE.Vector3(0, 1, 0).applyQuaternion(arrow.quaternion).applyQuaternion(leg.quaternion);
      near(tip.distanceTo(vector(maze.nodes[legs.indexOf(leg) + 1].dirIn)), 0);
    }
  }
});

test('glass covers the corridor and contains the head and three hatchlings', () => {
  const group = buildMirrorThemeGroup(maze, 'glass-enclosed');
  const enclosure = group.getObjectByName('glass-enclosure');
  const dragons = group.getObjectByName('dragon-display-prop');
  assert.ok(group.getObjectByName('ceiling').material.transparent);
  assert.ok(enclosure.material.transparent && enclosure.material.side === THREE.DoubleSide);
  assert.equal(named(dragons, 'dragon-head').length, 1);
  assert.equal(named(dragons, 'baby-dragon').length, 3);
  group.updateMatrixWorld();
  assert.ok(new THREE.Box3().setFromObject(enclosure).containsBox(new THREE.Box3().setFromObject(dragons)));
});

test('portable truss posts flank the walk', () => {
  const posts = named(buildMirrorThemeGroup(maze, 'portable-carnival'), 'truss-post');
  assert.ok(posts.length > 0);
  for (const post of posts) near(Math.abs(post.position.x), maze.corridorWidth / 2);
});

test('traditional walls block movement while each theme keeps the solution open', () => {
  const layout = generateTraditionalMaze('walk', rectanglePolygon(12, 10), entry, exit);
  for (const theme of TRADITIONAL_THEMES) {
    const group = buildTraditionalThemeGroup(layout, theme, 'walk');
    const obstacles = group.userData.obstacles;
    walkRoute(layout.solutionPath, obstacles);
    const wall = obstacles[0];
    assert.equal(canStandAt(wall, obstacles), false);
    const start = { x: wall.x - wall.normal.x, z: wall.z - wall.normal.z };
    const stop = moveWalker(start, { x: 2 * wall.normal.x, z: 2 * wall.normal.z }, [wall]);
    assert.ok(vector(stop).sub(vector(wall)).dot(vector(wall.normal)) < 0);
    if (theme === 'corn') assert.ok(group.getObjectByName('corn-leaves').count > 0);
    if (theme === 'hay') assert.equal(group.getObjectByName('hay-wall').children[0].children.length, 2);
    if (theme === 'hedge') assert.ok(group.userData.wallHeight > 2);
  }
});

test('Pages ships the tested source modules and the reflector addon', async () => {
  for (const name of await readdir(new URL('../src/', import.meta.url))) {
    const source = await readFile(new URL('../src/' + name, import.meta.url), 'utf8');
    assert.equal(await readFile(new URL('../docs/src/' + name, import.meta.url), 'utf8'), source, name);
  }
  const addon = await readFile(new URL('../docs/vendor/addons/objects/Reflector.js', import.meta.url), 'utf8');
  assert.match(addon, /export \{ Reflector \}/);
});
