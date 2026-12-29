import {
  AmbientLight, CatmullRomCurve3, DirectionalLight, Group, InstancedMesh,
  Mesh, MeshStandardMaterial, Object3D, SphereGeometry, TubeGeometry, Vector3, Color,
} from 'three';

export function lightScene(scene) {
  scene.add(new AmbientLight(0xfff1ec, 1.5));
  const sun = (color, power, x, y, z) => {
    const light = new DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  };
  sun(0xffedd1, 2.1, -4, 8, 3);
  sun(0xffbf65, 3.3, 0, 3, -6);
  sun(0x9ecfff, 0.9, 3, 3, 4);
}

// One draw call per rigid cluster, even for the reeds and dozens of little toes.
export function clayKit() {
  const smooth = new SphereGeometry(1, 26, 18);
  const simple = new SphereGeometry(1, 12, 9);
  const clay = new MeshStandardMaterial({ roughness: 0.73 });
  function cluster(parent, fill, fine = false) {
    const parts = [];
    fill((color, x, y, z, width, height = width, depth = width, roll = 0, pitch = 0, yaw = 0) => {
      const part = new Object3D();
      part.position.set(x, y, z);
      part.rotation.set(pitch, yaw, roll, 'YXZ');
      part.scale.set(width, height, depth);
      part.updateMatrix();
      parts.push([part.matrix, color]);
    });
    const batch = new InstancedMesh(fine ? smooth : simple, clay, parts.length);
    parts.forEach(([matrix, tint], i) => {
      batch.setMatrixAt(i, matrix);
      batch.setColorAt(i, new Color(tint));
    });
    parent.add(batch);
    return batch;
  }
  return cluster;
}

export function makeFrog(cluster) {
  const root = new Group();
  const head = new Group();
  root.add(head);
  const green = 0x84cf42;
  const dark = 0x529e38;
  const sides = [-1, 1];
  cluster(root, ball => {
    ball(0x62b83c, 0, 0.65, 0, 0.79, 0.7, 0.67);
    ball(0xffec9e, 0, 0.71, 0.21, 0.69, 0.64, 0.6);
    for (const s of sides) {
      ball(dark, 0.74*s, 0.29, -0.02, 0.42, 0.38, 0.48, -0.38*s);
      ball(0x81c541, 0.83*s, 0.1, 0.18, 0.36, 0.14, 0.43);
      for (let i=0; i<3; i++) ball(0x94d650, (0.77+i*0.19)*s, 0.08, 0.62-i*0.07, 0.115, 0.082, 0.18, 0, 0, 0.4*s);
    }
  }, true);
  const arms = sides.map(s => {
    const arm = new Group();
    root.add(arm);
    arm.position.set(0.65*s, 0.73, 0.39);
    cluster(arm, ball => {
      ball(0x76bd3b, -0.06*s, -0.26, 0.18, 0.16, 0.42, 0.17, -0.22*s, -0.57);
      ball(green, -0.16*s, -0.55, 0.4, 0.21, 0.115, 0.19);
      for (let i=-1; i<=1; i++) ball(0xa6db47, -0.16*s+i*0.136, -0.6, 0.53-Math.abs(i)*0.05, 0.084, 0.08, 0.126);
    });
    return arm;
  });

  cluster(head, ball => {
    ball(green, 0, 0, 0, 1.07, 0.64, 0.79);
    ball(0xffe491, 0, -0.28, 0.11, 0.91, 0.4, 0.66);
    for (const s of sides) {
      ball(green, 0.59*s, 0.4, -0.025, 0.47, 0.49, 0.49);
      ball(0xff977e, 0.74*s, -0.075, 0.555, 0.178, 0.092, 0.062, 0, 0, 0.64*s);
      ball(0x488935, 0.107*s, 0.125, 0.772, 0.032, 0.042, 0.02);
      ball(0x62b23d, 0.96*s, 0.08, 0.334, 0.055, 0.067, 0.055);
    }
    // A little buttercup behind one eye
    for (let i=0; i<5; i++) {
      const a = i * 2 * Math.PI / 5;
      ball(0xffdd56, 0.94+0.135*Math.sin(a), 0.7+0.125*Math.cos(a), 0.21, 0.116, 0.128, 0.074, -a);
    }
    ball(0xff8e12, 0.94, 0.71, 0.29, 0.107);
    ball(0x499345, 1.09, 0.84, 0.06, 0.12, 0.265, 0.1, -0.78);
  }, true);
  const eyes = new Group();
  head.add(eyes);
  eyes.position.set(0, 0.475, 0.371);
  cluster(eyes, ball => {
    for (const s of sides) {
      ball(0xffffeb, 0.583*s, 0, 0.018, 0.361, 0.371, 0.211);
      ball(0x432428, 0.54*s, -0.008, 0.15, 0.257, 0.275, 0.148);
      ball(0x251323, 0.536*s, 0.027, 0.18, 0.232, 0.234, 0.137);
      ball(0xffffff, 0.535*s-0.084, 0.112, 0.302, 0.07);
      ball(0xfff2c2, 0.535*s+0.075, 0.039, 0.319, 0.031);
    }
  }, true);
  const smileCurve = new CatmullRomCurve3([[-0.31,-0.096,0.758],[-0.18,-0.161,0.777],[0,-0.186,0.787],
    [0.18,-0.161,0.777],[0.31,-0.096,0.758]].map(x => new Vector3(...x)));
  const smile = new Mesh(new TubeGeometry(smileCurve, 20, 0.029, 8), new MeshStandardMaterial({ color:0x432325 }));
  head.add(smile);

  function pose(t, air = 0, turn = 0, press = 0, look = 0) {
    const breathe = Math.sin(t*2.9);
    const blink = Math.max(0, 1 - Math.abs(t%3.8 - 3.43)*8);
    root.rotation.y = turn;
    root.scale.set(1 + press*0.08, 1 + air*0.17 - press*0.19, 1);
    head.position.set(0, 1.32 + breathe*0.03, 0.045);
    head.rotation.set(-0.74 + 0.033*breathe + air*0.35 - press*0.12, look*0.33, Math.sin(t*1.35)*0.043 - look*0.06);
    eyes.scale.y = Math.max(0.045, 1 - blink);
    eyes.position.x = look*0.056;
    arms.forEach((arm,i) => { arm.rotation.z = sides[i]*(air*1.7 + press*0.3); });
  }
  pose(0);
  return { root, pose };
}
