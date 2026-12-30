import * as THREE from 'three';

function matStd(color, roughness = 0.55, metalness = 0.15, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

// Sculpted, realistically proportioned 3D Main Character (~1.78m tall)
// Forward direction in local space = +X
export function createPlayerCharacter3D() {
  const root = new THREE.Group();

  const skinMat = matStd(0xd89c72, 0.72, 0.04);
  const jacketMat = matStd(0xeab308, 0.62, 0.08); // NSUT Varsity Gold
  const sleeveMat = matStd(0x111827, 0.68, 0.1);
  const jeansMat = matStd(0x1e3a5f, 0.85, 0.04);
  const shoeMat = matStd(0xf8fafc, 0.55, 0.1);
  const soleMat = matStd(0x0f172a, 0.85, 0.05);
  const packMat = matStd(0x18181b, 0.78, 0.08);
  const hairMat = matStd(0x141418, 0.82, 0.06);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.18, 12), jeansMat);
  pelvis.position.set(0, 0.88, 0);
  pelvis.castShadow = true;
  bodyRig.add(pelvis);

  // Articulated Legs with Sneakers
  const makeLeg = (zOff) => {
    const hip = new THREE.Group();
    hip.position.set(0, 0.84, zOff);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 6, 10), jeansMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.26, 6, 10), jeansMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.1, 0.15), shoeMat);
    shoe.position.set(0.045, -0.37, 0);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.16), soleMat);
    sole.position.set(0.045, -0.42, 0);
    knee.add(shoe, sole);

    return { hip, knee };
  };

  const legL = makeLeg(-0.115);
  const legR = makeLeg(0.115);
  bodyRig.add(legL.hip, legR.hip);

  // Sculpted Torso Group (allows forward sprint lean)
  const upperTorso = new THREE.Group();
  upperTorso.position.set(0, 0.94, 0);
  bodyRig.add(upperTorso);

  const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 8, 12), jacketMat);
  jacket.scale.set(0.78, 1, 1.15);
  jacket.position.set(0, 0.28, 0);
  jacket.castShadow = true;
  upperTorso.add(jacket);

  // Dark center zip strip & collar
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.14), sleeveMat);
  zip.position.set(0.13, 0.28, 0);
  upperTorso.add(zip);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 12), sleeveMat);
  collar.position.set(0, 0.55, 0);
  upperTorso.add(collar);

  // Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.42, 0.3), packMat);
  pack.position.set(-0.2, 0.3, 0);
  pack.castShadow = true;
  upperTorso.add(pack);

  // Articulated Arms
  const makeArm = (zOff) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.48, zOff);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 6, 10), sleeveMat);
    upperArm.position.y = -0.15;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.19, 6, 10), sleeveMat);
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), skinMat);
    hand.position.y = -0.27;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const armL = makeArm(-0.26);
  const armR = makeArm(0.26);
  upperTorso.add(armL.shoulder, armR.shoulder);

  // Neck + Sculpted Head + Hair + Sunglasses
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.12, 10), skinMat);
  neck.position.set(0, 0.62, 0);
  upperTorso.add(neck);

  const headGrp = new THREE.Group();
  headGrp.position.set(0.01, 0.77, 0);
  upperTorso.add(headGrp);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  head.scale.set(1.02, 1.12, 0.94);
  head.castShadow = true;
  headGrp.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(-0.01, 0.03, 0);
  hair.rotation.z = 0.2;
  hair.castShadow = true;
  headGrp.add(hair);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.23), sleeveMat);
  shades.position.set(0.135, 0.02, 0);
  headGrp.add(shades);

  // Soft contact shadow disk
  const shadowDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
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
    const amp = sprinting ? 0.82 : 0.52;

    legL.hip.rotation.z = Math.sin(p) * amp;
    legR.hip.rotation.z = -Math.sin(p) * amp;
    legL.knee.rotation.z = Math.min(0, -Math.cos(p) * 0.65 - 0.18);
    legR.knee.rotation.z = Math.min(0, Math.cos(p) * 0.65 - 0.18);

    armL.shoulder.rotation.z = -Math.sin(p) * amp * 0.85;
    armR.shoulder.rotation.z = Math.sin(p) * amp * 0.85;
    armL.elbow.rotation.z = sprinting ? 0.75 : 0.35;
    armR.elbow.rotation.z = sprinting ? 0.75 : 0.35;

    upperTorso.rotation.z = sprinting ? -0.18 : -0.06;
    bodyRig.position.y = Math.abs(Math.sin(p)) * (sprinting ? 0.1 : 0.045);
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
    bodyRig.position.y = Math.sin(performance.now() * 0.003) * 0.015;
  }
}

export function createPedestrian3D(shirtColorHex) {
  const g = new THREE.Group();
  const shirtMat = matStd(shirtColorHex, 0.75, 0.05);
  const pantsMat = matStd(0x1f2937, 0.85, 0.05);
  const skinMat = matStd(0xd89d72, 0.75, 0.05);
  const hairMat = matStd(0x18181b, 0.85, 0.05);

  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.56, 4, 8), pantsMat);
  legL.position.set(0, 0.38, -0.1);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.56, 4, 8), pantsMat);
  legR.position.set(0, 0.38, 0.1);
  legR.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.36, 6, 10), shirtMat);
  torso.scale.set(0.75, 1, 1.12);
  torso.position.set(0, 1.04, 0);
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 10), skinMat);
  head.position.set(0, 1.48, 0);
  head.castShadow = true;

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(-0.01, 1.5, 0);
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

// 3D Vehicles — all oriented with nose pointing along +X
export function createVehicleMesh3D(v) {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const { length: L, width: W } = v.spec;
  const paintColor = new THREE.Color(v.color);
  const paintMat = matStd(paintColor, 0.28, 0.52);
  const darkMat = matStd(0x0f172a, 0.65, 0.25);
  const glassMat = matStd(0x162436, 0.12, 0.85);
  const tireMat = matStd(0x111827, 0.9, 0.05);
  const rimMat = matStd(0xd4dce6, 0.25, 0.85);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  const wheels = [];
  const frontHubs = [];

  function addWheel(wx, wz, r = 0.36, thick = 0.22, isFront = false) {
    const hub = new THREE.Group();
    hub.position.set(wx, r, wz);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, thick, 16), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, thick + 0.02, 12), rimMat);
    rim.rotation.x = Math.PI / 2;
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

    const frame = new THREE.Mesh(new THREE.BoxGeometry(L * 0.72, 0.38, 0.24), darkMat);
    frame.position.set(0, 0.58, 0);
    frame.castShadow = true;
    bodyTilt.add(frame);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.34), paintMat);
    tank.position.set(0.2, 0.88, 0);
    tank.castShadow = true;
    bodyTilt.add(tank);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.26), paintMat);
    tail.position.set(-0.55, 0.84, 0);
    tail.rotation.z = -0.18;
    bodyTilt.add(tail);

    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), rimMat);
    fork.position.set(L * 0.28, 0.68, 0);
    fork.rotation.z = 0.28;
    bodyTilt.add(fork);

    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 8), darkMat);
    bars.rotation.x = Math.PI / 2;
    bars.position.set(L * 0.2, 1.02, 0);
    bodyTilt.add(bars);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headMat);
    hl.position.set(L * 0.4, 0.88, 0);
    bodyTilt.add(hl);

    bikeRider = new THREE.Group();
    const riderBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 10), matStd(0x1e293b, 0.7, 0.1));
    riderBody.position.set(-0.08, 1.18, 0);
    riderBody.rotation.z = -0.35;
    riderBody.castShadow = true;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), matStd(0xfacc15, 0.25, 0.25));
    helmet.position.set(0.06, 1.54, 0);
    helmet.castShadow = true;
    bikeRider.add(riderBody, helmet);
    bodyTilt.add(bikeRider);
  } else if (v.type === 'auto_rickshaw') {
    addWheel(L * 0.38, 0, 0.27, 0.18, true);
    addWheel(-L * 0.32, -W * 0.44, 0.27, 0.18, false);
    addWheel(-L * 0.32, W * 0.44, 0.27, 0.18, false);

    const base = new THREE.Mesh(new THREE.BoxGeometry(L * 0.86, 0.62, W * 0.88), matStd(0x15803d, 0.48, 0.15));
    base.position.set(-0.04, 0.55, 0);
    base.castShadow = true;
    bodyTilt.add(base);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(L * 0.34, 0.56, W * 0.54), matStd(0x15803d, 0.48, 0.15));
    nose.position.set(L * 0.34, 0.54, 0);
    nose.castShadow = true;
    bodyTilt.add(nose);

    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.44, W * 0.46, L * 0.72, 12, 1, false, 0, Math.PI), matStd(0xfacc15, 0.7, 0.05));
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.x = Math.PI / 2;
    canopy.position.set(-L * 0.1, 1.24, 0);
    canopy.castShadow = true;
    bodyTilt.add(canopy);

    const canopyBack = new THREE.Mesh(new THREE.BoxGeometry(L * 0.68, 0.45, W * 0.86), matStd(0xfacc15, 0.7, 0.05));
    canopyBack.position.set(-L * 0.1, 1.06, 0);
    bodyTilt.add(canopyBack);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, W * 0.6), glassMat);
    windshield.position.set(L * 0.28, 1.12, 0);
    windshield.rotation.z = 0.22;
    bodyTilt.add(windshield);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), headMat);
    hl.position.set(L * 0.5, 0.62, 0);
    bodyTilt.add(hl);
  } else if (v.type === 'campus_cart') {
    addWheel(L * 0.34, -W * 0.48, 0.26, 0.18, true);
    addWheel(L * 0.34, W * 0.48, 0.26, 0.18, true);
    addWheel(-L * 0.34, -W * 0.48, 0.26, 0.18, false);
    addWheel(-L * 0.34, W * 0.48, 0.26, 0.18, false);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(L * 0.94, 0.42, W * 0.9), paintMat);
    deck.position.set(0, 0.44, 0);
    deck.castShadow = true;
    bodyTilt.add(deck);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(L * 0.78, 0.1, W * 0.88), matStd(0xf8fafc, 0.6, 0.1));
    roof.position.set(-0.08, 1.56, 0);
    roof.castShadow = true;
    bodyTilt.add(roof);

    for (const [px, pz] of [
      [L * 0.24, -W * 0.38],
      [L * 0.24, W * 0.38],
      [-L * 0.36, -W * 0.38],
      [-L * 0.36, W * 0.38],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 6), darkMat);
      post.position.set(px, 1.12, pz);
      bodyTilt.add(post);
    }

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.2), headMat);
    hlL.position.set(L * 0.46, 0.54, -W * 0.3);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.3;
    bodyTilt.add(hlL, hlR);
  } else if (v.type === 'campus_bus') {
    addWheel(L * 0.32, -W * 0.48, 0.46, 0.3, true);
    addWheel(L * 0.32, W * 0.48, 0.46, 0.3, true);
    addWheel(-L * 0.3, -W * 0.48, 0.46, 0.3, false);
    addWheel(-L * 0.3, W * 0.48, 0.46, 0.3, false);

    const busBody = new THREE.Mesh(new THREE.BoxGeometry(L * 0.96, 2.1, W * 0.94), paintMat);
    busBody.position.set(0, 1.48, 0);
    busBody.castShadow = true;
    bodyTilt.add(busBody);

    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(L * 0.88, 0.72, W * 0.96), glassMat);
    winStrip.position.set(0.06, 1.85, 0);
    bodyTilt.add(winStrip);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, 0.14, W * 0.86), matStd(0xfef3c7, 0.7, 0.1));
    roof.position.set(0, 2.58, 0);
    bodyTilt.add(roof);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.32), headMat);
    hlL.position.set(L * 0.48, 0.72, -W * 0.34);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.34;
    bodyTilt.add(hlL, hlR);
  } else {
    // Sedans, GT Supercar, Security SUV
    const isGt = v.type === 'gt_supercar';
    const isSuv = v.type === 'security_suv';
    const wheelR = isSuv ? 0.4 : 0.34;

    addWheel(L * 0.3, -W * 0.48, wheelR, 0.24, true);
    addWheel(L * 0.3, W * 0.48, wheelR, 0.24, true);
    addWheel(-L * 0.3, -W * 0.48, wheelR, 0.24, false);
    addWheel(-L * 0.3, W * 0.48, wheelR, 0.24, false);

    const chassisH = isGt ? 0.44 : isSuv ? 0.66 : 0.52;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(L * 0.96, chassisH, W * 0.92), paintMat);
    chassis.position.set(0, wheelR * 0.85 + chassisH / 2, 0);
    chassis.castShadow = true;
    bodyTilt.add(chassis);

    // Lower front splitter & rear bumper trim
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(L * 0.99, 0.14, W * 0.93), darkMat);
    bumper.position.set(0, wheelR * 0.82 + 0.07, 0);
    bodyTilt.add(bumper);

    const cabinH = isGt ? 0.42 : isSuv ? 0.6 : 0.5;
    const cabinL = isSuv ? L * 0.62 : L * 0.5;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinL, cabinH, W * 0.78), glassMat);
    cabin.position.set(isGt ? -0.18 : -0.1, wheelR * 0.85 + chassisH + cabinH / 2 - 0.04, 0);
    cabin.castShadow = true;
    bodyTilt.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(cabinL * 0.74, 0.08, W * 0.72), paintMat);
    roof.position.set(cabin.position.x, cabin.position.y + cabinH / 2 + 0.02, 0);
    bodyTilt.add(roof);

    if (isGt) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(L * 0.97, 0.04, W * 0.22), darkMat);
      stripe.position.set(0, wheelR * 0.85 + chassisH + 0.01, 0);
      bodyTilt.add(stripe);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, W * 0.94), darkMat);
      wing.position.set(-L * 0.44, wheelR * 0.85 + chassisH + 0.24, 0);
      wing.castShadow = true;
      const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.08), darkMat);
      strutL.position.set(-L * 0.44, wheelR * 0.85 + chassisH + 0.12, -W * 0.26);
      const strutR = strutL.clone();
      strutR.position.z = W * 0.26;
      bodyTilt.add(wing, strutL, strutR);
    }

    if (isSuv) {
      const doors = new THREE.Mesh(new THREE.BoxGeometry(L * 0.36, chassisH * 0.92, W * 0.94), matStd(0xf8fafc, 0.4, 0.2));
      doors.position.set(0.06, chassis.position.y, 0);
      bodyTilt.add(doors);

      sirenLeft = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.14, W * 0.32),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      sirenLeft.position.set(0.05, roof.position.y + 0.11, -W * 0.18);
      sirenRight = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.14, W * 0.32),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
      );
      sirenRight.position.set(0.05, roof.position.y + 0.11, W * 0.18);
      bodyTilt.add(sirenLeft, sirenRight);
    }

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.3), headMat);
    hlL.position.set(L * 0.48, chassis.position.y + 0.05, -W * 0.3);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.3;
    bodyTilt.add(hlL, hlR);

    brakeMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.28), tailMat.clone());
    brakeMeshL.position.set(-L * 0.48, chassis.position.y + 0.05, -W * 0.3);
    brakeMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.28), tailMat.clone());
    brakeMeshR.position.set(-L * 0.48, chassis.position.y + 0.05, W * 0.3);
    bodyTilt.add(brakeMeshL, brakeMeshR);
  }

  nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.35, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  );
  nitroFlame.rotation.z = Math.PI / 2;
  nitroFlame.position.set(-L * 0.56, 0.45, 0);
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
