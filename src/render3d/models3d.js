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

// Sculpted, realistically proportioned 3D GTA-style NSUT Student Protagonist (~1.78m)
// Forward direction in local space = +X
export function createPlayerCharacter3D() {
  const root = new THREE.Group();

  const skinMat = matStd(0xd4966e, 0.72, 0.03);
  const hoodieMat = matStd(0x1f2937, 0.78, 0.06); // Sleek Charcoal Varsity Hoodie
  const accentGoldMat = matStd(0xd99b1e, 0.65, 0.12); // NSUT Amber Gold chest stripe & sleeves accent
  const shirtMat = matStd(0xe2e8f0, 0.8, 0.02);
  const jeansMat = matStd(0x233856, 0.86, 0.04);
  const shoeMat = matStd(0xf1f5f9, 0.55, 0.08);
  const soleMat = matStd(0x111827, 0.85, 0.04);
  const packMat = matStd(0x141820, 0.78, 0.1);
  const hairMat = matStd(0x161419, 0.8, 0.08);
  const metalMat = matStd(0x94a3b8, 0.25, 0.8);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.17, 14), jeansMat);
  pelvis.position.set(0, 0.88, 0);
  pelvis.scale.set(0.84, 1, 1.08);
  pelvis.castShadow = true;
  bodyRig.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14), soleMat);
  belt.position.set(0, 0.94, 0);
  belt.scale.set(0.85, 1, 1.09);
  bodyRig.add(belt);

  // Articulated Legs with Sneakers & Treads
  const makeLeg = (zOff) => {
    const hip = new THREE.Group();
    hip.position.set(0, 0.84, zOff);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.27, 6, 12), jeansMat);
    thigh.position.y = -0.195;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.39, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.25, 6, 12), jeansMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.13, 6, 10), shoeMat);
    shoe.rotation.z = Math.PI / 2;
    shoe.position.set(0.055, -0.37, 0);
    shoe.scale.set(0.95, 1, 1.05);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.14), soleMat);
    sole.position.set(0.05, -0.425, 0);
    knee.add(shoe, sole);

    return { hip, knee };
  };

  const legL = makeLeg(-0.105);
  const legR = makeLeg(0.105);
  bodyRig.add(legL.hip, legR.hip);

  // Sculpted Athletic Upper Torso (Bomber/Varsity Jacket + Inner Tee + Hood Collar)
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.94, 0);
  bodyRig.add(upperTorso);

  const torsoCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.31, 8, 14), hoodieMat);
  torsoCore.scale.set(0.76, 1, 1.18);
  torsoCore.position.set(0, 0.28, 0);
  torsoCore.castShadow = true;
  upperTorso.add(torsoCore);

  // White tee & varsity front stripe
  const frontTee = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.44, 10), shirtMat);
  frontTee.scale.set(0.45, 1, 0.95);
  frontTee.position.set(0.115, 0.3, 0);
  upperTorso.add(frontTee);

  const shoulderYoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.28, 6, 12), accentGoldMat);
  shoulderYoke.rotation.x = Math.PI / 2;
  shoulderYoke.scale.set(0.85, 1, 0.6);
  shoulderYoke.position.set(-0.01, 0.47, 0);
  upperTorso.add(shoulderYoke);

  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.045, 8, 14), hoodieMat);
  hoodCollar.rotation.x = Math.PI / 2;
  hoodCollar.rotation.y = 0.25;
  hoodCollar.position.set(-0.03, 0.56, 0);
  upperTorso.add(hoodCollar);

  // Slim Contoured Campus Backpack with Straps
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.24, 6, 10), packMat);
  pack.scale.set(0.7, 1, 1.25);
  pack.position.set(-0.18, 0.3, 0);
  pack.castShadow = true;
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22), accentGoldMat);
  packPocket.position.set(-0.245, 0.22, 0);
  upperTorso.add(pack, packPocket);

  // Articulated Arms with Jacket Sleeves & Hands
  const makeArm = (zOff) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.47, zOff);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), accentGoldMat);
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.2, 6, 10), hoodieMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.18, 6, 10), hoodieMat);
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.048, 0.04, 10), accentGoldMat);
    cuff.position.y = -0.23;
    elbow.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.scale.set(1.0, 1.18, 0.8);
    hand.position.y = -0.28;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const armL = makeArm(-0.255);
  const armR = makeArm(0.255);
  upperTorso.add(armL.shoulder, armR.shoulder);

  // Sculpted Neck & Detailed Head (jawline, nose bridge, ears, styled hair, sunglasses)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 0.12, 12), skinMat);
  neck.position.set(0.01, 0.62, 0);
  upperTorso.add(neck);

  const headGrp = new THREE.Group();
  headGrp.position.set(0.02, 0.77, 0);
  upperTorso.add(headGrp);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 14), skinMat);
  cranium.scale.set(1.0, 1.14, 0.9);
  cranium.castShadow = true;
  headGrp.add(cranium);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.078, 0.09, 12), skinMat);
  jaw.position.set(0.018, -0.07, 0);
  headGrp.add(jaw);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 6), skinMat);
  nose.rotation.z = -Math.PI / 2.2;
  nose.position.set(0.14, -0.015, 0);
  headGrp.add(nose);

  for (const ez of [-0.122, 0.122]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), skinMat);
    ear.scale.set(0.6, 1.1, 0.45);
    ear.position.set(-0.01, -0.01, ez);
    headGrp.add(ear);
  }

  // Layered Modern Hair
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.146, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCrown.position.set(-0.015, 0.028, 0);
  hairCrown.rotation.z = 0.22;
  hairCrown.castShadow = true;
  const hairFront = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 8), hairMat);
  hairFront.rotation.x = Math.PI / 2;
  hairFront.position.set(0.065, 0.115, 0);
  headGrp.add(hairCrown, hairFront);

  // Aviator Sunglasses
  const lensMat = matStd(0x090d16, 0.08, 0.9);
  for (const sz of [-0.045, 0.045]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.062), lensMat);
    lens.position.set(0.128, 0.018, sz);
    headGrp.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.18), metalMat);
  bridge.position.set(0.132, 0.028, 0);
  headGrp.add(bridge);

  // Soft contact shadow disk
  const shadowDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = 0.06;
  root.add(shadowDisk);

  root.userData = { bodyRig, upperTorso, headGrp, legL, legR, armL, armR, walkPhase: 0 };
  return root;
}

export function animatePlayerCharacter3D(mesh, player, dt) {
  const { bodyRig, upperTorso, legL, legR, armL, armR } = mesh.userData;
  mesh.position.set(player.x, 0, player.y);
  mesh.rotation.y = -player.angle;

  const speed = Math.hypot(player.vx, player.vy);
  const jumpY = Math.max(0, player.z || 0);
  bodyRig.position.y = jumpY;

  if (jumpY > 0.08) {
    legL.hip.rotation.z = 0.55;
    legL.knee.rotation.z = -0.8;
    legR.hip.rotation.z = -0.25;
    legR.knee.rotation.z = -0.5;
    armL.shoulder.rotation.z = -0.85;
    armR.shoulder.rotation.z = 0.85;
    upperTorso.rotation.z = -0.1;
    return;
  }

  if (player.punchTimer > 0.12) {
    armR.shoulder.rotation.z = 1.4;
    armR.elbow.rotation.z = 0.25;
    armL.shoulder.rotation.z = -0.45;
    upperTorso.rotation.z = -0.12;
    return;
  }

  if (speed > 0.45) {
    const sprinting = speed > 7.2;
    const strideFreq = sprinting ? 13.5 : 9.2;
    mesh.userData.walkPhase += dt * strideFreq;
    const p = mesh.userData.walkPhase;
    const amp = sprinting ? 0.78 : 0.48;

    legL.hip.rotation.z = Math.sin(p) * amp;
    legR.hip.rotation.z = -Math.sin(p) * amp;
    legL.knee.rotation.z = Math.min(0, -Math.cos(p) * 0.62 - 0.15);
    legR.knee.rotation.z = Math.min(0, Math.cos(p) * 0.62 - 0.15);

    armL.shoulder.rotation.z = -Math.sin(p) * amp * 0.82;
    armR.shoulder.rotation.z = Math.sin(p) * amp * 0.82;
    armL.elbow.rotation.z = sprinting ? 0.75 : 0.35;
    armR.elbow.rotation.z = sprinting ? 0.75 : 0.35;

    upperTorso.rotation.z = sprinting ? -0.16 : -0.05;
    upperTorso.rotation.y = Math.sin(p) * 0.08;
    bodyRig.position.y = Math.abs(Math.sin(p)) * (sprinting ? 0.08 : 0.038);
  } else {
    const decay = Math.exp(-12 * dt);
    legL.hip.rotation.z *= decay;
    legR.hip.rotation.z *= decay;
    legL.knee.rotation.z *= decay;
    legR.knee.rotation.z *= decay;
    armL.shoulder.rotation.z *= decay;
    armR.shoulder.rotation.z *= decay;
    armL.elbow.rotation.z = 0.12;
    armR.elbow.rotation.z = 0.12;
    upperTorso.rotation.z *= decay;
    upperTorso.rotation.y *= decay;
    bodyRig.position.y = Math.sin(performance.now() * 0.003) * 0.012;
  }
}

export function createPedestrian3D(shirtColorHex) {
  const g = new THREE.Group();
  const shirtMat = matStd(shirtColorHex, 0.76, 0.04);
  const pantsMat = matStd(0x1f2937, 0.85, 0.04);
  const skinMat = matStd(0xd4966e, 0.75, 0.03);
  const hairMat = matStd(0x18181b, 0.85, 0.04);

  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.54, 4, 8), pantsMat);
  legL.position.set(0, 0.38, -0.095);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.54, 4, 8), pantsMat);
  legR.position.set(0, 0.38, 0.095);
  legR.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.34, 6, 10), shirtMat);
  torso.scale.set(0.74, 1, 1.12);
  torso.position.set(0, 1.03, 0);
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), skinMat);
  head.position.set(0, 1.46, 0);
  head.castShadow = true;

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.136, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(-0.01, 1.48, 0);
  g.add(legL, legR, torso, head, hair);

  g.userData = { legL, legR, phase: Math.random() * Math.PI * 2 };
  return g;
}

export function animatePedestrian3D(mesh, ped, dt) {
  mesh.position.set(ped.x, 0, ped.y);
  mesh.rotation.y = -ped.angle;
  const spd = Math.hypot(ped.vx, ped.vy);
  mesh.userData.phase += dt * (spd > 2.5 ? 12 : 7);
  const swing = Math.sin(mesh.userData.phase) * 0.45;
  mesh.userData.legL.rotation.z = swing;
  mesh.userData.legR.rotation.z = -swing;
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
