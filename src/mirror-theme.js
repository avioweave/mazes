import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { rngFromSeed } from './rng.js';

export const CLEARANCE_HEIGHTS = {
  'skyline-caverns': 1.78,
  'straight-mirror': 2.3,
  'light-up-party': 2.3,
  'front-royal': 2.4,
  'glass-enclosed': 2.2,
  'portable-carnival': 2.0,
};
export const MIRROR_THEMES = Object.keys(CLEARANCE_HEIGHTS);

function part(parent, geometry, material, x, y, z, name = '') {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}
function matte(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
}
function frame(parent, name, x, z, forward) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(forward.x, forward.z);
  parent.add(group);
  return group;
}

function addPanel(group, faces, panel, height, trim) {
  const { x, z, normal, halfWidth, halfThickness } = panel;
  // +Z faces the approaching visitor. Keep a solid backing in the map and
  // other mirrors' render passes, without recursively reflecting reflectors.
  const mount = frame(group, 'mirror-panel', x, z, { x: -normal.x, z: -normal.z });
  part(mount, new THREE.BoxGeometry(2 * halfWidth, height, 2 * halfThickness),
    matte(0x536579), 0, height / 2, 0);
  for (const side of [-1, 1]) {
    part(mount, new THREE.BoxGeometry(0.025, height, 0.085), trim, side * halfWidth, height / 2, 0);
  }
  const face = new Reflector(new THREE.PlaneGeometry(halfWidth * 2, height), {
    color: 0xb3b9bf, textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.001,
  });
  face.name = 'reflective-face';
  face.rotation.copy(mount.rotation);
  face.position.set(x - normal.x * (halfThickness + 0.001), height / 2,
    z - normal.z * (halfThickness + 0.001));
  const reflect = face.onBeforeRender;
  face.onBeforeRender = function (...args) {
    faces.visible = false;
    try { reflect.apply(this, args); } finally { faces.visible = true; }
  };
  faces.add(face);
}

export function buildGlowingEggProp(rand = Math.random) {
  const group = new THREE.Group();
  group.name = 'glowing-egg-prop';
  // The outline tapers toward the crown. 24 inches = 0.6096 metres.
  const profile = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * i / 24;
    profile.push(new THREE.Vector2(0.21 * Math.sin(a) * (1 + 0.2 * Math.cos(a)),
      0.3048 * (1 - Math.cos(a))));
  }
  const shell = new THREE.MeshStandardMaterial({
    color: 0xffe7ad, emissive: 0xffae38, emissiveIntensity: 1.25, roughness: 0.3,
  });
  part(group, new THREE.LatheGeometry(profile, 24), shell, 0, 0.075, 0, 'egg');
  const light = new THREE.PointLight(0xffb84b, 1.5, 2.5);
  light.position.y = 0.4;
  group.add(light);
  const rock = new THREE.DodecahedronGeometry(0.105);
  const stone = matte(0x746961);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    const mesh = part(group, rock, stone, Math.cos(a) * 0.235, 0.08, Math.sin(a) * 0.235, 'rock');
    mesh.scale.setScalar(0.85 + rand() * 0.3);
    mesh.rotation.y = a;
  }
  return group;
}

export function buildDragonDisplayProp(rand = Math.random) {
  const display = new THREE.Group();
  display.name = 'dragon-display-prop';
  const gold = matte(0xffc470), dark = matte(0x181424);
  const eye = new THREE.MeshBasicMaterial({ color: 0xffde68 });
  const sphere = new THREE.SphereGeometry(1, 12, 10);
  const horn = new THREE.ConeGeometry(0.055, 0.22, 6);
  function dragon(parent, baby, color) {
    const skin = matte(color);
    const head = frame(parent, baby ? 'baby-dragon' : 'dragon-head', 0, 0, { x: 0, z: 1 });
    part(head, sphere, skin, 0, 0.34, 0).scale.set(0.25, 0.22, 0.2);
    part(head, sphere, skin, 0, 0.25, 0.19).scale.set(0.19, 0.105, 0.18);
    part(head, sphere, gold, 0, 0.17, 0.18).scale.set(0.16, 0.05, 0.15);
    for (const s of [-1, 1]) {
      part(head, horn, gold, s * 0.15, 0.56, -0.05).rotation.z = -s * 0.42;
      part(head, sphere, eye, s * 0.132, 0.38, 0.155).scale.set(0.052, 0.06, 0.04);
      part(head, sphere, dark, s * 0.132, 0.38, 0.19).scale.set(0.014, 0.045, 0.012);
      part(head, sphere, dark, s * 0.065, 0.29, 0.35).scale.setScalar(0.018);
      if (baby) part(head, horn, skin, s * 0.23, 0.14, -0.09).rotation.z = -s * 1.1;
    }
    if (baby) part(head, sphere, skin, 0, 0.1, -0.07).scale.set(0.2, 0.16, 0.24);
    return head;
  }
  dragon(display, false, 0x329f82).position.set(0, 0.17, -0.17);
  for (let i = -1; i <= 1; i++) {
    const baby = dragon(display, true, [0x55c690, 0xd97751, 0x5aa7cf][i + 1]);
    baby.position.set(i * 0.25, 0.03, 0.18);
    baby.scale.setScalar(0.41 + rand() * 0.04);
    baby.rotation.y = -i * 0.3;
  }
  return display;
}

function addDisplay(mount, width, height, glass, rand) {
  const dragon = !!glass;
  const depth = 0.88;
  const base = matte(0x403432);
  part(mount, new THREE.BoxGeometry(width, height, 0.06), base, 0, height / 2, -depth);
  part(mount, new THREE.BoxGeometry(width, 0.8, depth), base, 0, 0.4, -depth / 2);
  for (const side of [-1, 1]) {
    part(mount, new THREE.BoxGeometry(0.05, height, depth), base, side * width / 2, height / 2, -depth / 2);
  }
  const prop = dragon ? buildDragonDisplayProp(rand) : buildGlowingEggProp(rand);
  prop.position.set(0, 0.8, -depth / 2);
  mount.add(prop);
  if (dragon) {
    part(mount, new THREE.BoxGeometry(width, 1.07, depth), glass, 0, 1.325, -depth / 2, 'glass-enclosure');
    const light = new THREE.PointLight(0xffe5ae, 2, 2.2);
    light.position.set(0, 1.8, -0.22);
    mount.add(light);
  }
}

function addArch(leg, width, clearance) {
  const radius = width / 2, spring = clearance - radius;
  const stone = matte(0x998e82);
  for (const side of [-1, 1]) {
    part(leg, new THREE.CylinderGeometry(0.117, 0.14, spring, 16), stone,
      side * radius, spring / 2, 0, 'stone-column');
    for (const y of [0.07, spring - 0.07]) {
      part(leg, new THREE.CylinderGeometry(0.16, 0.16, 0.14, 16), stone, side * radius, y, 0);
    }
  }
  // The inner edge at the crown, not the spring line, sets the headroom.
  for (let i = 0; i < 11; i++) {
    const a = i * Math.PI / 11, b = (i + 1) * Math.PI / 11 - 0.007;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius, a, b, false);
    shape.absarc(0, 0, radius + 0.19, b, a, true);
    shape.closePath();
    part(leg, new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false, curveSegments: 3 }),
      i % 2 ? stone : matte(0xb1a492), 0, spring, -0.12, 'arch-stone');
  }
}

function arrows(leg) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.1);
  for (const [x, y] of [[0.06, 0], [0.023, 0], [0.023, -0.095], [-0.023, -0.095], [-0.023, 0], [-0.06, 0]]) {
    shape.lineTo(x, y);
  }
  const red = new THREE.MeshBasicMaterial({ color: 0xff231a, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    part(leg, new THREE.ShapeGeometry(shape), red, side * 0.085, 0.012, 0, 'red-arrow').rotation.x = Math.PI / 2;
  }
}

function addTrees(leg, width, rand) {
  const bark = matte(0x774832);
  for (const side of [-1, 1]) {
    part(leg, new THREE.CylinderGeometry(0.1, 0.16, 2.55, 9), bark, side * width / 2, 1.275, 0, 'tree-trunk');
    const branch = part(leg, new THREE.CylinderGeometry(0.055, 0.09, 0.75, 7), bark,
      side * (width / 2 - 0.2), 2.19, 0);
    branch.rotation.z = side * 0.73;
  }
  for (let i = -1; i <= 1; i++) {
    const crown = part(leg, new THREE.DodecahedronGeometry(0.65, 1),
      matte(i ? 0x467344 : 0x69994c), i * 0.5, 2.77, rand() * 0.3, 'canopy');
    crown.scale.set(1.25, 0.57, 1.65);
  }
}

// Trace both sides of the joined corridor, including the diagonal bevels.
function floorShape(walls) {
  const outline = side => walls.filter(w => w.side === side).flatMap(w =>
    [-1, 1].map(sign => new THREE.Vector2(w.x + sign * w.halfWidth * w.tangent.x,
      -w.z - sign * w.halfWidth * w.tangent.z)));
  return new THREE.Shape([...outline(-1), ...outline(1).reverse()]);
}

export function buildMirrorThemeGroup(maze, theme, options = {}) {
  if (!MIRROR_THEMES.includes(theme)) throw new Error(`unknown mirror theme: ${theme}`);
  const rand = rngFromSeed(options.seed ?? maze.seed);
  const clearance = CLEARANCE_HEIGHTS[theme];
  const skyline = theme === 'skyline-caverns', forest = theme === 'front-royal';
  const portable = theme === 'portable-carnival', party = theme === 'light-up-party';
  const glass = theme === 'glass-enclosed' && new THREE.MeshPhongMaterial({
    color: 0x8fdfff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false,
  });
  const height = skyline ? 2.15 : forest ? 2.85 : clearance;
  const { walls, panels, nodes, corridorWidth: width } = maze;
  const group = new THREE.Group();
  group.name = `mirror-${theme}`;
  group.userData = { clearanceHeight: clearance, dark: !!options.dark,
    obstacles: [...walls, ...panels], arches: [] };
  const faces = new THREE.Group();
  faces.name = 'mirror-faces';
  group.add(faces);
  const trim = matte(portable ? 0xffbd54 : 0x9eaeb8);
  for (const panel of panels) addPanel(group, faces, panel, height, trim);

  const floor = new THREE.ShapeGeometry(floorShape(walls));
  const paving = matte(forest ? 0x786247 : skyline ? 0x837b70 : 0x48526a);
  paving.side = THREE.DoubleSide;
  part(group, floor, paving, 0, 0, 0, 'walkway').rotation.x = -Math.PI / 2;
  const ceiling = glass || matte(0x302e38);
  ceiling.side = THREE.DoubleSide;
  part(group, floor, ceiling, 0, height, 0, 'ceiling').rotation.x = -Math.PI / 2;
  const wallMat = glass || matte(skyline ? 0x756e66 : forest ? 0x344632 : portable ? 0x943846 : 0x29314a);
  const display = (glass || forest) && walls.filter(w => w.side && w.halfWidth >= 0.48)
    .sort((a, b) => Math.abs(a.leg - nodes.length / 2) - Math.abs(b.leg - nodes.length / 2))[0];
  const colors = [0xff387b, 0x4fbaff, 0xffb83c, 0x7fff8e];
  for (const w of walls) {
    const inward = { x: -w.normal.x * w.side, z: -w.normal.z * w.side };
    const mount = frame(group, 'corridor-wall', w.x, w.z, w.side ? inward : w.normal);
    const length = w.halfWidth * 2;
    if (w === display) {
      addDisplay(mount, length, height, glass, rand);
    } else {
      part(mount, new THREE.BoxGeometry(length + 0.01, height, 2 * w.halfThickness), wallMat, 0, height / 2, 0);
    }
    const lightStrip = new THREE.MeshBasicMaterial({
      color: party ? colors[w.leg % 4] : forest || skyline ? 0xd69d55 : 0x9dbfe0,
    });
    for (const y of [0.06, height - 0.06]) {
      part(mount, new THREE.BoxGeometry(length, party ? 0.065 : 0.018, 0.085), lightStrip, 0, y, 0);
    }
    if (glass || portable) {
      part(mount, new THREE.BoxGeometry(0.045, height, 0.085), trim, -w.halfWidth, height / 2, 0);
    }
  }

  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1], b = nodes[i];
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    const leg = frame(group, 'passage', x, z, b.dirIn);
    if (skyline && i % 2 === 1) {
      addArch(leg, width, clearance);
      group.userData.arches.push({ x, z });
    } else if (forest) {
      if (i % 6 < 4 && i !== display?.leg) addTrees(leg, width, rand);
      if (i % 5 === 1) arrows(leg);
    } else if (portable && i % 2 === 1) {
      for (const side of [-1, 1]) {
        part(leg, new THREE.CylinderGeometry(0.045, 0.045, clearance, 8), trim,
          side * width / 2, clearance / 2, 0, 'truss-post');
      }
      part(leg, new THREE.BoxGeometry(width, 0.08, 0.08), trim, 0, clearance + 0.04, 0);
    }
    if (party && i % 3 === 1) {
      const light = new THREE.PointLight(colors[i % 4], options.dark ? 0.45 : 2.5, 3.5);
      light.position.set(x, 1.55, z);
      group.add(light);
    }
  }
  group.add(new THREE.AmbientLight(0xfff5e3, options.dark ? 0.08 : 0.8));
  return group;
}
