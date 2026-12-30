import * as THREE from 'three';
import {
  ORIGIN_LAT,
  ORIGIN_LNG,
  latLngToMeters,
  latLngToWorldPx,
  metersPerTilePixel,
  metersToLatLng,
} from '../map/geoMath.js';
import {
  BUILDINGS,
  ROADS,
  STUNT_RAMPS,
  ZONES,
  getNearestRoadInfo,
} from '../map/nsutWorld.js';
import {
  animatePedestrian3D,
  animatePlayerCharacter3D,
  createPedestrian3D,
  createPlayerCharacter3D,
  createVehicleMesh3D,
  updateVehicleMesh3D,
} from './models3d.js';

function makeBrickTexture(baseHex, trimHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);

  // Authentic red-brick masonry variation
  for (let y = 0; y < 256; y += 8) {
    g.fillStyle = y % 16 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,220,190,0.06)';
    g.fillRect(0, y, 256, 1.5);
    const offset = (y / 8) % 2 === 0 ? 0 : 12;
    for (let x = offset; x < 256; x += 24) {
      g.fillStyle = 'rgba(0,0,0,0.1)';
      g.fillRect(x, y, 1.5, 8);
    }
  }

  // Concrete horizontal floor bands + recessed window bays
  for (let row = 0; row < 4; row++) {
    const ry = row * 64;
    g.fillStyle = trimHex;
    g.fillRect(0, ry + 52, 256, 11);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, ry + 50, 256, 2);

    for (let col = 0; col < 4; col++) {
      const rx = col * 64 + 10;
      g.fillStyle = '#0f172a';
      g.fillRect(rx, ry + 11, 44, 34);
      g.fillStyle = '#1e3a5f';
      g.fillRect(rx + 3, ry + 14, 18, 28);
      g.fillStyle = 'rgba(147, 197, 253, 0.34)';
      g.fillRect(rx + 23, ry + 14, 18, 28);
      // Window sill
      g.fillStyle = trimHex;
      g.fillRect(rx - 2, ry + 45, 48, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#334155';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    g.fillStyle = '#94a3b8';
    g.fillRect(0, y + 26, 256, 6);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = '#0c233b';
      g.fillRect(x + 3, y + 3, 26, 21);
      g.fillStyle = 'rgba(56, 189, 248, 0.32)';
      g.fillRect(x + 5, y + 5, 11, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2d323b';
  g.fillRect(0, 0, 256, 256);
  // Subtle natural aggregate grain (32-bit PRNG to avoid mod-256 lattice)
  let s = 1337;
  for (let i = 0; i < 1800; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = (s >>> 16) % 256;
    s = (s * 1664525 + 1013904223) >>> 0;
    const y = (s >>> 16) % 256;
    g.fillStyle = (i & 1) === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.07)';
    g.fillRect(x, y, 2, 2);
  }
  // Road shoulder lines + dashed centerline
  g.fillStyle = 'rgba(241, 245, 249, 0.45)';
  g.fillRect(10, 0, 5, 256);
  g.fillRect(241, 0, 5, 256);
  g.fillStyle = 'rgba(250, 204, 21, 0.65)';
  for (let y = 12; y < 256; y += 64) {
    g.fillRect(125, y, 6, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeStonePlazaTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#b49276';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = ((x + y) / 32) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      g.fillStyle = shade;
      g.fillRect(x, y, 32, 32);
      g.strokeStyle = 'rgba(60, 40, 28, 0.25)';
      g.strokeRect(x, y, 32, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignSprite(text, bg = 'rgba(10, 14, 20, 0.85)', fg = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(8, 12, 496, 72);
  g.strokeStyle = '#facc15';
  g.lineWidth = 4;
  g.strokeRect(8, 12, 496, 72);
  g.font = '700 38px "Rajdhani", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fg;
  g.fillText(text, 256, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(18, 3.4, 1);
  return sprite;
}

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

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88ccf1);
    this.scene.fog = new THREE.FogExp2(0x9ad4f2, 0.0012);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.25, 980);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x4b5e46, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    this.sunLight.position.set(110, 160, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0012;
    this.sunLight.shadow.normalBias = 0.05;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Base ground fill under tiles
    const baseFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400),
      new THREE.MeshLambertMaterial({ color: 0x1e2c22 })
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.y = -0.08;
    baseFloor.receiveShadow = true;
    this.scene.add(baseFloor);

    // Groups
    this.tileGroup18 = new THREE.Group();
    this.tileGroup19 = new THREE.Group();
    this.groundSurfaceGroup = new THREE.Group();
    this.buildingGroup = new THREE.Group();
    this.propGroup = new THREE.Group();
    this.roadGuideGroup = new THREE.Group();
    this.roadGuideGroup.visible = false;
    this.dynamicGroup = new THREE.Group();
    this.markerGroup = new THREE.Group();
    this.skidGroup = new THREE.Group();

    this.scene.add(
      this.tileGroup18,
      this.tileGroup19,
      this.groundSurfaceGroup,
      this.roadGuideGroup,
      this.buildingGroup,
      this.propGroup,
      this.skidGroup,
      this.markerGroup,
      this.dynamicGroup
    );

    // Tile Management (z=18 campus carpet + z=20 ultra-sharp ground around player)
    this.tileLoader = new THREE.TextureLoader();
    this.tileLoader.setCrossOrigin('anonymous');
    this.tileTextures = new Map();
    this.tileMeshes18 = new Map();
    this.tileMeshes19 = new Map();
    this._lastTileCenterKey = '';
    this.originPx18 = latLngToWorldPx(ORIGIN_LAT, ORIGIN_LNG, 18);
    this.originPx19 = latLngToWorldPx(ORIGIN_LAT, ORIGIN_LNG, 20);
    this.mpp18 = metersPerTilePixel(18);
    this.mpp19 = metersPerTilePixel(20);

    // Dynamic entity mesh maps
    this.playerMesh = createPlayerCharacter3D();
    this.scene.add(this.playerMesh);
    this.vehicleMeshes = new Map();
    this.pedMeshes = new Map();
    this.pickupMeshes = new Map();
    this.missionBeaconPool = [];
    this.particleMeshes = [];
    this.skidPool = [];
    this.gpsLine = null;

    this.fountainRing = null;
    this.flagCloth = null;
    this.lampHalos = [];

    this._buildCampusGroundFeatures();
    this._buildBuildings();
    this._buildCampusProps();
    this._buildRoadGuides();
    this._initBaseCampusTiles();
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
    this._clearTileMeshes();
    this._initBaseCampusTiles();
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
    this.buildingGroup.visible = visible;
  }

  setTimeOfDay(tod) {
    if (tod === 'night') {
      this.scene.background.setHex(0x090f22);
      this.scene.fog.color.setHex(0x090f22);
      this.scene.fog.density = 0.0026;
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.45;
      this.hemiLight.intensity = 0.42;
      this.renderer.toneMappingExposure = 0.94;
      this.lampHalos.forEach((h) => {
        h.visible = true;
        h.material.opacity = 0.32;
      });
    } else if (tod === 'sunset') {
      this.scene.background.setHex(0xd97745);
      this.scene.fog.color.setHex(0xc96b45);
      this.scene.fog.density = 0.0018;
      this.sunLight.color.setHex(0xfdba74);
      this.sunLight.intensity = 1.35;
      this.hemiLight.intensity = 0.7;
      this.renderer.toneMappingExposure = 1.02;
      this.lampHalos.forEach((h) => {
        h.visible = true;
        h.material.opacity = 0.16;
      });
    } else {
      this.scene.background.setHex(0x88ccf1);
      this.scene.fog.color.setHex(0x9ad4f2);
      this.scene.fog.density = 0.0012;
      this.sunLight.color.setHex(0xfff7ed);
      this.sunLight.intensity = 1.55;
      this.hemiLight.intensity = 0.92;
      this.renderer.toneMappingExposure = 1.06;
      this.lampHalos.forEach((h) => {
        h.visible = false;
      });
    }
  }

  _clearTileMeshes() {
    for (const m of this.tileMeshes18.values()) this.tileGroup18.remove(m);
    for (const m of this.tileMeshes19.values()) this.tileGroup19.remove(m);
    this.tileMeshes18.clear();
    this.tileMeshes19.clear();
    this._lastTileCenterKey = '';
  }

  _getTileTexture(tx, ty, z) {
    const key = `${this.mapType}/${z}/${tx}/${ty}`;
    if (this.tileTextures.has(key)) return this.tileTextures.get(key);

    const shard = ((tx + ty) & 3 + 4) & 3;
    const url = `https://mt${shard}.google.com/vt/lyrs=${this.mapType}&x=${tx}&y=${ty}&z=${z}`;
    const tex = this.tileLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.tileTextures.set(key, tex);
    return tex;
  }

  _spawnTileMesh(tx, ty, z) {
    const isHiRes = z === 20;
    const originPx = isHiRes ? this.originPx19 : this.originPx18;
    const mpp = isHiRes ? this.mpp19 : this.mpp18;
    const size = 256 * mpp;

    const worldLeft = (tx * 256 - originPx.x) * mpp;
    const worldTop = (ty * 256 - originPx.y) * mpp;

    const tex = this._getTileTexture(tx, ty, z);
    const geom = new THREE.PlaneGeometry(size + 0.12, size + 0.12);
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(worldLeft + size / 2, isHiRes ? 0.018 : 0, worldTop + size / 2);
    mesh.receiveShadow = true;

    if (isHiRes) {
      this.tileGroup19.add(mesh);
      this.tileMeshes19.set(`${tx}/${ty}`, mesh);
    } else {
      this.tileGroup18.add(mesh);
      this.tileMeshes18.set(`${tx}/${ty}`, mesh);
    }
  }

  _initBaseCampusTiles() {
    const center = this.originPx18;
    const cx = Math.floor(center.x / 256);
    const cy = Math.floor(center.y / 256);
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = -3; dy <= 3; dy++) {
        this._spawnTileMesh(cx + dx, cy + dy, 18);
      }
    }
  }

  updateStreamingTiles(focusX, focusZ) {
    const ll = metersToLatLng(focusX, focusZ);
    const px = latLngToWorldPx(ll.lat, ll.lng, 20);
    const cx = Math.floor(px.x / 256);
    const cy = Math.floor(px.y / 256);
    const centerKey = `${cx}/${cy}`;
    if (this._lastTileCenterKey === centerKey) return;
    this._lastTileCenterKey = centerKey;

    const activeKeys = new Set();
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const key = `${tx}/${ty}`;
        activeKeys.add(key);
        if (!this.tileMeshes19.has(key)) {
          this._spawnTileMesh(tx, ty, 20);
        }
      }
    }

    if (this.tileMeshes19.size > 40) {
      for (const [key, mesh] of this.tileMeshes19.entries()) {
        if (!activeKeys.has(key)) {
          this.tileGroup19.remove(mesh);
          mesh.geometry.dispose();
          mesh.material.dispose();
          this.tileMeshes19.delete(key);
        }
      }
    }
  }

  // Real 3D Asphalt Roads, Raised Stone Curbs, Plazas, Courts, and 400m Running Track over Google Satellite
  _buildCampusGroundFeatures() {
    const roadTex = makeAsphaltTexture();
    const roadMat = new THREE.MeshLambertMaterial({
      map: roadTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const capMat = new THREE.MeshLambertMaterial({ color: 0x2d323b });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const plazaTex = makeStonePlazaTexture();
    plazaTex.repeat.set(6, 6);
    const plazaMat = new THREE.MeshLambertMaterial({ map: plazaTex });

    // 1. Crisp 3D Road Ribbons & Curbs along real NSUT road graph
    ROADS.forEach((road, roadIdx) => {
      const layerY = 0.068 + roadIdx * 0.015;
      const curbY = 0.025 + roadIdx * 0.002;

      for (let i = 0; i < road.pts.length - 1; i++) {
        const a = road.pts[i];
        const b = road.pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.5) continue;
        const ang = Math.atan2(dy, dx);
        const mx = (a.x + b.x) / 2;
        const mz = (a.y + b.y) / 2;

        // Concrete curb base
        const curbMesh = new THREE.Mesh(
          new THREE.BoxGeometry(len + road.width * 0.4, 0.04, road.width + 1.6),
          curbMat
        );
        curbMesh.position.set(mx, curbY, mz);
        curbMesh.rotation.y = -ang;
        curbMesh.receiveShadow = true;
        this.groundSurfaceGroup.add(curbMesh);

        // Asphalt surface with UV-scaled lane markings (single shared material)
        const roadGeom = new THREE.PlaneGeometry(road.width, len + 0.6);
        const uv = roadGeom.attributes.uv;
        const vRep = Math.max(1, len / 14);
        for (let k = 0; k < uv.count; k++) {
          uv.setY(k, uv.getY(k) * vRep);
        }
        const roadMesh = new THREE.Mesh(roadGeom, roadMat);
        roadMesh.rotation.x = -Math.PI / 2;
        roadMesh.rotation.z = -ang + Math.PI / 2;
        roadMesh.position.set(mx, layerY, mz);
        roadMesh.receiveShadow = true;
        this.groundSurfaceGroup.add(roadMesh);
      }

      // Smooth circular junction caps right under asphalt plane
      const capGeo = new THREE.CylinderGeometry(road.width / 2, road.width / 2, 0.032, 14);
      for (const p of road.pts) {
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(p.x, layerY - 0.018, p.y);
        cap.receiveShadow = true;
        this.groundSurfaceGroup.add(cap);
      }
    });

    // 2. Sandstone Academic Promenade & Central Fountain Plaza
    const plazaSpots = [
      { lat: 28.61013, lng: 77.03784, r: 22 }, // Central Fountain Plaza
      { lat: 28.60985, lng: 77.03655, r: 16 }, // Admin / Flag Forecourt
      { lat: 28.61172, lng: 77.03695, r: 18 }, // APJ / Student Centre Plaza
    ];
    for (const pl of plazaSpots) {
      const m = latLngToMeters(pl.lat, pl.lng);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(pl.r, pl.r + 0.4, 0.08, 28), plazaMat);
      disc.position.set(m.x, 0.035, m.y);
      disc.receiveShadow = true;
      this.groundSurfaceGroup.add(disc);
    }

    // 3. 400m Synthetic Running Track & Football Pitch
    const trackCenter = latLngToMeters(28.60872, 77.04115);
    const trackGrp = new THREE.Group();
    trackGrp.position.set(trackCenter.x, 0.04, trackCenter.y);
    trackGrp.rotation.y = 0.08;

    const trackOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.05, 36),
      new THREE.MeshLambertMaterial({ color: 0xb94a3e })
    );
    trackOuter.scale.set(40, 1, 66);
    trackOuter.receiveShadow = true;
    trackGrp.add(trackOuter);

    const trackField = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.06, 36),
      new THREE.MeshLambertMaterial({ color: 0x2c6e3b })
    );
    trackField.scale.set(30, 1, 56);
    trackField.position.y = 0.01;
    trackField.receiveShadow = true;
    trackGrp.add(trackField);

    // Track bleachers on west edge
    const bleacherMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    for (let step = 0; step < 3; step++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8 + step * 0.7, 52), bleacherMat);
      tier.position.set(-43 - step * 2.2, 0.4 + step * 0.35, 0);
      tier.castShadow = true;
      tier.receiveShadow = true;
      trackGrp.add(tier);
    }
    this.groundSurfaceGroup.add(trackGrp);

    // 4. NSUT Cricket Field Pitch & Outfield
    const cricketPos = latLngToMeters(28.61035, 77.04105);
    const outfield = new THREE.Mesh(
      new THREE.CylinderGeometry(52, 52, 0.04, 36),
      new THREE.MeshLambertMaterial({ color: 0x2c6d39 })
    );
    outfield.position.set(cricketPos.x, 0.02, cricketPos.y);
    outfield.receiveShadow = true;
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.06, 20),
      new THREE.MeshLambertMaterial({ color: 0xc2a679 })
    );
    pitch.position.set(cricketPos.x, 0.035, cricketPos.y);
    pitch.receiveShadow = true;
    this.groundSurfaceGroup.add(outfield, pitch);

    // 5. Basketball Courts & Lawn Tennis Courts
    const bballPos = latLngToMeters(28.61015, 77.04025);
    const bballCourt = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.08, 16),
      new THREE.MeshLambertMaterial({ color: 0x1d4ed8 })
    );
    bballCourt.position.set(bballPos.x, 0.04, bballPos.y);
    bballCourt.receiveShadow = true;
    this.groundSurfaceGroup.add(bballCourt);

    const tennisPos = latLngToMeters(28.60945, 77.04055);
    const tennisCourt = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.08, 16),
      new THREE.MeshLambertMaterial({ color: 0x15803d })
    );
    tennisCourt.position.set(tennisPos.x, 0.04, tennisPos.y);
    tennisCourt.receiveShadow = true;
    this.groundSurfaceGroup.add(tennisCourt);
  }

  _buildBuildings() {
    const brickTex = makeBrickTexture('#8b3a2b', '#e2e8f0');
    const hostelTex = makeBrickTexture('#94573e', '#f1f5f9');
    const glassTex = makeGlassTexture();

    const trimMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const plinthMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const friezeMat = new THREE.MeshLambertMaterial({ color: 0x9b3f2f });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.55 });
    const wallMatCache = new Map();
    const roofMatCache = new Map();

    for (const b of BUILDINGS) {
      const grp = new THREE.Group();
      grp.position.set(b.x, 0, b.y);
      grp.rotation.y = -b.angle;

      const isGlass = b.style === 'modern_glass';
      const isHostel = b.style === 'hostel';
      const isCurved = b.style === 'modern_curved';

      const rx = Math.max(1, Math.round(b.w / 14));
      const ry = Math.max(1, Math.round(b.height / 10));
      const wallKey = `${b.style}:${rx}:${ry}`;
      let wallMat = wallMatCache.get(wallKey);
      if (!wallMat) {
        const baseTex = isGlass ? glassTex : isHostel ? hostelTex : brickTex;
        const wallTex = baseTex.clone();
        wallTex.needsUpdate = true;
        wallTex.repeat.set(rx, ry);
        wallMat = isGlass
          ? new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.25, metalness: 0.55 })
          : new THREE.MeshLambertMaterial({ map: wallTex });
        wallMatCache.set(wallKey, wallMat);
      }

      let roofMat = roofMatCache.get(b.roofColor);
      if (!roofMat) {
        roofMat = new THREE.MeshLambertMaterial({ color: b.roofColor });
        roofMatCache.set(b.roofColor, roofMat);
      }

      // Raised concrete plinth base under building
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.8, 0.55, b.h + 1.8), plinthMat);
      plinth.position.y = 0.275;
      plinth.receiveShadow = true;
      grp.add(plinth);

      if (isCurved) {
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.44, b.w * 0.46, b.height, 24),
          wallMat
        );
        drum.position.y = b.height / 2 + 0.5;
        drum.castShadow = true;
        drum.receiveShadow = true;
        grp.add(drum);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.48, b.w * 0.48, 1.1, 24),
          trimMat
        );
        cap.position.y = b.height + 1.0;
        cap.castShadow = true;
        grp.add(cap);

        const dome = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.24, b.w * 0.34, 2.2, 20),
          domeMat
        );
        dome.position.y = b.height + 2.4;
        grp.add(dome);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.height, b.h), wallMat);
        body.position.y = b.height / 2 + 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        grp.add(body);

        // Parapet / roof cornice
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.9, 0.95, b.h + 0.9), trimMat);
        parapet.position.y = b.height + 0.95;
        grp.add(parapet);

        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.6, 0.5, b.h - 0.6), roofMat);
        roofSlab.position.y = b.height + 1.25;
        roofSlab.receiveShadow = true;
        grp.add(roofSlab);

        const mech = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(10, b.w * 0.28), 2.2, Math.min(8, b.h * 0.28)),
          trimMat
        );
        mech.position.set(b.w * 0.18, b.height + 2.3, -b.h * 0.12);
        grp.add(mech);
      }

      // Admin Block grand 4-column portico, pediment & front steps
      if (b.style === 'brick_portico') {
        const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(15, 1.3, 6.5), trimMat);
        porticoRoof.position.set(0, 7.2, -b.h / 2 - 2.8);
        porticoRoof.castShadow = true;
        grp.add(porticoRoof);

        const archFrieze = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.1, 6.8), friezeMat);
        archFrieze.position.set(0, 8.3, -b.h / 2 - 2.8);
        grp.add(archFrieze);

        for (const cx of [-5.4, -1.8, 1.8, 5.4]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 6.8, 10), trimMat);
          col.position.set(cx, 3.6, -b.h / 2 - 5.2);
          col.castShadow = true;
          grp.add(col);
        }

        // Front entrance steps
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 1.1), plinthMat);
          step.position.set(0, 0.12 + s * 0.22, -b.h / 2 - 6.6 + s * 0.85);
          step.receiveShadow = true;
          grp.add(step);
        }
      }

      // Crisp 3D Building Label above roof
      const sign = makeSignSprite(b.label);
      sign.position.set(0, b.height + 5.4, 0);
      grp.add(sign);

      this.buildingGroup.add(grp);
    }
  }

  _buildCampusProps() {
    // 1. Central Fountain (tiered stone basin + glowing cyan water)
    const fPos = latLngToMeters(28.61013, 77.03784);
    const fountain = new THREE.Group();
    fountain.position.set(fPos.x, 0, fPos.y);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.75 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.5,
      roughness: 0.12,
      metalness: 0.3,
    });

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.55, 12, 36), stoneMat);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.55;
    outerRim.castShadow = true;
    fountain.add(outerRim);

    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.55, 32), waterMat);
    basinWater.position.y = 0.35;
    fountain.add(basinWater);

    const tierCol = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.15, 2.9, 14), stoneMat);
    tierCol.position.y = 1.45;
    tierCol.castShadow = true;
    fountain.add(tierCol);

    const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 0.9, 0.55, 24), stoneMat);
    topBowl.position.y = 2.75;
    topBowl.castShadow = true;
    fountain.add(topBowl);

    this.fountainRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.18, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.78 })
    );
    this.fountainRing.rotation.x = Math.PI / 2;
    this.fountainRing.position.y = 3.2;
    fountain.add(this.fountainRing);
    this.propGroup.add(fountain);

    // 2. NSUT Main Gate Archway + Curved Name Wall + Security Booth
    const gatePos = latLngToMeters(28.6092, 77.0349);
    const gate = new THREE.Group();
    gate.position.set(gatePos.x, 0, gatePos.y);
    gate.rotation.y = 0.25;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x9b3f2f, roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });

    const pL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 7.2, 2.0), pillarMat);
    pL.position.set(0, 3.6, -6.8);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.z = 6.8;

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.7, 15.8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 })
    );
    lintel.position.set(0, 7.5, 0);
    lintel.castShadow = true;

    // Curved entry wall beside Main Gate
    const nameWall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 14), pillarMat);
    nameWall.position.set(-2.5, 1.2, -15);
    nameWall.rotation.y = -0.25;
    nameWall.castShadow = true;
    const wallCap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 14.3), trimMat);
    wallCap.position.set(-2.5, 2.5, -15);
    wallCap.rotation.y = -0.25;

    // Security Guard Cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 2.6), trimMat);
    cabin.position.set(1.5, 1.4, -4.4);
    cabin.castShadow = true;

    const gateSign = makeSignSprite('NETAJI SUBHAS UNIVERSITY OF TECHNOLOGY');
    gateSign.scale.set(24, 3.6, 1);
    gateSign.position.set(0, 10.3, 0);
    gate.add(pL, pR, lintel, nameWall, wallCap, cabin, gateSign);
    this.propGroup.add(gate);

    // 3. NSUT Flagpole
    const flagPos = latLngToMeters(28.60964, 77.03628);
    const flagBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 0.9, 16), stoneMat);
    flagBase.position.set(flagPos.x, 0.45, flagPos.y);
    flagBase.castShadow = true;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 16, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
    );
    pole.position.set(flagPos.x, 8.2, flagPos.y);
    pole.castShadow = true;
    this.propGroup.add(flagBase, pole);

    const flagCanvas = document.createElement('canvas');
    flagCanvas.width = 128;
    flagCanvas.height = 84;
    const fg = flagCanvas.getContext('2d');
    fg.fillStyle = '#ff9933';
    fg.fillRect(0, 0, 128, 28);
    fg.fillStyle = '#ffffff';
    fg.fillRect(0, 28, 128, 28);
    fg.fillStyle = '#138808';
    fg.fillRect(0, 56, 128, 28);
    fg.strokeStyle = '#000080';
    fg.lineWidth = 3;
    fg.beginPath();
    fg.arc(64, 42, 10, 0, Math.PI * 2);
    fg.stroke();
    const flagTex = new THREE.CanvasTexture(flagCanvas);
    flagTex.colorSpace = THREE.SRGBColorSpace;
    this.flagCloth = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 2.8, 6, 2),
      new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 })
    );
    this.flagCloth.position.set(flagPos.x + 2.2, 14.5, flagPos.y);
    this.propGroup.add(this.flagCloth);

    // 4. 3D Stunt Ramps
    const rampTex = makeRampTexture();
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.5 });
    for (const r of STUNT_RAMPS) {
      const rampGeo = new THREE.BufferGeometry();
      const hl = r.l / 2;
      const hw = r.w / 2;
      const rh = 2.6;
      const verts = new Float32Array([
        -hl, 0, -hw,  hl, 0, -hw,  hl, rh, -hw,
        -hl, 0,  hw,  hl, rh,  hw,  hl, 0,  hw,
        -hl, 0, -hw,  hl, rh, -hw,  hl, rh,  hw,
        -hl, 0, -hw,  hl, rh,  hw, -hl, 0,  hw,
        hl, 0, -hw,   hl, 0, hw,   hl, rh, hw,
        hl, 0, -hw,   hl, rh, hw,  hl, rh, -hw,
      ]);
      rampGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      rampGeo.computeVertexNormals();
      const uv = new Float32Array(18 * 2);
      for (let i = 0; i < 18; i++) {
        uv[i * 2] = (i % 3) * 0.5;
        uv[i * 2 + 1] = i % 2;
      }
      rampGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

      const rampMesh = new THREE.Mesh(rampGeo, rampMat);
      rampMesh.position.set(r.x, 0.05, r.y);
      rampMesh.rotation.y = -r.angle;
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      this.propGroup.add(rampMesh);
    }

    // 5. Lush Multi-Canopy 3D Campus Trees rendered via 2 GPU InstancedMeshes (2 draw calls total!)
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.4, 3.4, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b3621 });
    const leafGeo = new THREE.DodecahedronGeometry(1, 0);
    const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const leafPalette = [
      new THREE.Color(0x166534),
      new THREE.Color(0x15803d),
      new THREE.Color(0x1e6b3a),
    ];

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const treeSpecs = [];
    for (let attempt = 0; attempt < 540 && treeSpecs.length < 155; attempt++) {
      const tx = -420 + rand() * 860;
      const ty = -420 + rand() * 840;
      const roadInfo = getNearestRoadInfo(tx, ty);
      if (roadInfo.distance < roadInfo.road.width * 0.72 + 3.4) continue;

      let insideBldg = false;
      for (const b of BUILDINGS) {
        if (Math.hypot(tx - b.x, ty - b.y) < Math.max(b.w, b.h) * 0.72 + 4.5) {
          insideBldg = true;
          break;
        }
      }
      if (insideBldg) continue;

      let onField = false;
      for (const z of ZONES) {
        if (z.id === 'cricket_field' || z.id === 'running_track' || z.id === 'moksha_ground') {
          const nx = (tx - z.x) / (z.rx + 5);
          const ny = (ty - z.y) / (z.ry + 5);
          if (nx * nx + ny * ny < 1) {
            onField = true;
            break;
          }
        }
      }
      if (onField) continue;

      treeSpecs.push({
        tx,
        ty,
        s: 0.85 + rand() * 0.65,
        rotY: rand() * Math.PI * 2,
      });
    }

    if (treeSpecs.length > 0) {
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpecs.length);
      trunkInst.castShadow = true;
      const crownInst = new THREE.InstancedMesh(leafGeo, leafMat, treeSpecs.length * 3);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const subOffsets = [
        { ox: 0, oy: 4.8, oz: 0, sx: 2.64, sy: 2.04, sz: 2.64 },
        { ox: 1.1, oy: 4.2, oz: 0.7, sx: 1.75, sy: 1.75, sz: 1.75 },
        { ox: -1.0, oy: 4.3, oz: -0.6, sx: 1.75, sy: 1.75, sz: 1.75 },
      ];

      treeSpecs.forEach((sp, i) => {
        const cos = Math.cos(sp.rotY);
        const sin = Math.sin(sp.rotY);

        dummy.position.set(sp.tx, 1.7 * sp.s, sp.ty);
        dummy.rotation.set(0, sp.rotY, 0);
        dummy.scale.setScalar(sp.s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        const col = leafPalette[i % leafPalette.length];
        subOffsets.forEach((c, j) => {
          const rx = (c.ox * cos - c.oz * sin) * sp.s;
          const rz = (c.ox * sin + c.oz * cos) * sp.s;
          dummy.position.set(sp.tx + rx, c.oy * sp.s, sp.ty + rz);
          dummy.rotation.set(0, sp.rotY + j * 0.7, 0);
          dummy.scale.set(c.sx * sp.s, c.sy * sp.s, c.sz * sp.s);
          dummy.updateMatrix();
          const idx = i * 3 + j;
          crownInst.setMatrixAt(idx, dummy.matrix);
          crownInst.setColorAt(idx, col);
        });
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      this.propGroup.add(trunkInst, crownInst);
    }

    // 6. Campus Benches & Streetlamps along Academic Avenue & Azad Hind Fauj Marg
    const benchWood = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const benchSpots = [
      [28.60985, 77.03615, 0.2],
      [28.61015, 77.03725, 0.0],
      [28.61025, 77.03825, 1.5],
      [28.61155, 77.03685, 0.0],
    ];
    for (const [la, lo, ang] of benchSpots) {
      const m = latLngToMeters(la, lo);
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.55), benchWood);
      seat.position.y = 0.48;
      seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 0.1), benchWood);
      back.position.set(0, 0.76, -0.22);
      back.castShadow = true;
      bench.add(seat, back);
      bench.position.set(m.x, 0.06, m.y);
      bench.rotation.y = ang;
      this.propGroup.add(bench);
    }

    const lampSpots = [
      [28.6091, 77.0346],
      [28.6095, 77.0360],
      [28.6100, 77.0372],
      [28.6104, 77.0385],
      [28.6117, 77.0372],
      [28.6108, 77.0341],
    ];
    const postMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const haloGeo = new THREE.SphereGeometry(2.2, 8, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    for (const [la, lo] of lampSpots) {
      const m = latLngToMeters(la, lo);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.5, 6), postMat);
      post.position.set(m.x + 5, 3.25, m.y + 4);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), bulbMat);
      bulb.position.set(m.x + 5, 6.6, m.y + 4);
      const halo = new THREE.Mesh(haloGeo, haloMat.clone());
      halo.position.set(m.x + 5, 6.5, m.y + 4);
      halo.visible = false;
      this.propGroup.add(post, bulb, halo);
      this.lampHalos.push(halo);
    }
  }

  _buildRoadGuides() {
    for (const r of ROADS) {
      const pts = r.pts.map((p) => new THREE.Vector3(p.x, 0.14, p.y));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: r.isCampus ? 0x38bdf8 : 0xfacc15 });
      this.roadGuideGroup.add(new THREE.Line(geo, mat));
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
    this.sunLight.position.set(cameraState.focusX + 85, 130, cameraState.focusZ + 65);
    this.sunLight.target.position.set(cameraState.focusX, 0, cameraState.focusZ);
    this.sunLight.target.updateMatrixWorld();

    this.updateStreamingTiles(cameraState.focusX, cameraState.focusZ);

    if (this.fountainRing) {
      this.fountainRing.position.y = 3.2 + Math.sin(nowMs * 0.008) * 0.25;
      this.fountainRing.scale.setScalar(1 + Math.sin(nowMs * 0.005) * 0.12);
    }
    if (this.flagCloth) {
      this.flagCloth.rotation.y = Math.sin(nowMs * 0.004) * 0.25;
    }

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
      updateVehicleMesh3D(mesh, v, dt, nowMs);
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
      animatePedestrian3D(mesh, p, dt);
    }

    for (const pk of entities.pickups) {
      let mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) {
        const color =
          pk.kind === 'repair'
            ? 0x22c55e
            : pk.kind === 'nitro'
            ? 0x06b6d4
            : pk.kind === 'clear_wanted'
            ? 0x3b82f6
            : 0xfacc15;
        const g = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.85, 0),
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.45,
            roughness: 0.2,
          })
        );
        core.position.y = 1.4;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.1, 1.45, 20),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        g.add(core, ring);
        g.userData = { core };
        this.pickupMeshes.set(pk.id, g);
        this.markerGroup.add(g);
        mesh = g;
      }
      mesh.visible = pk.cooldown <= 0;
      if (mesh.visible) {
        mesh.position.set(pk.x, 0, pk.y);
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
      posAttr.setXYZ(0, player.x, 0.35, player.y);
      posAttr.setXYZ(1, navTarget.x, 0.35, navTarget.y);
      posAttr.needsUpdate = true;
      this.gpsLine.geometry.computeBoundingSphere();
      this.gpsLine.material.color.setHex(missionManager.active ? 0xfacc15 : 0x22d3ee);
    } else if (this.gpsLine) {
      this.gpsLine.visible = false;
    }

    this._syncSkidsAndParticles(entities);

    this.camera.position.set(cameraState.camX, cameraState.camY, cameraState.camZ);
    this.camera.lookAt(cameraState.lookX, cameraState.lookY, cameraState.lookZ);

    this.renderer.render(this.scene, this.camera);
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
      b.position.set(t.x, 0, t.y);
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
      m.position.y = 0.08;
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
      m.position.set(s.x, 0.08, s.y);
      m.material.opacity = Math.max(0, s.life * 0.42);
    }
  }
}
