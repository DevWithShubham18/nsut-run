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
  LANDMARKS,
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

  // Subtle brick courses
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < 256; y += 8) {
    g.fillRect(0, y, 256, 1.5);
  }
  // Concrete horizontal floor bands + recessed glass windows
  for (let row = 0; row < 4; row++) {
    const ry = row * 64;
    g.fillStyle = trimHex;
    g.fillRect(0, ry + 52, 256, 10);
    for (let col = 0; col < 4; col++) {
      const rx = col * 64 + 12;
      g.fillStyle = '#1e293b';
      g.fillRect(rx, ry + 12, 40, 32);
      g.fillStyle = 'rgba(148, 197, 255, 0.28)';
      g.fillRect(rx + 3, ry + 15, 16, 26);
      g.fillStyle = 'rgba(255,255,255,0.15)';
      g.fillRect(rx - 2, ry + 44, 44, 3);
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
    g.fillStyle = '#64748b';
    g.fillRect(0, y + 26, 256, 6);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = '#0f2942';
      g.fillRect(x + 3, y + 3, 26, 21);
      g.fillStyle = 'rgba(56, 189, 248, 0.28)';
      g.fillRect(x + 5, y + 5, 12, 16);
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
  g.font = '700 40px "Rajdhani", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fg;
  g.fillText(text, 256, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(20, 3.75, 1);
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0x9bd3ef, 0.0016);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.4, 950);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f4e3d, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    this.sunLight.position.set(110, 160, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 135;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Base ground fill under tiles
    const baseFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400),
      new THREE.MeshLambertMaterial({ color: 0x1a261f })
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.y = -0.08;
    baseFloor.receiveShadow = true;
    this.scene.add(baseFloor);

    // Groups
    this.tileGroup18 = new THREE.Group();
    this.tileGroup19 = new THREE.Group();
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
      this.roadGuideGroup,
      this.buildingGroup,
      this.propGroup,
      this.skidGroup,
      this.markerGroup,
      this.dynamicGroup
    );

    // Tile Management (z=18 campus carpet + z=20 ultra-sharp ground around player)
    this.tileTextures = new Map();
    this.tileMeshes18 = new Map();
    this.tileMeshes19 = new Map();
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
    this.lampLights = [];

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
      this.scene.fog.density = 0.0028;
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.42;
      this.hemiLight.intensity = 0.38;
      this.renderer.toneMappingExposure = 0.92;
      this.lampLights.forEach((l) => (l.intensity = 18));
    } else if (tod === 'sunset') {
      this.scene.background.setHex(0xd97745);
      this.scene.fog.color.setHex(0xc96b45);
      this.scene.fog.density = 0.002;
      this.sunLight.color.setHex(0xfdba74);
      this.sunLight.intensity = 1.35;
      this.hemiLight.intensity = 0.68;
      this.renderer.toneMappingExposure = 1.0;
      this.lampLights.forEach((l) => (l.intensity = 8));
    } else {
      this.scene.background.setHex(0x88ccf1);
      this.scene.fog.color.setHex(0x9ad4f2);
      this.scene.fog.density = 0.0014;
      this.sunLight.color.setHex(0xfff7ed);
      this.sunLight.intensity = 1.6;
      this.hemiLight.intensity = 0.88;
      this.renderer.toneMappingExposure = 1.05;
      this.lampLights.forEach((l) => (l.intensity = 0));
    }
  }

  _clearTileMeshes() {
    for (const m of this.tileMeshes18.values()) this.tileGroup18.remove(m);
    for (const m of this.tileMeshes19.values()) this.tileGroup19.remove(m);
    this.tileMeshes18.clear();
    this.tileMeshes19.clear();
  }

  _getTileTexture(tx, ty, z) {
    const key = `${this.mapType}/${z}/${tx}/${ty}`;
    if (this.tileTextures.has(key)) return this.tileTextures.get(key);

    const shard = ((tx + ty) & 3 + 4) & 3;
    const url = `https://mt${shard}.google.com/vt/lyrs=${this.mapType}&x=${tx}&y=${ty}&z=${z}`;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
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
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      polygonOffset: isHiRes,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(worldLeft + size / 2, isHiRes ? 0.025 : 0, worldTop + size / 2);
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
    // Cover whole playable NSUT world (~1.2km x 1.1km) at z=18
    const center = this.originPx18;
    const cx = Math.floor(center.x / 256);
    const cy = Math.floor(center.y / 256);
    for (let dx = -4; dx <= 4; dx++) {
      for (let dy = -4; dy <= 4; dy++) {
        this._spawnTileMesh(cx + dx, cy + dy, 18);
      }
    }
  }

  updateStreamingTiles(focusX, focusZ) {
    // Stream ultra-crisp z=20 satellite tiles in a 7x7 grid around camera focus
    const ll = metersToLatLng(focusX, focusZ);
    const px = latLngToWorldPx(ll.lat, ll.lng, 20);
    const cx = Math.floor(px.x / 256);
    const cy = Math.floor(px.y / 256);

    const activeKeys = new Set();
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = -3; dy <= 3; dy++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const key = `${tx}/${ty}`;
        activeKeys.add(key);
        if (!this.tileMeshes19.has(key)) {
          this._spawnTileMesh(tx, ty, 20);
        }
      }
    }

    // Prune far z=20 meshes
    if (this.tileMeshes19.size > 80) {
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

  _buildBuildings() {
    const brickTex = makeBrickTexture('#8b3a2b', '#cbd5e1');
    const hostelTex = makeBrickTexture('#94573e', '#e2e8f0');
    const glassTex = makeGlassTexture();

    for (const b of BUILDINGS) {
      const grp = new THREE.Group();
      grp.position.set(b.x, 0, b.y);
      grp.rotation.y = -b.angle;

      const isGlass = b.style === 'modern_glass';
      const isHostel = b.style === 'hostel';
      const isCurved = b.style === 'modern_curved';

      const baseTex = isGlass ? glassTex : isHostel ? hostelTex : brickTex;
      const wallTex = baseTex.clone();
      wallTex.needsUpdate = true;
      wallTex.repeat.set(Math.max(1, Math.round(b.w / 14)), Math.max(1, Math.round(b.height / 10)));

      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: isGlass ? 0.25 : 0.78,
        metalness: isGlass ? 0.55 : 0.08,
      });
      const roofMat = new THREE.MeshStandardMaterial({
        color: b.roofColor,
        roughness: 0.85,
        metalness: 0.1,
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });

      if (isCurved) {
        // Central Library semicircular pavilion + main wing
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.44, b.w * 0.46, b.height, 24),
          wallMat
        );
        drum.position.y = b.height / 2;
        drum.castShadow = true;
        drum.receiveShadow = true;
        grp.add(drum);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.47, b.w * 0.47, 1.1, 24),
          roofMat
        );
        cap.position.y = b.height + 0.55;
        cap.castShadow = true;
        grp.add(cap);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.height, b.h), wallMat);
        body.position.y = b.height / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        grp.add(body);

        // Parapet / roof cornice
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 0.9, b.h + 0.8), trimMat);
        parapet.position.y = b.height + 0.45;
        parapet.castShadow = true;
        grp.add(parapet);

        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.6, 0.5, b.h - 0.6), roofMat);
        roofSlab.position.y = b.height + 0.7;
        roofSlab.receiveShadow = true;
        grp.add(roofSlab);

        // Rooftop HVAC / Penthouse details for skyline realism
        const mech = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(10, b.w * 0.28), 2.2, Math.min(8, b.h * 0.28)),
          trimMat
        );
        mech.position.set(b.w * 0.18, b.height + 1.8, -b.h * 0.12);
        mech.castShadow = true;
        grp.add(mech);
      }

      // Admin Block grand front portico columns
      if (b.style === 'brick_portico') {
        const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 5.5), trimMat);
        porticoRoof.position.set(0, 6.2, -b.h / 2 - 2.4);
        porticoRoof.castShadow = true;
        grp.add(porticoRoof);
        for (const cx of [-4.5, -1.5, 1.5, 4.5]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.8, 10), trimMat);
          col.position.set(cx, 2.9, -b.h / 2 - 4.4);
          col.castShadow = true;
          grp.add(col);
        }
      }

      // Floating crisp 3D Signboard above roof
      const sign = makeSignSprite(b.label);
      sign.position.set(0, b.height + 4.8, 0);
      grp.add(sign);

      this.buildingGroup.add(grp);
    }
  }

  _buildCampusProps() {
    // 1. Central Fountain (3D stone basin + glowing animated cyan water)
    const fPos = latLngToMeters(28.61013, 77.03784);
    const fountain = new THREE.Group();
    fountain.position.set(fPos.x, 0, fPos.y);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.75 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.3,
    });

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.55, 10, 32), stoneMat);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.55;
    outerRim.castShadow = true;
    fountain.add(outerRim);

    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.55, 28), waterMat);
    basinWater.position.y = 0.35;
    fountain.add(basinWater);

    const tierCol = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 2.8, 12), stoneMat);
    tierCol.position.y = 1.4;
    tierCol.castShadow = true;
    fountain.add(tierCol);

    this.fountainRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.18, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.75 })
    );
    this.fountainRing.rotation.x = Math.PI / 2;
    this.fountainRing.position.y = 2.85;
    fountain.add(this.fountainRing);
    this.propGroup.add(fountain);

    // 2. NSUT Main Gate Archway
    const gatePos = latLngToMeters(28.6092, 77.0349);
    const gate = new THREE.Group();
    gate.position.set(gatePos.x, 0, gatePos.y);
    gate.rotation.y = 0.25;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x9b3f2f, roughness: 0.8 });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7.2, 1.8), pillarMat);
    pL.position.set(0, 3.6, -6.5);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.z = 6.5;
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.6, 15.2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 })
    );
    lintel.position.set(0, 7.4, 0);
    lintel.castShadow = true;
    const gateSign = makeSignSprite('NETAJI SUBHAS UNIVERSITY OF TECHNOLOGY');
    gateSign.scale.set(24, 3.6, 1);
    gateSign.position.set(0, 10.2, 0);
    gate.add(pL, pR, lintel, gateSign);
    this.propGroup.add(gate);

    // 3. NSUT Flagpole
    const flagPos = latLngToMeters(28.60964, 77.03628);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 16, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
    );
    pole.position.set(flagPos.x, 8, flagPos.y);
    pole.castShadow = true;
    this.propGroup.add(pole);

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
    this.flagCloth.position.set(flagPos.x + 2.2, 14.3, flagPos.y);
    this.propGroup.add(this.flagCloth);

    // 4. 3D Stunt Ramps (Moksha Ground & Cricket Field)
    const rampTex = makeRampTexture();
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.5 });
    for (const r of STUNT_RAMPS) {
      const rampGeo = new THREE.BufferGeometry();
      const hl = r.l / 2;
      const hw = r.w / 2;
      const rh = 2.6;
      // Wedge sloping up from -X to +X
      const verts = new Float32Array([
        -hl, 0, -hw,  hl, 0, -hw,  hl, rh, -hw,
        -hl, 0,  hw,  hl, rh,  hw,  hl, 0,  hw,
        // Top slope
        -hl, 0, -hw,  hl, rh, -hw,  hl, rh,  hw,
        -hl, 0, -hw,  hl, rh,  hw, -hl, 0,  hw,
        // Back wall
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

    // 5. 3D Campus Trees (deterministic placement avoiding roads & buildings)
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 3.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
    const leafGeo = new THREE.ConeGeometry(2.6, 5.2, 7);
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    let placed = 0;
    for (let attempt = 0; attempt < 420 && placed < 120; attempt++) {
      const tx = -420 + rand() * 860;
      const ty = -420 + rand() * 840;
      const roadInfo = getNearestRoadInfo(tx, ty);
      if (roadInfo.distance < roadInfo.road.width * 0.85 + 3.2) continue;

      let insideBldg = false;
      for (const b of BUILDINGS) {
        if (Math.hypot(tx - b.x, ty - b.y) < Math.max(b.w, b.h) * 0.72 + 4) {
          insideBldg = true;
          break;
        }
      }
      if (insideBldg) continue;

      // Avoid sports fields interior
      let onField = false;
      for (const z of ZONES) {
        if (z.id === 'cricket_field' || z.id === 'running_track' || z.id === 'moksha_ground') {
          const nx = (tx - z.x) / (z.rx + 4);
          const ny = (ty - z.y) / (z.ry + 4);
          if (nx * nx + ny * ny < 1) {
            onField = true;
            break;
          }
        }
      }
      if (onField) continue;

      const tree = new THREE.Group();
      const s = 0.8 + rand() * 0.65;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(leafGeo, placed % 2 === 0 ? leafMat1 : leafMat2);
      crown.position.y = 5.0;
      crown.castShadow = true;
      tree.add(trunk, crown);
      tree.scale.setScalar(s);
      tree.position.set(tx, 0, ty);
      this.propGroup.add(tree);
      placed++;
    }

    // 6. Streetlamps along Academic Avenue & Azad Hind Fauj Marg (glow at night)
    const lampSpots = [
      [28.6091, 77.0346],
      [28.6095, 77.0360],
      [28.6100, 77.0372],
      [28.6104, 77.0385],
      [28.6117, 77.0372],
      [28.6108, 77.0341],
    ];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (const [la, lo] of lampSpots) {
      const m = latLngToMeters(la, lo);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.5, 6), postMat);
      post.position.set(m.x + 5, 3.25, m.y + 4);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), bulbMat);
      bulb.position.set(m.x + 5, 6.6, m.y + 4);
      const ptLight = new THREE.PointLight(0xfde68a, 0, 38, 1.5);
      ptLight.position.set(m.x + 5, 6.2, m.y + 4);
      this.propGroup.add(post, bulb, ptLight);
      this.lampLights.push(ptLight);
    }
  }

  _buildRoadGuides() {
    for (const r of ROADS) {
      const pts = r.pts.map((p) => new THREE.Vector3(p.x, 0.12, p.y));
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
  }) {
    // 1. Update Sun Shadow Frustum centered on camera focus
    this.sunLight.position.set(cameraState.focusX + 85, 130, cameraState.focusZ + 65);
    this.sunLight.target.position.set(cameraState.focusX, 0, cameraState.focusZ);
    this.sunLight.target.updateMatrixWorld();

    // 2. Stream Google Maps z=19 tiles around camera focus
    this.updateStreamingTiles(cameraState.focusX, cameraState.focusZ);

    // 3. Animate Central Fountain & Flag
    if (this.fountainRing) {
      this.fountainRing.position.y = 2.8 + Math.sin(nowMs * 0.008) * 0.25;
      this.fountainRing.scale.setScalar(1 + Math.sin(nowMs * 0.005) * 0.12);
    }
    if (this.flagCloth) {
      this.flagCloth.rotation.y = Math.sin(nowMs * 0.004) * 0.25;
    }

    // 4. Player Character 3D (visible when on foot!)
    if (!player.vehicle) {
      this.playerMesh.visible = true;
      animatePlayerCharacter3D(this.playerMesh, player, dt);
    } else {
      this.playerMesh.visible = false;
    }

    // 5. Sync Vehicles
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

    // 6. Sync Pedestrians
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

    // 7. Sync Pickups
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

    // 8. Mission Beacons in 3D Sky
    this._syncMissionBeacons(missionManager, nowMs);

    // 9. GPS Target Ribbon in 3D
    if (this.gpsLine) {
      this.markerGroup.remove(this.gpsLine);
      this.gpsLine.geometry.dispose();
      this.gpsLine = null;
    }
    const navTarget = missionManager.getActiveTarget() || gpsTarget;
    if (navTarget) {
      const pts = [
        new THREE.Vector3(player.x, 0.35, player.y),
        new THREE.Vector3(navTarget.x, 0.35, navTarget.y),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: missionManager.active ? 0xfacc15 : 0x22d3ee,
        transparent: true,
        opacity: 0.75,
      });
      this.gpsLine = new THREE.Line(geo, mat);
      this.markerGroup.add(this.gpsLine);
    }

    // 10. Skidmarks & Dust/Smoke Particles
    this._syncSkidsAndParticles(entities);

    // 11. Position 3D GTA Camera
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
      ring.position.y = 0.12;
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
    // Pool lightweight particle spheres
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

    // Pool tire skid quads
    const sCount = Math.min(entities.skids.length, 220);
    const startIdx = Math.max(0, entities.skids.length - sCount);
    while (this.skidPool.length < sCount) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.48, 0.48),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.45, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.05;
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
      m.position.set(s.x, 0.05, s.y);
      m.material.opacity = Math.max(0, s.life * 0.42);
    }
  }
}
