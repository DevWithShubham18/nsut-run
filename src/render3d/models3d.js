import * as THREE from 'three';

function matStd(color, roughness = 0.45, metalness = 0.25, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function makeExtrudedProfile(pts, width, bevel = 0.045) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const extrudeWidth = Math.max(0.1, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeWidth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -extrudeWidth / 2);
  geo.computeVertexNormals();
  return geo;
}

// Shared procedural textures and cached sculpted geometries for NSUT student characters
let _clothTex = null;
function getClothTexture() {
  if (_clothTex) return _clothTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fafafa';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#161a2021';
  for (let i = 0; i < 256; i += 3) {
    ctx.fillRect(i, 0, 1, 256);
    ctx.fillRect(0, i, 256, 1);
  }
  for (let i = 0; i < 72; i++) {
    ctx.fillStyle = `rgba(20,16,12,${(0.025 + 0.02 * Math.sin(i * 6.73)).toFixed(4)})`;
    ctx.fillRect(0, (i * 73) % 256, 256, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  _clothTex = t;
  return _clothTex;
}

let _shadeTex = null;
function getShadeTexture() {
  if (_shadeTex) return _shadeTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const fade = ctx.createRadialGradient(64, 64, 1, 64, 64, 63);
  fade.addColorStop(0, 'rgba(23,18,12,0.68)');
  fade.addColorStop(0.4, 'rgba(24,18,15,0.36)');
  fade.addColorStop(1, 'rgba(18,12,8,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  _shadeTex = t;
  return _shadeTex;
}

function makeProfileGeometry(rings, roundness = 0.85) {
  const points = [];
  const indices = [];
  const uv = [];
  const segments = 20;
  const power = (v) => Math.sign(v) * Math.pow(Math.abs(v), roundness);
  rings.forEach(([y, width, depth, offset = 0], row) => {
    for (let column = 0; column <= segments; column++) {
      const angle = (column * Math.PI * 2) / segments;
      points.push(power(Math.cos(angle)) * width, y, offset + power(Math.sin(angle)) * depth);
      uv.push(column / segments, y * 1.5);
      if (row && column) {
        const i = points.length / 3 - 1;
        const j = i - segments - 1;
        indices.push(j - 1, i - 1, i, j - 1, i, j);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const avg = new THREE.Vector3();
  const other = new THREE.Vector3();
  for (let i = 0; i < normals.count; i += segments + 1) {
    avg.fromBufferAttribute(normals, i).add(other.fromBufferAttribute(normals, i + segments)).normalize();
    for (const j of [i, i + segments]) normals.setXYZ(j, avg.x, avg.y, avg.z);
  }
  return geometry;
}

let _humanGeos = null;
function getHumanGeometries() {
  if (_humanGeos) return _humanGeos;
  _humanGeos = {
    sphere: new THREE.SphereGeometry(1, 14, 10),
    box: new THREE.BoxGeometry(1, 1, 1),
    shadowPlane: new THREE.PlaneGeometry(0.99, 0.78),
    pelvis: makeProfileGeometry([[-0.108, 0.11, 0.075], [-0.06, 0.175, 0.119], [0.076, 0.17, 0.11]]),
    torso: makeProfileGeometry([
      [-0.047, 0.184, 0.135], [-0.034, 0.191, 0.142], [-0.018, 0.188, 0.14], [0.002, 0.18, 0.126],
      [0.028, 0.187, 0.133], [0.048, 0.178, 0.126], [0.13, 0.168, 0.111], [0.23, 0.177, 0.126],
      [0.345, 0.204, 0.137], [0.414, 0.228, 0.125], [0.454, 0.211, 0.115], [0.482, 0.164, 0.098], [0.51, 0.073, 0.072],
    ]),
    collar: makeProfileGeometry([[0.486, 0.116, 0.085], [0.505, 0.114, 0.084], [0.523, 0.098, 0.075], [0.523, 0.055, 0.052]]),
    headSkin: makeProfileGeometry([
      [-0.132, 0.035, 0.037, -0.039], [-0.106, 0.075, 0.079, -0.019],
      [-0.046, 0.087, 0.093, -0.008], [0.031, 0.094, 0.101], [0.089, 0.087, 0.087], [0.12, 0.018, 0.025],
    ]),
    headHair: makeProfileGeometry([
      [-0.067, 0.069, 0.033, 0.061], [-0.024, 0.093, 0.064, 0.037],
      [0.028, 0.099, 0.098, 0.008], [0.059, 0.108, 0.108, -0.003], [0.108, 0.097, 0.095],
      [0.137, 0.071, 0.071, -0.015], [0.148, 0, 0],
    ]),
    bag: makeProfileGeometry([
      [0.005, 0, 0, 0.19], [0.014, 0.145, 0.079, 0.182], [0.047, 0.16, 0.092, 0.181],
      [0.321, 0.16, 0.086, 0.181], [0.405, 0.139, 0.071, 0.174], [0.444, 0.088, 0.044, 0.159], [0.45, 0, 0, 0.151],
    ], 0.53),
    bagPocket: makeProfileGeometry([
      [0.025, 0, 0, 0.252], [0.042, 0.137, 0.045, 0.249],
      [0.17, 0.137, 0.044, 0.251], [0.206, 0.112, 0.034, 0.244], [0.212, 0, 0, 0.229],
    ], 0.49),
    bagHandle: new THREE.TorusGeometry(0.041, 0.009, 6, 16, Math.PI),
    upperArmSleeve: makeProfileGeometry([
      [-0.208, 0.069, 0.069], [-0.19, 0.074, 0.075], [-0.177, 0.07, 0.07],
      [-0.16, 0.074, 0.074], [-0.061, 0.076, 0.083], [0, 0.071, 0.065], [0.034, 0.047, 0.048], [0.046, 0, 0],
    ]),
    sleeveCuff: makeProfileGeometry([[-0.202, 0.07, 0.071], [-0.196, 0.074, 0.074]]),
    forearm: makeProfileGeometry([
      [-0.231, 0.032, 0.031], [-0.186, 0.035, 0.036], [-0.076, 0.051, 0.049], [0.004, 0.049, 0.048],
    ]),
    thigh: makeProfileGeometry([
      [-0.442, 0.068, 0.069], [-0.405, 0.072, 0.076], [-0.367, 0.067, 0.072],
      [-0.348, 0.074, 0.078], [-0.315, 0.072, 0.077], [-0.115, 0.093, 0.102], [0.021, 0.085, 0.093],
    ]),
    shin: makeProfileGeometry([
      [-0.39, 0.057, 0.058], [-0.36, 0.059, 0.059], [-0.347, 0.054, 0.055],
      [-0.33, 0.063, 0.062], [-0.304, 0.056, 0.053], [-0.153, 0.069, 0.073, 0.009], [-0.072, 0.069, 0.069],
      [-0.045, 0.066, 0.064], [-0.028, 0.073, 0.076], [0.007, 0.068, 0.073], [0.03, 0.062, 0.061],
    ]),
    shoe: makeProfileGeometry([
      [-0.06, 0.061, 0.132, -0.062], [-0.017, 0.061, 0.13, -0.062],
      [0.008, 0.058, 0.111, -0.045], [0.061, 0.054, 0.062], [0.067, 0.042, 0.05],
    ], 0.72),
    sole: makeProfileGeometry([
      [-0.079, 0, 0, -0.062], [-0.076, 0.064, 0.136, -0.062], [-0.048, 0.065, 0.137, -0.062],
    ], 0.68),
  };
  return _humanGeos;
}

// Module-level IK scratch vectors & quaternions (zero per-frame heap churn)
const _ikDown = new THREE.Vector3(0, -1, 0);
const _ikDir = new THREE.Vector3();
const _ikBend = new THREE.Vector3();
const _ikMiddle = new THREE.Vector3();
const _ikLower = new THREE.Vector3();
const _ikTarget = new THREE.Vector3();
const _ikInv = new THREE.Quaternion();
const _ikKnees = new THREE.Vector3(0, 0, -1);

function solveTwoBoneIK(rootJoint, hinge, end, goal, pole, a, b) {
  _ikDir.subVectors(goal, rootJoint.position);
  const d = Math.max(Math.abs(a - b) + 0.0001, Math.min(a + b - 0.00001, _ikDir.length()));
  _ikDir.normalize();
  _ikBend.copy(pole).addScaledVector(_ikDir, -_ikDir.dot(pole)).normalize();
  const along = (a * a + d * d - b * b) / (2 * d);
  const height = Math.sqrt(Math.max(0, a * a - along * along));
  _ikMiddle.copy(_ikDir).multiplyScalar(along).addScaledVector(_ikBend, height);
  _ikLower.copy(_ikDir).multiplyScalar(d).sub(_ikMiddle).normalize();
  rootJoint.quaternion.setFromUnitVectors(_ikDown, _ikMiddle.normalize());
  _ikInv.copy(rootJoint.quaternion).invert();
  hinge.quaternion.setFromUnitVectors(_ikDown, _ikLower.applyQuaternion(_ikInv));
  if (end) end.quaternion.copy(hinge.quaternion).invert().multiply(_ikInv);
}

function buildSculptedHuman({
  palette,
  withBackpack = true,
  withWatch = true,
  withShades = false,
  castShadows = true,
}) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  // Reference campus.html character faces -Z; rotate -PI/2 so forward aligns with +X
  rig.rotation.y = -Math.PI / 2;
  root.add(rig);

  const geos = getHumanGeometries();
  const clothTex = getClothTexture();
  const shadeTex = getShadeTexture();

  const materials = Object.fromEntries(
    Object.entries(palette).map(([key, color]) => {
      const m = new THREE.MeshStandardMaterial({
        color,
        roughness: key === 'buckle' ? 0.42 : key === 'lens' ? 0.1 : 0.86,
        metalness: key === 'buckle' || key === 'lens' ? 0.72 : 0.02,
      });
      if (clothTex && (key === 'shirt' || key === 'trousers' || key === 'bag' || key === 'bagTrim')) {
        m.map = clothTex;
      }
      return [key, m];
    })
  );

  const addShape = (parent, key, x, y, z, sx, sy, sz, geometry = geos.sphere) => {
    const mesh = new THREE.Mesh(geometry, materials[key]);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow =
      castShadows && geometry !== geos.box && (geometry !== geos.sphere || Math.max(sx, sy, sz) > 0.06);
    mesh.receiveShadow = castShadows;
    parent.add(mesh);
    return mesh;
  };

  const addJoint = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadeTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const shadowDisk = new THREE.Mesh(geos.shadowPlane, shadowMat);
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.set(-0.06, 0.012, 0);
  root.add(shadowDisk);

  const body = addJoint(rig, 0, 0.92, 0);
  addShape(body, 'trousers', 0, 0, 0, 1, 1, 1, geos.pelvis);
  addShape(body, 'shirt', 0, 0, 0, 1, 1, 1, geos.torso);
  addShape(body, 'seam', 0, 0, 0, 1, 1, 1, geos.collar);
  addShape(body, 'skin', 0, 0.536, 0, 0.063, 0.101, 0.066);

  const head = addJoint(body, 0, 0.677, -0.006);
  addShape(head, 'skin', 0, 0, 0, 1, 1, 1, geos.headSkin);
  addShape(head, 'skin', 0, -0.017, -0.097, 0.018, 0.031, 0.021);
  addShape(head, 'hair', 0, 0, 0, 1, 1, 1, geos.headHair);
  for (const side of [-1, 1]) {
    addShape(head, 'skin', side * 0.091, -0.014, 0.002, 0.015, 0.032, 0.018);
    addShape(head, 'white', side * 0.038, 0.014, -0.092, 0.018, 0.007, 0.007);
    addShape(head, 'eye', side * 0.039, 0.014, -0.098, 0.007, 0.007, 0.005);
    addShape(head, 'hair', side * 0.041, 0.033, -0.092, 0.024, 0.005, 0.005);
  }
  if (withShades && materials.lens && materials.buckle) {
    for (const side of [-1, 1]) {
      addShape(head, 'lens', side * 0.039, 0.014, -0.103, 0.052, 0.028, 0.008, geos.box);
    }
    addShape(head, 'buckle', 0, 0.021, -0.104, 0.145, 0.006, 0.007, geos.box);
  }

  if (withBackpack) {
    addShape(body, 'bag', 0, 0, 0, 1, 1, 1, geos.bag);
    addShape(body, 'bagTrim', 0, 0, 0, 1, 1, 1, geos.bagPocket);
    addShape(body, 'bag', 0, 0.169, 0.295, 0.241, 0.009, 0.006, geos.box);
    addShape(body, 'buckle', 0.092, 0.156, 0.302, 0.009, 0.035, 0.006, geos.box);
    addShape(body, 'shirt', 0, 0.316, 0.268, 0.075, 0.043, 0.007, geos.box);
    addShape(body, 'seam', 0, 0.316, 0.272, 0.052, 0.009, 0.003, geos.box);
    addShape(body, 'bagTrim', 0, 0.451, 0.148, 1, 1, 1, geos.bagHandle);
    for (const side of [-1, 1]) {
      addShape(body, 'bag', side * 0.127, 0.34, -0.104, 0.027, 0.17, 0.023).rotation.z = side * 0.09;
      addShape(body, 'bag', side * 0.122, 0.468, 0.004, 0.027, 0.043, 0.127);
      addShape(body, 'bag', side * 0.118, 0.415, 0.12, 0.027, 0.076, 0.034);
      addShape(body, 'bagTrim', side * 0.155, 0.108, 0.17, 0.031, 0.098, 0.067);
      addShape(body, 'buckle', side * 0.163, 0.162, 0.175, 0.033, 0.013, 0.105, geos.box);
    }
  }

  const limbs = [-1, 1].map((side) => {
    const shoulder = addJoint(body, side * 0.208, 0.421, 0);
    addShape(shoulder, 'shirt', 0, 0, 0, 1, 1, 1, geos.upperArmSleeve);
    addShape(shoulder, 'seam', 0, 0, 0, 1, 1, 1, geos.sleeveCuff);
    addShape(shoulder, 'skin', 0, -0.221, 0, 0.051, 0.086, 0.054);

    const elbow = addJoint(shoulder, 0, -0.248, 0);
    addShape(elbow, 'skin', 0, 0, 0, 1, 1, 1, geos.forearm);
    addShape(elbow, 'skin', 0, -0.272, -0.007, 0.035, 0.071, 0.045);
    addShape(elbow, 'skin', -side * 0.023, -0.254, -0.043, 0.018, 0.038, 0.019);
    if (withWatch && side === -1) {
      addShape(elbow, 'boot', 0, -0.192, 0, 0.041, 0.022, 0.044);
    }

    const hip = addJoint(rig, side * 0.088, 0.917, 0);
    addShape(hip, 'trousers', 0, 0, 0, 1, 1, 1, geos.thigh);

    const knee = addJoint(hip, 0, -0.427, 0);
    addShape(knee, 'trousers', 0, 0, 0, 0.071, 0.075, 0.075);
    addShape(knee, 'trousers', 0, 0, 0, 1, 1, 1, geos.shin);

    const ankle = addJoint(knee, 0, -0.41, 0);
    addShape(ankle, 'boot', 0, 0, 0, 1, 1, 1, geos.shoe);
    addShape(ankle, 'sole', 0, 0, 0, 1, 1, 1, geos.sole);
    addShape(ankle, 'sole', 0, 0.004, 0.063, 0.048, 0.012, 0.004, geos.box);

    return { side, shoulder, elbow, hip, knee, ankle };
  });

  // Set crisp neutral standing pose once on construction
  for (const l of limbs) {
    l.shoulder.rotation.z = l.side * 0.105;
    l.elbow.rotation.x = 0.12;
    _ikTarget.set(l.side * 0.088, 0.079, 0);
    solveTwoBoneIK(l.hip, l.knee, l.ankle, _ikTarget, _ikKnees, 0.427, 0.41);
  }

  root.userData = {
    rig,
    body,
    head,
    shadowDisk,
    limbs,
    walkPhase: Math.random() * Math.PI * 2,
    age: 0,
    strideSmooth: 0,
    runSmooth: 0,
    punchBlend: 0,
  };
  return root;
}

function updateHumanLocomotion(mesh, { x, y, groundY = 0, jumpZ = 0, angle = 0, speed = 0, punching = false }, dt) {
  const ud = mesh.userData;
  const { rig, body, head, shadowDisk, limbs } = ud;
  const ease = (rate) => 1 - Math.exp(-rate * dt);

  mesh.position.set(x, groundY, y);
  mesh.rotation.y = -angle;

  const jumpY = Math.max(0, jumpZ || 0);
  rig.position.y = jumpY;
  shadowDisk.scale.setScalar(Math.max(0.52, 1 - jumpY * 0.28));

  const targetWalk = THREE.MathUtils.smoothstep(speed, 0.18, 1.35);
  const targetRun = THREE.MathUtils.smoothstep(speed, 5.8, 9.2);
  ud.strideSmooth = THREE.MathUtils.lerp(ud.strideSmooth, targetWalk, ease(14));
  ud.runSmooth = THREE.MathUtils.lerp(ud.runSmooth, targetRun, ease(10));
  ud.age += dt;

  const walking = ud.strideSmooth;
  const running = ud.runSmooth;

  if (jumpY > 0.06) {
    body.position.y = 0.905;
    body.rotation.set(-0.14, 0, 0);
    head.rotation.set(0.06, 0, 0);
    for (let i = 0; i < 2; i++) {
      const l = limbs[i];
      const front = i === 0;
      l.shoulder.rotation.set(front ? 0.85 : -0.75, 0, l.side * 0.22);
      l.elbow.rotation.set(0.85, 0, 0);
      l.hip.position.y = 0.905;
      _ikTarget.set(l.side * 0.088, front ? 0.26 : 0.16, front ? -0.17 : 0.14);
      solveTwoBoneIK(l.hip, l.knee, l.ankle, _ikTarget, _ikKnees, 0.427, 0.41);
      l.ankle.rotation.x += front ? 0.22 : -0.18;
    }
    return;
  }

  // Advance distance-matched gait cycle (3.95 rad/m walk -> 3.06 rad/m sprint)
  if (speed > 0.25) {
    const rate = 3.95 - running * 0.89;
    ud.walkPhase = (ud.walkPhase + speed * dt * rate) % (Math.PI * 2);
  }
  const p = ud.walkPhase;
  const stride = walking;

  const legLength = (2 * Math.PI) / (3.95 - running * 0.89);
  const support = 0.42 - 0.123 * running;
  let pelvis = 0.918;
  const zVals = [0, 0];
  const yVals = [0.079, 0.079];

  for (let i = 0; i < 2; i++) {
    const t = (p / (Math.PI * 2) + 0.5 * i) % 1;
    const u = Math.max(0, (t - support) / (1 - support));
    const swing = u * u * u * (10 - 15 * u + 6 * u * u);
    const zPos = stride * legLength * (t - support * 0.5 - swing);
    const yPos = 0.079 + stride * Math.pow(Math.sin(u * Math.PI), 1.34) * (0.156 + 0.156 * running);
    zVals[i] = zPos;
    yVals[i] = yPos;
    const reachY = yPos + Math.sqrt(Math.max(0.1, 0.836 * 0.836 - zPos * zPos));
    pelvis = Math.min(pelvis, reachY);
  }
  pelvis -= 0.012 * stride * (1 + Math.cos(p * 2 + 0.5)) * 0.5;

  body.position.y = pelvis + 0.003 + 0.004 * Math.sin(ud.age * 2);
  body.rotation.x = -0.21 * running * stride;
  body.rotation.y = 0.082 * Math.sin(p) * stride;
  body.rotation.z = 0.029 * Math.sin(p) * stride;
  head.rotation.set(0.05 * running * stride, -0.04 * Math.sin(p) * stride, 0);

  for (let i = 0; i < 2; i++) {
    const l = limbs[i];
    const side = l.side;
    const step = side * Math.sin(p);
    const lift = Math.max(0, side * Math.cos(p));
    l.shoulder.rotation.set(-step * (0.31 + 0.23 * running) * stride - 0.09 * running * stride, 0, side * (0.105 + 0.036 * lift * stride));
    l.elbow.rotation.set(0.12 + (0.15 + 0.48 * running) * stride + Math.max(0, step) * 0.19 * stride, 0, 0);

    l.hip.position.y = pelvis;
    _ikTarget.set(side * 0.088, yVals[i], zVals[i]);
    solveTwoBoneIK(l.hip, l.knee, l.ankle, _ikTarget, _ikKnees, 0.427, 0.41);
    l.ankle.rotation.x += Math.max(0, yVals[i] - 0.093) * 1.38;
  }

  ud.punchBlend = THREE.MathUtils.lerp(ud.punchBlend, punching ? 1 : 0, ease(punching ? 26 : 14));
  if (ud.punchBlend > 0.02) {
    const w = ud.punchBlend;
    const rLimb = limbs[1];
    const lLimb = limbs[0];
    body.rotation.y = THREE.MathUtils.lerp(body.rotation.y, 0.28, w);
    rLimb.shoulder.rotation.x = THREE.MathUtils.lerp(rLimb.shoulder.rotation.x, 1.48, w);
    rLimb.elbow.rotation.x = THREE.MathUtils.lerp(rLimb.elbow.rotation.x, 0.18, w);
    lLimb.shoulder.rotation.x = THREE.MathUtils.lerp(lLimb.shoulder.rotation.x, -0.36, w);
    lLimb.elbow.rotation.x = THREE.MathUtils.lerp(lLimb.elbow.rotation.x, 0.65, w);
  }
}

let _botanicalShirtTex = null;
function getBotanicalShirtTexture() {
  if (_botanicalShirtTex) return _botanicalShirtTex;
  if (typeof document === 'undefined') return null;
  const W = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = W;
  const ctx = c.getContext('2d');

  // Deep matte charcoal-black shirt ground with fine weave
  ctx.fillStyle = '#131417';
  ctx.fillRect(0, 0, W, W);
  ctx.fillStyle = 'rgba(255,255,255,0.022)';
  for (let i = 0; i < W; i += 4) {
    ctx.fillRect(i, 0, 1, W);
    ctx.fillRect(0, i, W, 1);
  }

  // Dramatic cream etched split-frond botanical & bird-of-paradise foliage (photo 2)
  const drawFrondFan = (cx, cy, rot, sc) => {
    for (const ox of [-W, 0, W]) {
      for (const oy of [-W, 0, W]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -180 || px > W + 180 || py < -180 || py > W + 180) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.scale(sc, sc);

        // Sweeping split palm/banana leaf blades + fine dense cream etching lines
        ctx.strokeStyle = '#e5dbc6';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-4, 62);
        ctx.bezierCurveTo(10, 18, 12, -26, -6, -68);
        ctx.stroke();

        const lobes = [
          [-1, -55, -24, 34],
          [-1, -30, -34, 42],
          [-1, -4, -36, 44],
          [-1, 22, -28, 36],
          [1, -48, 22, 32],
          [1, -22, 32, 42],
          [1, 6, 30, 38],
          [1, 30, 22, 28],
        ];
        for (const [side, yBase, xTip, len] of lobes) {
          ctx.beginPath();
          ctx.moveTo(0, yBase);
          ctx.quadraticCurveTo(xTip * 0.55, yBase - 14, xTip, yBase + 6);
          ctx.quadraticCurveTo(xTip * 0.65, yBase + 16, 0, yBase + 14);
          ctx.strokeStyle = '#dfd4be';
          ctx.lineWidth = 1.05;
          ctx.stroke();

          ctx.lineWidth = 0.78;
          ctx.strokeStyle = '#cfc5af';
          for (let f = 1; f <= 4; f++) {
            const frac = f / 5;
            ctx.beginPath();
            ctx.moveTo(side * 2, yBase + f * 2.5);
            ctx.quadraticCurveTo(xTip * frac * 0.65, yBase - 5 + f * 2.2, xTip * (0.45 + 0.5 * frac), yBase + f * 2.4);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
  };

  const placements = [
    [68, 72, 0.42, 0.92], [218, 54, -0.48, 0.88], [372, 82, 0.95, 0.94],
    [136, 198, -0.82, 0.85], [298, 186, 0.18, 0.98], [448, 210, -1.18, 0.9],
    [52, 336, 1.35, 0.88], [206, 326, -0.25, 0.96], [358, 344, 0.72, 0.86],
    [118, 458, 2.3, 0.9], [278, 444, -2.5, 0.84], [436, 462, 1.95, 0.92],
  ];
  for (const [x, y, r, s] of placements) drawFrondFan(x, y, r, s);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.5, 1.5);
  t.colorSpace = THREE.SRGBColorSpace;
  _botanicalShirtTex = t;
  return _botanicalShirtTex;
}

let _denimTex = null;
function getDenimTexture() {
  if (_denimTex) return _denimTex;
  if (typeof document === 'undefined') return null;
  const W = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = W;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#738292';
  ctx.fillRect(0, 0, W, W);

  // Subtle natural stonewashed twill without stark vertical stripes
  ctx.strokeStyle = 'rgba(232, 240, 248, 0.11)';
  ctx.lineWidth = 1;
  for (let i = -W; i < W * 2; i += 3) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + W, W);
    ctx.stroke();
  }
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(245,248,255,0.035)' : 'rgba(28,38,52,0.035)';
    ctx.fillRect((i * 53) % W, (i * 29) % W, 14, 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.5, 2.5);
  t.colorSpace = THREE.SRGBColorSpace;
  _denimTex = t;
  return _denimTex;
}

let _portraitFaceTex = null;
function getPortraitFaceTexture() {
  if (_portraitFaceTex) return _portraitFaceTex;
  if (typeof document === 'undefined') return null;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Natural balanced warm wheat skin tone matched to photo 2
  ctx.fillStyle = '#c48d6d';
  ctx.fillRect(0, 0, W, H);

  // Soft neck/chin contour shadow
  const neckGrad = ctx.createLinearGradient(0, H * 0.68, 0, H);
  neckGrad.addColorStop(0, 'rgba(148, 96, 72, 0)');
  neckGrad.addColorStop(1, 'rgba(110, 68, 48, 0.28)');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, H * 0.68, W, H * 0.32);

  // Natural rose warmth on cheeks
  for (const cx of [W * 0.415, W * 0.585]) {
    const g = ctx.createRadialGradient(cx, H * 0.57, 4, cx, H * 0.57, 46);
    g.addColorStop(0, 'rgba(218, 128, 106, 0.22)');
    g.addColorStop(1, 'rgba(218, 128, 106, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Soft orbital shadows
  for (const ex of [W * 0.44, W * 0.56]) {
    const eg = ctx.createRadialGradient(ex, H * 0.45, 2, ex, H * 0.45, 24);
    eg.addColorStop(0, 'rgba(110, 64, 46, 0.22)');
    eg.addColorStop(1, 'rgba(110, 64, 46, 0)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, 0, W, H);
  }

  // Nose bridge highlight & soft alar nostril shading
  ctx.fillStyle = 'rgba(242, 194, 162, 0.24)';
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.505, 9, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(58, 30, 22, 0.48)';
  ctx.beginPath();
  ctx.ellipse(W * 0.484, H * 0.588, 4.6, 3.0, -0.2, 0, Math.PI * 2);
  ctx.ellipse(W * 0.516, H * 0.588, 4.6, 3.0, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Natural parted lips matched to photo 2
  const my = H * 0.725;
  ctx.fillStyle = '#975b50';
  ctx.beginPath();
  ctx.moveTo(W * 0.46, my);
  ctx.quadraticCurveTo(W * 0.482, my - 8, W * 0.5, my - 4.5);
  ctx.quadraticCurveTo(W * 0.518, my - 8, W * 0.54, my);
  ctx.quadraticCurveTo(W * 0.5, my + 3.5, W * 0.46, my);
  ctx.fill();

  ctx.fillStyle = '#aa6d60';
  ctx.beginPath();
  ctx.moveTo(W * 0.462, my + 1);
  ctx.quadraticCurveTo(W * 0.5, my + 13, W * 0.538, my + 1);
  ctx.quadraticCurveTo(W * 0.5, my + 3.5, W * 0.462, my + 1);
  ctx.fill();

  ctx.strokeStyle = '#66342c';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(W * 0.459, my + 0.5);
  ctx.quadraticCurveTo(W * 0.5, my + 2.8, W * 0.541, my + 0.5);
  ctx.stroke();

  // Subtle chin beauty mark & cleft matched to photo 2
  ctx.fillStyle = 'rgba(56, 32, 24, 0.55)';
  ctx.beginPath();
  ctx.arc(W * 0.518, H * 0.782, 2.0, 0, Math.PI * 2);
  ctx.fill();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  _portraitFaceTex = t;
  return _portraitFaceTex;
}

function makePortraitHeadGeometry() {
  const rings = [
    [-0.130, 0.042, 0.044, -0.032],
    [-0.106, 0.074, 0.078, -0.018],
    [-0.076, 0.089, 0.094, -0.011],
    [-0.042, 0.095, 0.101, -0.008],
    [0.0, 0.097, 0.103, -0.004],
    [0.042, 0.096, 0.102, 0.0],
    [0.088, 0.088, 0.092, 0.002],
    [0.126, 0.034, 0.038, 0.0],
  ];
  const segments = 32;
  const roundness = 0.86;
  const points = [];
  const uv = [];
  const indices = [];
  const power = (v) => Math.sign(v) * Math.pow(Math.abs(v), roundness);

  rings.forEach(([y, width, depth, offset = 0], row) => {
    const v = Math.max(0, Math.min(1, (y + 0.13) / 0.256));
    for (let column = 0; column <= segments; column++) {
      const u = column / segments;
      const angle = u * Math.PI * 2 + Math.PI * 0.5;
      points.push(power(Math.cos(angle)) * width, y, offset + power(Math.sin(angle)) * depth);
      uv.push(u, v);
      if (row && column) {
        const i = points.length / 3 - 1;
        const j = i - segments - 1;
        indices.push(j - 1, i - 1, i, j - 1, i, j);
      }
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const avg = new THREE.Vector3();
  const other = new THREE.Vector3();
  for (let i = 0; i < normals.count; i += segments + 1) {
    avg.fromBufferAttribute(normals, i).add(other.fromBufferAttribute(normals, i + segments)).normalize();
    for (const j of [i, i + segments]) normals.setXYZ(j, avg.x, avg.y, avg.z);
  }
  return geometry;
}

function buildUserProtagonist3D() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.rotation.y = -Math.PI / 2;
  root.add(rig);

  const geos = getHumanGeometries();
  const clothTex = getClothTexture();
  const shirtTex = getBotanicalShirtTexture();
  const denimTex = getDenimTexture();
  const faceTex = getPortraitFaceTexture();
  const shadeTex = getShadeTexture();

  const campTorsoGeo = makeProfileGeometry([
    [-0.068, 0.194, 0.144], [-0.04, 0.196, 0.146], [0.002, 0.19, 0.136],
    [0.055, 0.192, 0.136], [0.14, 0.182, 0.123], [0.24, 0.189, 0.132],
    [0.355, 0.208, 0.14], [0.418, 0.228, 0.128], [0.456, 0.212, 0.118],
    [0.484, 0.165, 0.10], [0.512, 0.088, 0.08],
  ]);
  const shortSleeveGeo = makeProfileGeometry([
    [-0.202, 0.072, 0.072], [-0.182, 0.075, 0.075], [-0.115, 0.076, 0.078],
    [-0.045, 0.074, 0.078], [0, 0.065, 0.062], [0.032, 0.044, 0.044], [0.042, 0, 0],
  ]);
  const relaxedThighGeo = makeProfileGeometry([
    [-0.442, 0.084, 0.086], [-0.40, 0.086, 0.09], [-0.34, 0.088, 0.092],
    [-0.25, 0.094, 0.1], [-0.115, 0.102, 0.11], [0.021, 0.094, 0.102],
  ]);
  const relaxedShinGeo = makeProfileGeometry([
    [-0.39, 0.074, 0.075], [-0.355, 0.075, 0.077], [-0.31, 0.074, 0.075],
    [-0.18, 0.078, 0.081], [-0.08, 0.079, 0.081], [0.007, 0.078, 0.083], [0.03, 0.072, 0.072],
  ]);
  const portraitHeadGeo = makePortraitHeadGeometry();

  // Contoured back-and-sides hair shell leaving open forehead
  const sculptedHairGeo = makeProfileGeometry([
    [-0.066, 0.076, 0.045, 0.048],
    [-0.015, 0.097, 0.072, 0.028],
    [0.038, 0.104, 0.095, 0.006],
    [0.076, 0.109, 0.105, -0.004],
    [0.112, 0.102, 0.10, -0.006],
    [0.142, 0.074, 0.074, -0.012],
    [0.156, 0, 0, -0.004],
  ]);

  const matShirt = new THREE.MeshStandardMaterial({
    map: shirtTex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const matDenim = new THREE.MeshStandardMaterial({
    map: denimTex || clothTex,
    color: 0xdbe3eb,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: 0xc48d6d,
    emissive: 0x3b2218,
    emissiveIntensity: 0.12,
    roughness: 0.68,
    metalness: 0.02,
  });
  const matFace = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissive: 0x3b2218,
    emissiveIntensity: 0.14,
    roughness: 0.65,
    metalness: 0.02,
  });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x151316, roughness: 0.76, metalness: 0.05 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xded6ca, roughness: 0.5, metalness: 0.02 });
  const matIris = new THREE.MeshStandardMaterial({ color: 0x1b110b, roughness: 0.16, metalness: 0.08 });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.76, metalness: 0.04 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.84, metalness: 0.02 });
  const matButton = new THREE.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.4, metalness: 0.15 });
  const matGoldWire = new THREE.MeshStandardMaterial({ color: 0xdfc07a, roughness: 0.22, metalness: 0.9 });
  const matLens = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    emissive: 0x3b66f5,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.2,
    roughness: 0.06,
    metalness: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const addMesh = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const addJoint = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  const shadowDisk = new THREE.Mesh(
    geos.shadowPlane,
    new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, opacity: 0.76, depthWrite: false })
  );
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.set(-0.04, 0.012, 0);
  root.add(shadowDisk);

  // Body & camp-collar leaf shirt
  const body = addJoint(rig, 0, 0.92, 0);
  addMesh(body, geos.pelvis, matDenim);
  addMesh(body, campTorsoGeo, matShirt);

  // Neck & smooth open V-neck skin transition
  addMesh(body, geos.sphere, matSkin, 0, 0.538, -0.006, 0.068, 0.104, 0.072);
  const vNeckShape = new THREE.Shape([
    new THREE.Vector2(-0.042, 0.044),
    new THREE.Vector2(0.042, 0.044),
    new THREE.Vector2(0, -0.046),
  ]);
  const vNeckMat = matSkin.clone();
  vNeckMat.side = THREE.DoubleSide;
  const vNeck = new THREE.Mesh(new THREE.ShapeGeometry(vNeckShape), vNeckMat);
  vNeck.position.set(0, 0.465, -0.119);
  vNeck.rotation.set(0.32, 0, 0);
  body.add(vNeck);

  // Flush folded Cuban camp collar (wraps smoothly around neck base and lies flat against chest)
  const backCollar = addMesh(
    body,
    new THREE.TorusGeometry(0.086, 0.016, 6, 16, Math.PI * 1.15),
    matShirt,
    0,
    0.506,
    0.004,
    1,
    1,
    1,
    false
  );
  backCollar.rotation.set(Math.PI / 2, 0, -Math.PI * 0.075);
  for (const side of [-1, 1]) {
    const lapel = addMesh(body, geos.box, matShirt, side * 0.046, 0.464, -0.098, 0.046, 0.01, 0.072, false);
    lapel.rotation.set(0.55, side * 0.22, -side * 0.48);
  }
  for (const [by, bz] of [
    [0.37, -0.141],
    [0.25, -0.133],
    [0.13, -0.125],
    [0.01, -0.138],
  ]) {
    addMesh(body, geos.sphere, matButton, 0, by, bz, 0.008, 0.008, 0.004, false);
  }

  // Head & sculpted portrait features
  const head = addJoint(body, 0, 0.677, -0.006);
  addMesh(head, portraitHeadGeo, matFace);

  // Sculpted 3D nose bridge, rounded tip, and nostrils
  const bridge = addMesh(head, geos.box, matSkin, 0, -0.005, -0.101, 0.018, 0.036, 0.018, false);
  bridge.rotation.x = 0.24;
  addMesh(head, geos.sphere, matSkin, 0, -0.022, -0.108, 0.016, 0.013, 0.015, false);
  for (const side of [-1, 1]) {
    addMesh(head, geos.sphere, matSkin, side * 0.013, -0.025, -0.102, 0.011, 0.009, 0.011, false);
  }

  // Relaxed natural eyes with upper eyelid contours, dark brown iris, and natural brows
  for (const side of [-1, 1]) {
    addMesh(head, geos.sphere, matWhite, side * 0.0365, 0.015, -0.095, 0.0155, 0.0068, 0.006, false);
    addMesh(head, geos.sphere, matIris, side * 0.0365, 0.0145, -0.099, 0.0092, 0.0072, 0.005, false);
    // Upper eyelid cover so gaze looks calm & lifelike
    const lid = addMesh(head, geos.sphere, matSkin, side * 0.0365, 0.02, -0.096, 0.0165, 0.0055, 0.007, false);
    lid.rotation.x = 0.25;
    const brow = addMesh(head, geos.box, matHair, side * 0.037, 0.034, -0.098, 0.036, 0.0065, 0.008, false);
    brow.rotation.z = -side * 0.07;
    addMesh(head, geos.sphere, matSkin, side * 0.097, -0.011, 0.004, 0.016, 0.034, 0.019, false);
  }

  // Swept layered dark medium-short hair matching photo 2 (higher curved forehead line + angled swoop)
  addMesh(head, sculptedHairGeo, matHair, 0, 0.006, 0.004);
  const topCrown = addMesh(head, geos.sphere, matHair, 0.006, 0.114, -0.006, 0.096, 0.044, 0.098);
  topCrown.rotation.z = -0.08;
  const frontWave = addMesh(head, geos.sphere, matHair, 0.018, 0.098, -0.044, 0.082, 0.034, 0.058);
  frontWave.rotation.set(0.28, -0.22, -0.26);
  const sideSweep = addMesh(head, geos.sphere, matHair, -0.048, 0.086, -0.03, 0.056, 0.032, 0.058);
  sideSweep.rotation.set(0.18, 0.28, 0.34);
  for (const side of [-1, 1]) {
    addMesh(head, geos.sphere, matHair, side * 0.092, 0.036, 0.008, 0.025, 0.054, 0.058);
  }

  // Larger signature brushed-gold geometric wire-frame glasses (photo 2 proportion)
  const glassesGrp = new THREE.Group();
  glassesGrp.position.set(0, 0.013, -0.117);
  head.add(glassesGrp);

  const rimPts = [
    [-0.027, 0.021, 0],
    [0.022, 0.022, 0],
    [0.032, 0.008, 0.003],
    [0.029, -0.016, 0.002],
    [0.007, -0.024, 0],
    [-0.018, -0.021, 0],
    [-0.029, -0.002, 0],
  ];
  for (const side of [-1, 1]) {
    const cx = side * 0.039;
    const mappedPts = rimPts.map(([rx, ry, rz]) => new THREE.Vector3(cx + side * rx, ry, rz));
    const curve = new THREE.CatmullRomCurve3(mappedPts, true, 'catmullrom', 0.25);
    const rimGeo = new THREE.TubeGeometry(curve, 28, 0.002, 6, true);
    glassesGrp.add(new THREE.Mesh(rimGeo, matGoldWire));

    const lensShape = new THREE.Shape(mappedPts.map((p) => new THREE.Vector2(p.x, p.y)));
    const lensMesh = new THREE.Mesh(new THREE.ShapeGeometry(lensShape), matLens);
    lensMesh.position.z = 0.001;
    glassesGrp.add(lensMesh);

    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx + side * 0.032, 0.009, 0.003),
      new THREE.Vector3(side * 0.098, 0.007, 0.058),
      new THREE.Vector3(side * 0.1, 0.003, 0.12),
    ]);
    glassesGrp.add(new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 10, 0.0015, 5, false), matGoldWire));
  }
  const noseBridge = new THREE.LineCurve3(
    new THREE.Vector3(-0.013, 0.011, 0.001),
    new THREE.Vector3(0.013, 0.011, 0.001)
  );
  glassesGrp.add(new THREE.Mesh(new THREE.TubeGeometry(noseBridge, 6, 0.0017, 5, false), matGoldWire));

  // Articulated Limbs (short botanical camp sleeves smoothly fitted on shoulders, washed jeans, sneakers)
  const limbs = [-1, 1].map((side) => {
    const shoulder = addJoint(body, side * 0.205, 0.415, 0);
    addMesh(shoulder, shortSleeveGeo, matShirt);
    addMesh(shoulder, geos.sphere, matSkin, 0, -0.221, 0, 0.052, 0.088, 0.055);

    const elbow = addJoint(shoulder, 0, -0.248, 0);
    addMesh(elbow, geos.forearm, matSkin);
    addMesh(elbow, geos.sphere, matSkin, 0, -0.272, -0.007, 0.036, 0.072, 0.046);
    addMesh(elbow, geos.sphere, matSkin, -side * 0.023, -0.254, -0.043, 0.018, 0.038, 0.019);

    const hip = addJoint(rig, side * 0.093, 0.917, 0);
    addMesh(hip, relaxedThighGeo, matDenim);

    const knee = addJoint(hip, 0, -0.427, 0);
    addMesh(knee, geos.sphere, matDenim, 0, 0, 0, 0.08, 0.082, 0.082);
    addMesh(knee, relaxedShinGeo, matDenim);

    const ankle = addJoint(knee, 0, -0.41, 0);
    addMesh(ankle, geos.shoe, matBoot);
    addMesh(ankle, geos.sole, matSole);
    addMesh(ankle, geos.box, matSole, 0, 0.004, 0.063, 0.048, 0.012, 0.004, false);

    return { side, shoulder, elbow, hip, knee, ankle };
  });

  for (const l of limbs) {
    l.shoulder.rotation.z = l.side * 0.115;
    l.elbow.rotation.x = 0.12;
    _ikTarget.set(l.side * 0.093, 0.079, 0);
    solveTwoBoneIK(l.hip, l.knee, l.ankle, _ikTarget, _ikKnees, 0.427, 0.41);
  }

  root.userData = {
    rig,
    body,
    head,
    shadowDisk,
    limbs,
    walkPhase: 0,
    age: 0,
    strideSmooth: 0,
    runSmooth: 0,
    punchBlend: 0,
  };
  return root;
}

// Custom 3D Main Character Protagonist matching the user's photo likeness & outfit
// Forward direction in local space = +X
export function createPlayerCharacter3D() {
  return buildUserProtagonist3D();
}

export function animatePlayerCharacter3D(mesh, player, dt) {
  const speed = Math.hypot(player.vx || 0, player.vy || 0);
  updateHumanLocomotion(
    mesh,
    {
      x: player.x,
      y: player.y,
      groundY: Number.isFinite(player.groundY) ? player.groundY : 0.08,
      jumpZ: player.z || 0,
      angle: player.angle || 0,
      speed,
      punching: (player.punchTimer || 0) > 0.12,
    },
    dt
  );
}

function buildLitePedestrian(palette, withBackpack = false) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.rotation.y = -Math.PI / 2;
  root.add(rig);

  const geos = getHumanGeometries();
  const clothTex = getClothTexture();
  const shadeTex = getShadeTexture();

  const mats = {};
  for (const [key, color] of Object.entries(palette)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.02 });
    if (clothTex && (key === 'shirt' || key === 'trousers' || key === 'bag')) m.map = clothTex;
    mats[key] = m;
  }

  const shadowDisk = new THREE.Mesh(
    geos.shadowPlane,
    new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.set(-0.04, 0.012, 0);
  root.add(shadowDisk);

  const body = new THREE.Group();
  body.position.set(0, 0.92, 0);
  rig.add(body);
  body.add(new THREE.Mesh(geos.pelvis, mats.trousers));
  body.add(new THREE.Mesh(geos.torso, mats.shirt));
  body.add(new THREE.Mesh(geos.collar, mats.seam));
  if (withBackpack) body.add(new THREE.Mesh(geos.bag, mats.bag));

  const head = new THREE.Group();
  head.position.set(0, 0.677, -0.006);
  body.add(head);
  head.add(new THREE.Mesh(geos.headSkin, mats.skin));
  head.add(new THREE.Mesh(geos.headHair, mats.hair));

  const limbs = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.208, 0.421, 0);
    body.add(shoulder);
    shoulder.add(new THREE.Mesh(geos.upperArmSleeve, mats.shirt));

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.248, 0);
    shoulder.add(elbow);
    elbow.add(new THREE.Mesh(geos.forearm, mats.skin));

    const hip = new THREE.Group();
    hip.position.set(side * 0.088, 0.917, 0);
    rig.add(hip);
    hip.add(new THREE.Mesh(geos.thigh, mats.trousers));

    const knee = new THREE.Group();
    knee.position.set(0, -0.427, 0);
    hip.add(knee);
    knee.add(new THREE.Mesh(geos.shin, mats.trousers));

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.41, 0);
    knee.add(ankle);
    ankle.add(new THREE.Mesh(geos.shoe, mats.boot));

    return { side, shoulder, elbow, hip, knee, ankle };
  });

  for (const l of limbs) {
    l.shoulder.rotation.z = l.side * 0.105;
    l.elbow.rotation.x = 0.12;
    _ikTarget.set(l.side * 0.088, 0.079, 0);
    solveTwoBoneIK(l.hip, l.knee, l.ankle, _ikTarget, _ikKnees, 0.427, 0.41);
  }

  root.userData = {
    rig,
    body,
    head,
    shadowDisk,
    limbs,
    walkPhase: Math.random() * Math.PI * 2,
    age: 0,
    strideSmooth: 0,
    runSmooth: 0,
    punchBlend: 0,
  };
  return root;
}

const PED_PANTS = [0x1f2937, 0x2a384b, 0x262626, 0x334155, 0x3a3228];
const PED_SKIN = [0x9c6646, 0xb07552, 0x8b583c, 0xbe8562];
const PED_HAIR = [0x1a1512, 0x221d1a, 0x141214];
let _pedCounter = 0;

export function createPedestrian3D(shirtColorHex) {
  const idx = _pedCounter++;
  return buildLitePedestrian(
    {
      shirt: shirtColorHex,
      seam: 0x1e293b,
      trousers: PED_PANTS[idx % PED_PANTS.length],
      boot: 0x2d3238,
      bag: 0x27353f,
      skin: PED_SKIN[idx % PED_SKIN.length],
      hair: PED_HAIR[idx % PED_HAIR.length],
    },
    idx % 3 === 0
  );
}

export function animatePedestrian3D(mesh, ped, dt) {
  const speed = Math.hypot(ped.vx || 0, ped.vy || 0);
  updateHumanLocomotion(
    mesh,
    {
      x: ped.x,
      y: ped.y,
      groundY: Number.isFinite(ped.groundY) ? ped.groundY : 0.08,
      jumpZ: 0,
      angle: ped.angle || 0,
      speed,
      punching: false,
    },
    dt
  );
}

// Realistic Sculpted 3D Vehicles using ExtrudeGeometry automotive silhouettes — nose pointing along +X
export function createVehicleMesh3D(v) {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const { length: L, width: W } = v.spec;
  const paintColor = new THREE.Color(v.color);
  const paintMat = matStd(paintColor, 0.22, 0.58);
  const darkMat = matStd(0x111827, 0.6, 0.3);
  const glassMat = matStd(0x16293d, 0.08, 0.88);
  const tireMat = matStd(0x14181f, 0.9, 0.05);
  const rimMat = matStd(0xdbe2ea, 0.2, 0.88);
  const chromeMat = matStd(0xe2e8f0, 0.15, 0.92);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  const wheels = [];
  const frontHubs = [];

  function addWheel(wx, wz, r = 0.35, thick = 0.23, isFront = false) {
    const hub = new THREE.Group();
    hub.position.set(wx, r, wz);
    const spin = new THREE.Group();

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, thick, 20), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, thick + 0.02, 16), rimMat);
    rim.rotation.x = Math.PI / 2;

    // 5-spoke metallic alloy star pattern
    const spokeGeo = new THREE.BoxGeometry(r * 1.1, 0.045, thick + 0.035);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, darkMat);
      spoke.rotation.z = (s / 3) * Math.PI;
      spin.add(spoke);
    }

    spin.add(tire, rim);
    hub.add(spin);
    root.add(hub);
    wheels.push(spin);
    if (isFront) frontHubs.push(hub);
  }

  let sirenLeft = null;
  let sirenRight = null;
  let brakeMeshL = null;
  let brakeMeshR = null;
  let nitroFlame = null;
  let bikeRider = null;

  if (v.type === 'pulsar_bike') {
    addWheel(L * 0.35, 0, 0.33, 0.14, true);
    addWheel(-L * 0.35, 0, 0.33, 0.14, false);

    // Sculpted frame & belly pan
    const frameMesh = new THREE.Mesh(
      makeExtrudedProfile(
        [
          [-0.65, 0.42], [0.55, 0.42], [0.68, 0.68], [0.3, 0.98],
          [-0.1, 0.94], [-0.4, 0.78], [-0.82, 0.9], [-0.9, 0.74],
        ],
        0.28,
        0.03
      ),
      darkMat
    );
    frameMesh.castShadow = true;
    bodyTilt.add(frameMesh);

    const tankMesh = new THREE.Mesh(
      makeExtrudedProfile(
        [[-0.08, 0.76], [0.44, 0.76], [0.52, 0.98], [0.22, 1.06], [-0.05, 0.94]],
        0.34,
        0.04
      ),
      paintMat
    );
    tankMesh.castShadow = true;
    bodyTilt.add(tankMesh);

    const cowl = new THREE.Mesh(
      makeExtrudedProfile([[0.48, 0.72], [0.78, 0.76], [0.68, 1.02], [0.46, 0.98]], 0.28, 0.03),
      paintMat
    );
    bodyTilt.add(cowl);

    // Twin front forks + clip-on handlebars + chrome muffler
    for (const fz of [-0.09, 0.09]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.74, 8), chromeMat);
      fork.position.set(L * 0.27, 0.68, fz);
      fork.rotation.z = 0.28;
      bodyTilt.add(fork);
    }
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.75, 10), chromeMat);
    muffler.rotation.z = Math.PI / 2 - 0.14;
    muffler.position.set(-0.48, 0.45, 0.18);
    bodyTilt.add(muffler);

    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.74, 8), darkMat);
    bars.rotation.x = Math.PI / 2;
    bars.position.set(L * 0.18, 1.02, 0);
    bodyTilt.add(bars);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headMat);
    hl.position.set(0.76, 0.88, 0);
    bodyTilt.add(hl);

    bikeRider = new THREE.Group();
    const riderBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 10), matStd(0x1e293b, 0.7, 0.1));
    riderBody.position.set(-0.1, 1.18, 0);
    riderBody.rotation.z = -0.38;
    riderBody.castShadow = true;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), matStd(0xeab308, 0.2, 0.35));
    helmet.position.set(0.07, 1.54, 0);
    helmet.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.24), glassMat);
    visor.position.set(0.2, 1.54, 0);
    bikeRider.add(riderBody, helmet, visor);
    bodyTilt.add(bikeRider);
  } else if (v.type === 'auto_rickshaw') {
    addWheel(L * 0.38, 0, 0.27, 0.18, true);
    addWheel(-L * 0.32, -W * 0.44, 0.27, 0.18, false);
    addWheel(-L * 0.32, W * 0.44, 0.27, 0.18, false);

    // Sculpted Bajaj RE green lower shell
    const lowerHull = new THREE.Mesh(
      makeExtrudedProfile(
        [
          [-L * 0.45, 0.26], [L * 0.44, 0.26], [L * 0.48, 0.62],
          [L * 0.26, 0.88], [-L * 0.45, 0.88],
        ],
        W * 0.9,
        0.04
      ),
      matStd(0x15803d, 0.45, 0.2)
    );
    lowerHull.castShadow = true;
    bodyTilt.add(lowerHull);

    // Iconic rounded yellow soft-top canvas roof
    const topCanopy = new THREE.Mesh(
      makeExtrudedProfile(
        [
          [-L * 0.45, 0.88], [L * 0.25, 0.88], [L * 0.18, 1.44],
          [0.0, 1.58], [-L * 0.42, 1.56],
        ],
        W * 0.88,
        0.04
      ),
      matStd(0xfacc15, 0.68, 0.05)
    );
    topCanopy.castShadow = true;
    bodyTilt.add(topCanopy);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, W * 0.66), glassMat);
    windshield.position.set(L * 0.22, 1.15, 0);
    windshield.rotation.z = 0.2;
    bodyTilt.add(windshield);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), headMat);
    hl.position.set(L * 0.48, 0.62, 0);
    bodyTilt.add(hl);
  } else if (v.type === 'campus_cart') {
    addWheel(L * 0.34, -W * 0.48, 0.26, 0.18, true);
    addWheel(L * 0.34, W * 0.48, 0.26, 0.18, true);
    addWheel(-L * 0.34, -W * 0.48, 0.26, 0.18, false);
    addWheel(-L * 0.34, W * 0.48, 0.26, 0.18, false);

    const deck = new THREE.Mesh(
      makeExtrudedProfile(
        [
          [-L * 0.46, 0.24], [L * 0.48, 0.24], [L * 0.48, 0.56],
          [L * 0.22, 0.72], [-L * 0.46, 0.72],
        ],
        W * 0.9,
        0.04
      ),
      paintMat
    );
    deck.castShadow = true;
    bodyTilt.add(deck);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(L * 0.8, 0.09, W * 0.88), matStd(0xf8fafc, 0.55, 0.1));
    roof.position.set(-0.08, 1.56, 0);
    roof.castShadow = true;
    bodyTilt.add(roof);

    for (const [px, pz] of [
      [L * 0.24, -W * 0.38], [L * 0.24, W * 0.38],
      [-L * 0.36, -W * 0.38], [-L * 0.36, W * 0.38],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 6), darkMat);
      post.position.set(px, 1.12, pz);
      bodyTilt.add(post);
    }

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.2), headMat);
    hlL.position.set(L * 0.47, 0.52, -W * 0.3);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.3;
    bodyTilt.add(hlL, hlR);
  } else if (v.type === 'campus_bus') {
    addWheel(L * 0.32, -W * 0.48, 0.46, 0.3, true);
    addWheel(L * 0.32, W * 0.48, 0.46, 0.3, true);
    addWheel(-L * 0.3, -W * 0.48, 0.46, 0.3, false);
    addWheel(-L * 0.3, W * 0.48, 0.46, 0.3, false);

    // Chamfered DTC / Campus Bus body
    const busBody = new THREE.Mesh(
      makeExtrudedProfile(
        [
          [-L * 0.48, 0.42], [L * 0.49, 0.42], [L * 0.5, 1.25],
          [L * 0.44, 2.52], [-L * 0.47, 2.52], [-L * 0.49, 1.25],
        ],
        W * 0.94,
        0.07
      ),
      paintMat
    );
    busBody.castShadow = true;
    bodyTilt.add(busBody);

    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(L * 0.88, 0.72, W * 0.955), glassMat);
    winStrip.position.set(0.04, 1.88, 0);
    bodyTilt.add(winStrip);

    // Front panoramic windshield + orange LED route board
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, W * 0.84), glassMat);
    frontGlass.position.set(L * 0.46, 1.75, 0);
    frontGlass.rotation.z = 0.08;
    const ledBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.18, W * 0.56),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    ledBoard.position.set(L * 0.44, 2.34, 0);
    bodyTilt.add(frontGlass, ledBoard);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(L * 0.86, 0.12, W * 0.84), matStd(0xfef3c7, 0.7, 0.1));
    roof.position.set(0, 2.58, 0);
    bodyTilt.add(roof);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.32), headMat);
    hlL.position.set(L * 0.49, 0.72, -W * 0.34);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.34;
    bodyTilt.add(hlL, hlR);
  } else {
    // Aerodynamic Sculpted Cars: Moksha GT Supercar, Day Scholar Swift Hatchback/Sedan, Security Gypsy SUV
    const isGt = v.type === 'gt_supercar';
    const isSuv = v.type === 'security_suv';
    const wheelR = isSuv ? 0.38 : 0.34;

    addWheel(L * 0.31, -W * 0.46, wheelR, 0.24, true);
    addWheel(L * 0.31, W * 0.46, wheelR, 0.24, true);
    addWheel(-L * 0.31, -W * 0.46, wheelR, 0.24, false);
    addWheel(-L * 0.31, W * 0.46, wheelR, 0.24, false);

    // Side automotive profile curves
    const lowerPts = isGt
      ? [
          [-L * 0.48, 0.24], [L * 0.50, 0.22], [L * 0.51, 0.48],
          [L * 0.22, 0.68], [-L * 0.47, 0.74], [-L * 0.50, 0.52],
        ]
      : isSuv
      ? [
          [-L * 0.48, 0.30], [L * 0.49, 0.30], [L * 0.50, 0.78],
          [L * 0.20, 0.92], [-L * 0.48, 0.94],
        ]
      : [
          [-L * 0.48, 0.26], [L * 0.49, 0.25], [L * 0.50, 0.62],
          [L * 0.22, 0.78], [-L * 0.47, 0.80],
        ];

    const bodyShell = new THREE.Mesh(makeExtrudedProfile(lowerPts, W * 0.92, 0.05), paintMat);
    bodyShell.castShadow = true;
    bodyTilt.add(bodyShell);

    // Sculpted sloped greenhouse / cabin glasshouse
    const cabinPts = isGt
      ? [[-L * 0.36, 0.70], [L * 0.20, 0.66], [L * 0.02, 1.12], [-L * 0.22, 1.12]]
      : isSuv
      ? [[-L * 0.43, 0.90], [L * 0.19, 0.88], [L * 0.06, 1.48], [-L * 0.40, 1.48]]
      : [[-L * 0.36, 0.76], [L * 0.21, 0.74], [L * 0.04, 1.24], [-L * 0.26, 1.24]];

    const cabinGlass = new THREE.Mesh(makeExtrudedProfile(cabinPts, W * 0.80, 0.03), glassMat);
    cabinGlass.castShadow = true;
    bodyTilt.add(cabinGlass);

    // Painted roof cap over glasshouse
    const roofPts = isGt
      ? [[-L * 0.24, 1.07], [L * 0.03, 1.07], [-0.02, 1.15], [-L * 0.22, 1.15]]
      : isSuv
      ? [[-L * 0.41, 1.43], [L * 0.08, 1.43], [L * 0.06, 1.52], [-L * 0.40, 1.52]]
      : [[-L * 0.27, 1.19], [L * 0.05, 1.19], [L * 0.02, 1.27], [-L * 0.25, 1.27]];
    const roofCap = new THREE.Mesh(makeExtrudedProfile(roofPts, W * 0.76, 0.025), paintMat);
    bodyTilt.add(roofCap);

    // Lower bumper & splitter skirt
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(L * 1.0, 0.12, W * 0.92), darkMat);
    splitter.position.set(0, 0.26, 0);
    bodyTilt.add(splitter);

    // Front radiator grille & side mirrors
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, W * 0.48), darkMat);
    grille.position.set(L * 0.50, 0.42, 0);
    bodyTilt.add(grille);

    for (const mz of [-W * 0.46, W * 0.46]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), paintMat);
      mirror.position.set(L * 0.14, isSuv ? 1.0 : 0.82, mz);
      bodyTilt.add(mirror);
    }

    if (isGt) {
      // Racing twin hood/roof stripe + aerodynamic carbon wing
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(L * 0.84, 0.02, W * 0.18), darkMat);
      stripe.position.set(L * 0.04, 0.71, 0);
      bodyTilt.add(stripe);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, W * 0.94), darkMat);
      wing.position.set(-L * 0.45, 0.98, 0);
      wing.rotation.z = -0.08;
      wing.castShadow = true;
      for (const sz of [-W * 0.26, W * 0.26]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.25, 0.06), darkMat);
        strut.position.set(-L * 0.45, 0.85, sz);
        bodyTilt.add(strut);
      }
      bodyTilt.add(wing);
    }

    if (isSuv) {
      // White NSUT Security patrol side doors + rear spare wheel + lightbar
      const doors = new THREE.Mesh(new THREE.BoxGeometry(L * 0.44, 0.52, W * 0.93), matStd(0xf8fafc, 0.35, 0.2));
      doors.position.set(-0.02, 0.62, 0);
      bodyTilt.add(doors);

      const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16), tireMat);
      spareTire.rotation.z = Math.PI / 2;
      spareTire.position.set(-L * 0.52, 0.8, 0);
      bodyTilt.add(spareTire);

      sirenLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, W * 0.3), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      sirenLeft.position.set(-L * 0.12, 1.58, -W * 0.18);
      sirenRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, W * 0.3), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      sirenRight.position.set(-L * 0.12, 1.58, W * 0.18);
      bodyTilt.add(sirenLeft, sirenRight);
    }

    // Glowing LED Headlights & Tail Light Bars
    const hlY = isGt ? 0.46 : isSuv ? 0.68 : 0.54;
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), headMat);
    hlL.position.set(L * 0.49, hlY, -W * 0.31);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.31;
    bodyTilt.add(hlL, hlR);

    brakeMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), tailMat.clone());
    brakeMeshL.position.set(-L * 0.48, hlY + 0.08, -W * 0.3);
    brakeMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), tailMat.clone());
    brakeMeshR.position.set(-L * 0.48, hlY + 0.08, W * 0.3);
    bodyTilt.add(brakeMeshL, brakeMeshR);
  }

  nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 1.25, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  );
  nitroFlame.rotation.z = Math.PI / 2;
  nitroFlame.position.set(-L * 0.56, 0.42, 0);
  nitroFlame.visible = false;
  bodyTilt.add(nitroFlame);

  root.userData = {
    bodyTilt,
    wheels,
    frontHubs,
    sirenLeft,
    sirenRight,
    brakeMeshL,
    brakeMeshR,
    nitroFlame,
    bikeRider,
    wheelSpin: 0,
  };
  return root;
}

export function updateVehicleMesh3D(mesh, v, dt, nowMs) {
  const ud = mesh.userData;
  mesh.position.set(v.x, v.z || 0, v.y);
  mesh.rotation.y = -v.angle;

  const fwdSpeed = v.vx * Math.cos(v.angle) + v.vy * Math.sin(v.angle);
  ud.wheelSpin += fwdSpeed * dt * 2.4;
  for (const w of ud.wheels) {
    w.rotation.z = -ud.wheelSpin;
  }
  for (const h of ud.frontHubs) {
    h.rotation.y = -v.steerVisual * 0.45;
  }

  const targetRoll = v.type === 'pulsar_bike' ? v.steerVisual * 0.32 : v.driftAmount * Math.sign(v.steerVisual || 1) * 0.09;
  ud.bodyTilt.rotation.x += (targetRoll - ud.bodyTilt.rotation.x) * Math.min(1, 10 * dt);

  if (ud.bikeRider) {
    ud.bikeRider.visible = Boolean(v.driver);
  }

  if (ud.nitroFlame) {
    ud.nitroFlame.visible = Boolean(v.nitroActive);
    if (v.nitroActive) {
      const s = 0.8 + Math.random() * 0.55;
      ud.nitroFlame.scale.set(1, s, 1);
    }
  }

  if (ud.brakeMeshL && ud.brakeMeshR) {
    const c = v.braking ? 0xff2222 : 0x7f1d1d;
    ud.brakeMeshL.material.color.setHex(c);
    ud.brakeMeshR.material.color.setHex(c);
  }

  if (ud.sirenLeft && ud.sirenRight) {
    const strobe = Math.floor(nowMs / 130) % 2 === 0;
    const on = v.sirenOn || v.isSecurity;
    ud.sirenLeft.material.color.setHex(on ? (strobe ? 0xff2b2b : 0x2563eb) : 0x450a0a);
    ud.sirenRight.material.color.setHex(on ? (strobe ? 0x2563eb : 0xff2b2b) : 0x172554);
  }
}
