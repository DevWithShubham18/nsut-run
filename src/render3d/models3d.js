import * as THREE from 'three';

// Shared materials helper
function matStd(color, roughness = 0.55, metalness = 0.15, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

// Articulated 3D Main Character (NSUT Student Protagonist)
// Forward direction in local space = +X
export function createPlayerCharacter3D() {
  const root = new THREE.Group();

  const skinMat = matStd(0xd89d72, 0.75, 0.05);
  const jacketMat = matStd(0xfacc15, 0.65, 0.08); // NSUT Varsity Gold
  const trimMat = matStd(0x111827, 0.7, 0.1);
  const jeansMat = matStd(0x1e3a5f, 0.85, 0.05);
  const shoeMat = matStd(0xf8fafc, 0.6, 0.1);
  const packMat = matStd(0x0f172a, 0.8, 0.05);
  const hairMat = matStd(0x18181b, 0.85, 0.05);

  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // Left & Right Legs (hip pivot at y=0.88)
  const makeLeg = (zOff) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.88, zOff);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), jeansMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    pivot.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.25), shoeMat);
    shoe.position.set(0.05, -0.78, 0);
    shoe.castShadow = true;
    pivot.add(shoe);
    return pivot;
  };

  const legL = makeLeg(-0.15);
  const legR = makeLeg(0.15);
  bodyRig.add(legL, legR);

  // Torso (varsity jacket + dark chest stripe)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.66, 0.52), jacketMat);
  torso.position.set(0, 1.21, 0);
  torso.castShadow = true;
  bodyRig.add(torso);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.66, 0.18), trimMat);
  chestStripe.position.set(0, 1.21, 0);
  bodyRig.add(chestStripe);

  // Backpack on -X side
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.36), packMat);
  backpack.position.set(-0.26, 1.24, 0);
  backpack.castShadow = true;
  bodyRig.add(backpack);

  // Arms (shoulder pivot at y=1.48)
  const makeArm = (zOff) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.48, zOff);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.2), trimMat);
    sleeve.position.y = -0.21;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), skinMat);
    hand.position.y = -0.49;
    hand.castShadow = true;
    pivot.add(hand);
    return pivot;
  };

  const armL = makeArm(-0.37);
  const armR = makeArm(0.37);
  bodyRig.add(armL, armR);

  // Head + Hair + Shades
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  head.position.set(0, 1.74, 0);
  head.castShadow = true;
  bodyRig.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.35), hairMat);
  hair.position.set(-0.02, 1.9, 0);
  head.castShadow = true;
  bodyRig.add(hair);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.3), trimMat);
  shades.position.set(0.16, 1.76, 0);
  bodyRig.add(shades);

  // Ground shadow circle
  const shadowDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = 0.03;
  root.add(shadowDisk);

  root.userData = { bodyRig, legL, legR, armL, armR, walkPhase: 0 };
  return root;
}

export function animatePlayerCharacter3D(mesh, player, dt) {
  const { bodyRig, legL, legR, armL, armR } = mesh.userData;
  mesh.position.set(player.x, 0, player.y);
  mesh.rotation.y = -player.angle;

  const speed = Math.hypot(player.vx, player.vy);
  const jumpY = Math.max(0, player.z || 0);
  bodyRig.position.y = jumpY;

  if (jumpY > 0.08) {
    // Airborne jump pose
    legL.rotation.z = 0.45;
    legR.rotation.z = -0.35;
    armL.rotation.z = -0.8;
    armR.rotation.z = 0.8;
    return;
  }

  if (player.punchTimer > 0.15) {
    // Punch / shove pose
    armR.rotation.z = 1.45;
    armL.rotation.z = -0.4;
    return;
  }

  if (speed > 0.4) {
    const strideFreq = speed > 7 ? 14 : 9.5;
    mesh.userData.walkPhase += dt * strideFreq;
    const p = mesh.userData.walkPhase;
    const amp = speed > 7 ? 0.82 : 0.56;
    legL.rotation.z = Math.sin(p) * amp;
    legR.rotation.z = -Math.sin(p) * amp;
    armL.rotation.z = -Math.sin(p) * amp * 0.85;
    armR.rotation.z = Math.sin(p) * amp * 0.85;
    bodyRig.position.y = Math.abs(Math.sin(p)) * (speed > 7 ? 0.12 : 0.06);
  } else {
    // Smooth settle to idle
    legL.rotation.z *= Math.exp(-12 * dt);
    legR.rotation.z *= Math.exp(-12 * dt);
    armL.rotation.z *= Math.exp(-12 * dt);
    armR.rotation.z *= Math.exp(-12 * dt);
    bodyRig.position.y = Math.sin(performance.now() * 0.003) * 0.02;
  }
}

export function createPedestrian3D(shirtColorHex) {
  const g = new THREE.Group();
  const shirtMat = matStd(shirtColorHex, 0.75, 0.05);
  const pantsMat = matStd(0x1f2937, 0.85, 0.05);
  const skinMat = matStd(0xd89d72, 0.75, 0.05);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), pantsMat);
  legL.position.set(0, 0.36, -0.11);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), pantsMat);
  legR.position.set(0, 0.36, 0.11);
  legR.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.42), shirtMat);
  torso.position.set(0, 1.02, 0);
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinMat);
  head.position.set(0, 1.48, 0);
  head.castShadow = true;

  g.add(legL, legR, torso, head);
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
  const paintMat = matStd(paintColor, 0.32, 0.45);
  const darkMat = matStd(0x0f172a, 0.7, 0.2);
  const glassMat = matStd(0x1e293b, 0.15, 0.75);
  const tireMat = matStd(0x111827, 0.9, 0.05);
  const rimMat = matStd(0xcbd5e1, 0.3, 0.8);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  const wheels = [];
  const frontHubs = [];

  function addWheel(wx, wz, r = 0.36, thick = 0.22, isFront = false) {
    const hub = new THREE.Group();
    hub.position.set(wx, r, wz);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, thick, 14), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, thick + 0.02, 10), rimMat);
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
    addWheel(L * 0.34, 0, 0.33, 0.14, true);
    addWheel(-L * 0.34, 0, 0.33, 0.14, false);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(L * 0.75, 0.42, 0.28), paintMat);
    frame.position.set(0, 0.62, 0);
    frame.castShadow = true;
    bodyTilt.add(frame);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.26, 0.34), paintMat);
    tank.position.set(0.22, 0.9, 0);
    bodyTilt.add(tank);

    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.14), darkMat);
    fork.position.set(L * 0.28, 0.7, 0);
    fork.rotation.z = 0.28;
    bodyTilt.add(fork);

    const bars = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.76), rimMat);
    bars.position.set(L * 0.2, 1.02, 0);
    bodyTilt.add(bars);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.2), headMat);
    hl.position.set(L * 0.4, 0.88, 0);
    bodyTilt.add(hl);

    // Optional rider visible when occupied
    bikeRider = new THREE.Group();
    const riderBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.42), matStd(0x1e293b, 0.7, 0.1));
    riderBody.position.set(-0.08, 1.18, 0);
    riderBody.rotation.z = -0.35;
    riderBody.castShadow = true;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), matStd(0xfacc15, 0.3, 0.2));
    helmet.position.set(0.06, 1.54, 0);
    helmet.castShadow = true;
    bikeRider.add(riderBody, helmet);
    bodyTilt.add(bikeRider);
  } else if (v.type === 'auto_rickshaw') {
    addWheel(L * 0.36, 0, 0.28, 0.18, true);
    addWheel(-L * 0.32, -W * 0.44, 0.28, 0.18, false);
    addWheel(-L * 0.32, W * 0.44, 0.28, 0.18, false);

    // Classic green body + yellow rounded canopy
    const base = new THREE.Mesh(new THREE.BoxGeometry(L * 0.88, 0.65, W * 0.9), matStd(0x15803d, 0.5, 0.15));
    base.position.set(0, 0.56, 0);
    base.castShadow = true;
    bodyTilt.add(base);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(L * 0.35, 0.6, W * 0.56), matStd(0x15803d, 0.5, 0.15));
    nose.position.set(L * 0.34, 0.56, 0);
    nose.castShadow = true;
    bodyTilt.add(nose);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(L * 0.68, 0.78, W * 0.86), matStd(0xfacc15, 0.7, 0.05));
    canopy.position.set(-L * 0.1, 1.24, 0);
    canopy.castShadow = true;
    bodyTilt.add(canopy);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, W * 0.62), glassMat);
    windshield.position.set(L * 0.26, 1.15, 0);
    windshield.rotation.z = 0.25;
    bodyTilt.add(windshield);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), headMat);
    hl.position.set(L * 0.5, 0.62, 0);
    bodyTilt.add(hl);
  } else if (v.type === 'campus_cart') {
    addWheel(L * 0.34, -W * 0.48, 0.26, 0.18, true);
    addWheel(L * 0.34, W * 0.48, 0.26, 0.18, true);
    addWheel(-L * 0.34, -W * 0.48, 0.26, 0.18, false);
    addWheel(-L * 0.34, W * 0.48, 0.26, 0.18, false);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(L * 0.94, 0.45, W * 0.9), paintMat);
    deck.position.set(0, 0.45, 0);
    deck.castShadow = true;
    bodyTilt.add(deck);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(L * 0.76, 0.1, W * 0.88), matStd(0xf8fafc, 0.6, 0.1));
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

    const chassisH = isGt ? 0.46 : isSuv ? 0.68 : 0.54;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(L * 0.96, chassisH, W * 0.92), paintMat);
    chassis.position.set(0, wheelR * 0.85 + chassisH / 2, 0);
    chassis.castShadow = true;
    bodyTilt.add(chassis);

    const cabinH = isGt ? 0.44 : isSuv ? 0.62 : 0.52;
    const cabinL = isSuv ? L * 0.62 : L * 0.5;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinL, cabinH, W * 0.78), glassMat);
    cabin.position.set(isGt ? -0.18 : -0.1, wheelR * 0.85 + chassisH + cabinH / 2 - 0.04, 0);
    cabin.castShadow = true;
    bodyTilt.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(cabinL * 0.74, 0.08, W * 0.72), paintMat);
    roof.position.set(cabin.position.x, cabin.position.y + cabinH / 2 + 0.02, 0);
    bodyTilt.add(roof);

    if (isGt) {
      // Racing stripe & rear carbon spoiler
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(L * 0.97, 0.04, W * 0.24), darkMat);
      stripe.position.set(0, wheelR * 0.85 + chassisH + 0.01, 0);
      bodyTilt.add(stripe);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, W * 0.94), darkMat);
      wing.position.set(-L * 0.44, wheelR * 0.85 + chassisH + 0.22, 0);
      wing.castShadow = true;
      bodyTilt.add(wing);
    }

    if (isSuv) {
      // White patrol doors & red/blue lightbar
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

    // Headlights & Taillights
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.3), headMat);
    hlL.position.set(L * 0.48, chassis.position.y + 0.04, -W * 0.3);
    const hlR = hlL.clone();
    hlR.position.z = W * 0.3;
    bodyTilt.add(hlL, hlR);

    brakeMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.28), tailMat.clone());
    brakeMeshL.position.set(-L * 0.48, chassis.position.y + 0.04, -W * 0.3);
    brakeMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.28), tailMat.clone());
    brakeMeshR.position.set(-L * 0.48, chassis.position.y + 0.04, W * 0.3);
    bodyTilt.add(brakeMeshL, brakeMeshR);
  }

  // Nitro flame cone behind vehicle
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

  // Subtle suspension roll on drifts & bike lean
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
