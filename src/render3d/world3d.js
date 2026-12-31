import * as THREE from 'three';
import {
  CAMPUS_ORIGIN_METERS,
  OSM_ROADS,
  ROADS,
  STUNT_RAMPS,
  getCampusGroundHeight,
  registerCampusRuntime,
} from '../map/nsutWorld.js';
import {
  animatePedestrian3D,
  animatePlayerCharacter3D,
  createPedestrian3D,
  createPlayerCharacter3D,
  createVehicleMesh3D,
  updateVehicleMesh3D,
} from './models3d.js';
import { buildNsutCampusWorld } from './nsutCampusBuilder.js';

function makeRampTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#334155';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#facc15';
  for (let i = -128; i < 256; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 16, 0);
    g.lineTo(i + 48, 128);
    g.lineTo(i + 32, 128);
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class World3DEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.mapType = 's'; // 's' Satellite | 'y' Hybrid | 'm' Map
    this.showRoadGuides = false;
    this.showBuildings = true;
    this.sunDir = new THREE.Vector3(0.45, 0.72, 0.42).normalize();

    THREE.ColorManagement.enabled = true;

    const isMobile = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c9d6e0');
    this.scene.fog = new THREE.Fog('#c9d6e0', 65, 1750);

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.25, 3200);

    this.hemiLight = new THREE.HemisphereLight('#dbe8f5', '#998975', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff3dd', 1.65);
    this.sunLight.position.set(110, 155, 85);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 125;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0001;
    this.sunLight.shadow.normalBias = 0.044;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const tInit0 = performance.now();
    // Real Exact NSUT Campus 3D World (from amananand958123/nsut-campus-3d + Google Maps tiles)
    this.campusWorld = buildNsutCampusWorld({
      scene: this.scene,
      renderer: this.renderer,
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      campusOffsetX: CAMPUS_ORIGIN_METERS.x,
      campusOffsetZ: CAMPUS_ORIGIN_METERS.y,
      getCameraWorldPos: () => this.camera.position,
      isMobile,
    });
    const tCampusMs = Math.round(performance.now() - tInit0);

    registerCampusRuntime({
      obstaclesLocal: this.campusWorld.obstaclesLocal,
      getGroundHeightLocal: this.campusWorld.getGroundHeightLocal,
    });

    this.sunDir = this.campusWorld.setTimeOfDay('afternoon');
    this._baseShadowBias = this.sunLight.shadow.bias;
    this._qualityLevel = 2; // 0: low/fast (no live shadows, capped DPR), 1: balanced, 2: full shadows
    this._qFrames = 0;
    this._qElapsed = 0;
    this._qFast = 0;
    this._lastFrameMs = 0;

    // Game layers on top of the exact NSUT campus
    this.roadGuideGroup = new THREE.Group();
    this.roadGuideGroup.visible = false;
    this.stuntGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.markerGroup = new THREE.Group();
    this.skidGroup = new THREE.Group();

    this.scene.add(
      this.roadGuideGroup,
      this.stuntGroup,
      this.skidGroup,
      this.markerGroup,
      this.dynamicGroup
    );

    this._buildRoadGuides();
    this._buildStuntRamps();

    // Dynamic Actors & VFX
    this.playerMesh = createPlayerCharacter3D();
    this.scene.add(this.playerMesh);
    this.vehicleMeshes = new Map();
    this.pedMeshes = new Map();
    this.pickupMeshes = new Map();
    this.missionBeaconPool = [];
    this.particleMeshes = [];
    this.skidPool = [];
    this.gpsLine = null;
    this._initMs = { campusMs: tCampusMs, totalMs: Math.round(performance.now() - tInit0) };
    if (typeof window !== 'undefined') {
      window.__NSUT_DEBUG__ = {
        getStats: () => ({
          initMs: this._initMs,
          frameMs: Math.round(this._lastFrameMs * 10) / 10,
          qualityLevel: this._qualityLevel,
          shadowAuto: this.renderer.shadowMap.autoUpdate,
          calls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          geometries: this.renderer.info.memory.geometries,
          programs: this.renderer.info.programs?.length || 0,
          avatarReady: Boolean(this.playerMesh?.userData?.glbReady),
          avatarError: this.playerMesh?.userData?.glbError || null,
        }),
      };
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setMapType(type) {
    if (this.mapType === type) return;
    this.mapType = type;
    this.campusWorld.setMapType(type);
  }

  cycleMapType() {
    const order = ['s', 'y', 'm'];
    const next = order[(order.indexOf(this.mapType) + 1) % order.length];
    this.setMapType(next);
    return next;
  }

  getMapTypeLabel() {
    if (this.mapType === 'y') return 'GOOGLE HYBRID 3D';
    if (this.mapType === 's') return 'GOOGLE SATELLITE 3D';
    return 'GOOGLE STREET MAP 3D';
  }

  setRoadGuides(visible) {
    this.showRoadGuides = visible;
    this.roadGuideGroup.visible = visible;
  }

  setBuildingsVisible(visible) {
    this.showBuildings = visible;
    this.campusWorld.setBuildingsVisible(visible);
  }

  setTimeOfDay(tod) {
    this.sunDir = this.campusWorld.setTimeOfDay(tod);
  }

  getGroundHeight(wx, wy, currentFoot = 0) {
    return getCampusGroundHeight(wx, wy, currentFoot);
  }

  _buildRoadGuides() {
    for (const r of OSM_ROADS) {
      const pts = r.pts.map((p) => new THREE.Vector3(p.x, 0.14, p.y));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
      this.roadGuideGroup.add(new THREE.Line(geo, mat));
    }
    for (const r of ROADS) {
      const pts = r.pts.map((p) => new THREE.Vector3(p.x, 0.16, p.y));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: r.isCampus ? 0x22d3ee : 0xfacc15 });
      this.roadGuideGroup.add(new THREE.Line(geo, mat));
    }
  }

  _buildStuntRamps() {
    const rampTex = makeRampTexture();
    const mat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.65 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.4 });
    for (const r of STUNT_RAMPS) {
      const grp = new THREE.Group();
      grp.position.set(r.x, 0.08, r.y);
      grp.rotation.y = -r.angle;

      const geo = new THREE.BoxGeometry(r.w, 0.35, r.l);
      const deck = new THREE.Mesh(geo, mat);
      deck.position.set(0, 0.95, 0);
      deck.rotation.x = -0.14;
      deck.castShadow = deck.receiveShadow = true;

      const base = new THREE.Mesh(new THREE.BoxGeometry(r.w * 0.96, 1.5, 1.2), railMat);
      base.position.set(0, 0.75, -r.l * 0.42);
      base.castShadow = base.receiveShadow = true;

      grp.add(deck, base);
      this.stuntGroup.add(grp);
    }
  }

  syncAndRender({
    dt,
    nowMs,
    player,
    entities,
    missionManager,
    gpsTarget,
    cameraState,
    hidePlayerMesh = false,
  }) {
    this.sunLight.position.set(
      cameraState.focusX + this.sunDir.x * 165,
      Math.max(45, this.sunDir.y * 165),
      cameraState.focusZ + this.sunDir.z * 165
    );
    this.sunLight.target.position.set(cameraState.focusX, 0, cameraState.focusZ);
    this.sunLight.target.updateMatrixWorld();

    this.camera.position.set(cameraState.camX, cameraState.camY, cameraState.camZ);
    this.camera.lookAt(cameraState.lookX, cameraState.lookY, cameraState.lookZ);
    this.camera.updateMatrixWorld();

    this.campusWorld.update(this.camera, nowMs * 0.001);

    if (!player.vehicle && !hidePlayerMesh) {
      this.playerMesh.visible = true;
      animatePlayerCharacter3D(this.playerMesh, player, dt);
    } else {
      this.playerMesh.visible = false;
    }

    const activeVehIds = new Set();
    for (const v of entities.vehicles) {
      activeVehIds.add(v.id);
      let mesh = this.vehicleMeshes.get(v.id);
      if (!mesh) {
        mesh = createVehicleMesh3D(v);
        this.vehicleMeshes.set(v.id, mesh);
        this.dynamicGroup.add(mesh);
      }
      if (v.groundY === undefined) v.groundY = 0.06;
      const gY = this.getGroundHeight(v.x, v.y, 0);
      v.groundY = gY;
      updateVehicleMesh3D(mesh, v, dt, nowMs);
      mesh.position.y = Math.max(gY, 0.05) + (v.z || 0);
    }
    for (const [id, mesh] of this.vehicleMeshes.entries()) {
      if (!activeVehIds.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.vehicleMeshes.delete(id);
      }
    }

    for (let i = 0; i < entities.peds.length; i++) {
      const p = entities.peds[i];
      let mesh = this.pedMeshes.get(i);
      if (!mesh) {
        mesh = createPedestrian3D(p.color);
        this.pedMeshes.set(i, mesh);
        this.dynamicGroup.add(mesh);
      }
      p.groundY = this.getGroundHeight(p.x, p.y, 0);
      animatePedestrian3D(mesh, p, dt);
    }

    for (const pk of entities.pickups) {
      let mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) {
        const g = new THREE.Group();
        const color = pk.type === 'health' ? 0x22c55e : pk.type === 'nitro' ? 0x22d3ee : 0xfacc15;
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.65, 0),
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.55,
            roughness: 0.2,
          })
        );
        core.position.y = 1.4;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.1, 1.45, 20),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.09;
        g.add(core, ring);
        g.userData = { core };
        this.pickupMeshes.set(pk.id, g);
        this.markerGroup.add(g);
        mesh = g;
      }
      mesh.visible = pk.cooldown <= 0;
      if (mesh.visible) {
        const gy = this.getGroundHeight(pk.x, pk.y, 0);
        mesh.position.set(pk.x, gy, pk.y);
        mesh.userData.core.rotation.y = nowMs * 0.0025;
        mesh.userData.core.position.y = 1.3 + Math.sin(nowMs * 0.004) * 0.28;
      }
    }

    this._syncMissionBeacons(missionManager, nowMs);

    const navTarget = missionManager.getActiveTarget() || gpsTarget;
    if (navTarget) {
      if (!this.gpsLine) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
        const mat = new THREE.LineBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.75,
        });
        this.gpsLine = new THREE.Line(geo, mat);
        this.markerGroup.add(this.gpsLine);
      }
      this.gpsLine.visible = true;
      const posAttr = this.gpsLine.geometry.attributes.position;
      posAttr.setXYZ(0, player.x, (player.groundY || 0) + 0.35, player.y);
      posAttr.setXYZ(1, navTarget.x, 0.35, navTarget.y);
      posAttr.needsUpdate = true;
      this.gpsLine.geometry.computeBoundingSphere();
      this.gpsLine.material.color.setHex(missionManager.active ? 0xfacc15 : 0x22d3ee);
    } else if (this.gpsLine) {
      this.gpsLine.visible = false;
    }

    this._syncSkidsAndParticles(entities);

    const t0 = performance.now();
    this.renderer.render(this.scene, this.camera);
    const frameMs = performance.now() - t0;
    this._lastFrameMs = frameMs;
    this._updateAdaptiveQuality(frameMs);
  }

  _updateAdaptiveQuality(frameMs) {
    const frameIdx = this.renderer.info.render.frame;
    if (frameIdx <= 2) return;
    if (frameMs > 120 && this._qualityLevel > 0) {
      this._lockFastMode = true;
      this._setQualityLevel(0);
      this._qFrames = 0;
      this._qElapsed = 0;
      this._qFast = 0;
      return;
    }
    this._qFrames++;
    this._qElapsed += frameMs;
    if (this._qElapsed < 800) return;
    const mean = this._qElapsed / this._qFrames;
    this._qFast = !this._lockFastMode && mean < 19 ? this._qFast + this._qElapsed : 0;
    let next = this._qualityLevel;
    if (mean > 32) next = Math.max(0, next - 1);
    else if (!this._lockFastMode && this._qFast >= 3000) next = Math.min(2, next + 1);
    this._qFrames = 0;
    this._qElapsed = 0;
    if (next !== this._qualityLevel) {
      this._qFast = 0;
      this._setQualityLevel(next);
    }
  }

  _setQualityLevel(level) {
    this._qualityLevel = level;
    const dpr = window.devicePixelRatio || 1;
    const caps = [0.85, 1.25, 1.75];
    const targetRatio = Math.min(dpr, caps[level] ?? 1.25);
    if (Math.abs(this.renderer.getPixelRatio() - targetRatio) > 0.05) {
      this.renderer.setPixelRatio(targetRatio);
    }
    const shadows = level >= 1;
    this.renderer.shadowMap.autoUpdate = shadows;
    this.sunLight.shadow.bias = shadows ? this._baseShadowBias : 2;
  }

  _syncMissionBeacons(missionManager, nowMs) {
    const targets = [];
    if (missionManager.active) {
      const cp = missionManager.getActiveTarget();
      if (cp) targets.push({ x: cp.x, y: cp.y, color: 0xfacc15, radius: 5.5 });
    } else {
      for (const mk of missionManager.getMarkers()) {
        targets.push({ x: mk.x, y: mk.y, color: mk.completed ? 0x4ade80 : 0xfacc15, radius: 3.6 });
      }
    }

    while (this.missionBeaconPool.length < targets.length) {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 2.2, 26, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 13;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.6, 3.4, 28),
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;
      g.add(beam, ring);
      g.userData = { beam, ring };
      this.markerGroup.add(g);
      this.missionBeaconPool.push(g);
    }

    for (let i = 0; i < this.missionBeaconPool.length; i++) {
      const b = this.missionBeaconPool[i];
      if (i >= targets.length) {
        b.visible = false;
        continue;
      }
      const t = targets[i];
      b.visible = true;
      b.position.set(t.x, this.getGroundHeight(t.x, t.y, 0), t.y);
      b.userData.beam.material.color.setHex(t.color);
      b.userData.ring.material.color.setHex(t.color);
      const pulse = 1 + Math.sin(nowMs * 0.005 + i) * 0.12;
      b.userData.ring.scale.setScalar((t.radius / 3.4) * pulse);
    }
  }

  _syncSkidsAndParticles(entities) {
    const pCount = Math.min(entities.particles.length, 90);
    while (this.particleMeshes.length < pCount) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.6 })
      );
      this.dynamicGroup.add(m);
      this.particleMeshes.push(m);
    }
    for (let i = 0; i < this.particleMeshes.length; i++) {
      const m = this.particleMeshes[i];
      if (i >= pCount) {
        m.visible = false;
        continue;
      }
      const p = entities.particles[i];
      m.visible = true;
      m.position.set(p.x, 0.35 + (p.maxLife - p.life) * 2.5, p.y);
      m.scale.setScalar(Math.max(0.4, p.radius));
      m.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.6);
      if (p.color.includes('56, 189')) m.material.color.setHex(0x38bdf8);
      else if (p.color.includes('fde047')) m.material.color.setHex(0xfde047);
      else if (p.color.includes('217, 178')) m.material.color.setHex(0xd9b278);
      else m.material.color.setHex(0xe2e8f0);
    }

    const sCount = Math.min(entities.skids.length, 220);
    const startIdx = Math.max(0, entities.skids.length - sCount);
    while (this.skidPool.length < sCount) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.48, 0.48),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.45, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.095;
      this.skidGroup.add(m);
      this.skidPool.push(m);
    }
    for (let i = 0; i < this.skidPool.length; i++) {
      const m = this.skidPool[i];
      if (i >= sCount) {
        m.visible = false;
        continue;
      }
      const s = entities.skids[startIdx + i];
      m.visible = true;
      m.position.set(s.x, 0.095, s.y);
      m.material.opacity = Math.max(0, s.life * 0.42);
    }
  }
}
