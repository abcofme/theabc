import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group,
  InstancedMesh, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, SphereGeometry,
  SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { stitches as pattern } from './stitches.js';

const stitches = pattern.map(([x, y]) => new Vector3(x, y, 0.082));

function linen() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const g = canvas.getContext('2d');
  g.translate(192, 192);
  g.scale(192 / 0.9, -192 / 0.9);
  g.fillStyle = '#ffedca';
  g.fillRect(-1, -1, 2, 2);

  g.beginPath();
  g.moveTo(0, 0.375);
  g.bezierCurveTo(0.237, 0.798, 0.69, 0.744, 0.778, 0.322);
  g.bezierCurveTo(0.85, -0.015, 0.395, -0.41, 0, -0.753);
  g.bezierCurveTo(-0.395, -0.41, -0.85, -0.015, -0.778, 0.322);
  g.bezierCurveTo(-0.69, 0.744, -0.237, 0.798, 0, 0.375);
  g.fillStyle = '#f1cebd';
  g.fill();
  g.lineWidth = 0.019;
  g.lineCap = 'round';
  g.setLineDash([0.048, 0.046]);
  g.strokeStyle = '#ad6250';
  g.stroke();
  g.setLineDash([]);

  for (let i = -36; i <= 36; i++) {
    g.fillStyle = '#8e53451b';
    g.fillRect(-1, i / 40, 2, 0.008);
    g.fillRect(i / 40, -1, 0.008, 2);
    g.fillStyle = '#ffffff52';
    g.fillRect(-1, i / 40 + 0.008, 2, 0.006);
  }
  g.fillStyle = '#a64b4838';
  for (const { x, y } of stitches) {
    g.beginPath();
    g.arc(x, y, 0.014, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.arc(0, -0.013, 0.887, 0, Math.PI * 2);
  g.lineWidth = 0.055;
  g.strokeStyle = '#71321242';
  g.stroke();

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function frame(group) {
  function add(shape, options, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(shape, new MeshStandardMaterial(options));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  add(new CircleGeometry(0.9, 72), { map: linen(), roughness: 1 });
  // Сечение двух деревянных ободов и канавки между ними.
  const profile = [
    [1, -0.083, 0x874125], [1, 0.032, 0xc07739], [0.991, 0.063, 0xe7a654],
    [0.975, 0.079, 0xffca79], [0.957, 0.08, 0xe8974a], [0.946, 0.061, 0x8c421b],
    [0.935, 0.078, 0xf0af5c], [0.902, 0.079, 0xffdb94], [0.884, 0.065, 0xdf924c],
    [0.877, 0.047, 0xb35e2a], [0.877, -0.06, 0x70311e],
  ];
  const rim = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 96);
  const wood = [];
  const color = new Color();
  for (let i = 0; i < rim.attributes.position.count; i++) {
    const grain = 1 + 0.054 * Math.sin(i * 1.65) + 0.04 * Math.cos(i * 0.034);
    color.setHex(profile[i % profile.length][2]).multiplyScalar(grain).toArray(wood, 3 * i);
  }
  rim.setAttribute('color', new Float32BufferAttribute(wood, 3));
  add(rim, { vertexColors: true, roughness: 0.63 }).rotation.x = Math.PI / 2;

  const brass = { color: 0xffcb65, metalness: 0.37, roughness: 0.46 };
  const bronze = { color: 0x97512c, metalness: 0.24 };
  for (const x of [-0.096, 0.096]) {
    add(new RoundedBoxGeometry(0.079, 0.205, 0.14, 2, 0.021), brass, x, 1.017, 0.012);
  }
  function screw(x, length, radius, material) {
    add(new CylinderGeometry(radius, radius, length, 12), material, x, 1.064, 0.012).rotation.z = Math.PI / 2;
  }
  screw(0.014, 0.402, 0.03, bronze);
  screw(0.208, 0.096, 0.064, brass);
  for (const x of [0.19, 0.226]) screw(x, 0.01, 0.065, bronze);
}

export function makeHoop() {
  const group = new Group();
  frame(group);
  const tip = stitches[0].clone();
  const wool = new InstancedMesh(
    new SphereGeometry(1, 8, 7), new MeshStandardMaterial({ roughness: 0.9 }), stitches.length * 2,
  );
  group.add(wool);
  wool.frustumCulled = false;
  const loop = new Object3D();
  const dye = new Color();
  let previous = -1;
  let previousRows = [];

  function update(rows) {
    const progress = rows.at(-1)?.to ?? 0;
    if (progress === previous && rows.length === previousRows.length &&
        rows.every((r, i) => r.color === previousRows[i].color && r.from === previousRows[i].from)) return;
    previous = progress;
    previousRows = rows;
    const length = Math.min(1, Math.max(0, progress)) * stitches.length;
    const count = Math.ceil(length);
    wool.count = 2 * count;
    let section = 0;
    for (let i = 0; i < count; i++) {
      while (section < rows.length - 1 && rows[section + 1].from * stitches.length <= i) section++;
      const { x, y } = stitches[i];
      const size = Math.min(1, length - i);
      const width = 0.028 * (1 + 0.065 * Math.cos(i * 5));
      dye.set(rows[section].color).multiplyScalar(0.95 + 0.06 * Math.sin(i * 2.45));
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1;
        loop.position.set(x + 0.024 * side, y, 0.028);
        loop.rotation.set(-0.16, 0, -side * 0.39);
        loop.scale.set(width * size, 0.073 * size, width * size);
        loop.updateMatrix();
        wool.setMatrixAt(2 * i + j, loop.matrix);
        wool.setColorAt(2 * i + j, dye);
      }
    }
    wool.instanceMatrix.needsUpdate = true;
    if (count) wool.instanceColor.needsUpdate = true;
    const end = Math.max(0, length - 1);
    const index = Math.floor(end);
    tip.copy(stitches[index]).lerp(stitches[Math.min(index + 1, stitches.length - 1)], end - index);
  }
  update([]);
  return { group, update, tip };
}
