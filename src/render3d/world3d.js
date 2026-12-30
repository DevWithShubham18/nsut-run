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

function makeSeededRng(seedStart = 1337) {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// High-resolution 512x512 Delhi Wirecut Red Brick + Dholpur Sandstone Trim + Sky-Reflective Windows
function makeBrickTexture(baseRgb = [164, 72, 54], trimHex = '#e6ddd0') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const rng = makeSeededRng(baseRgb[0] * 31 + baseRgb[1] * 17);

  g.fillStyle = '#c8bfb2'; // subtle lime mortar base
  g.fillRect(0, 0, 512, 512);

  // Stretcher-bond masonry bricks with natural terracotta tone variance
  const brickH = 8;
  const brickW = 24;
  for (let row = 0; row < 512 / brickH; row++) {
    const y = row * brickH;
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let x = -brickW + offset; x < 512; x += brickW) {
      const jitter = Math.round((rng() - 0.5) * 26);
      const r = Math.min(255, Math.max(0, baseRgb[0] + jitter));
      const gr = Math.min(255, Math.max(0, baseRgb[1] + Math.round(jitter * 0.55)));
      const b = Math.min(255, Math.max(0, baseRgb[2] + Math.round(jitter * 0.4)));
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(x + 1, y + 1, brickW - 1.6, brickH - 1.6);
    }
  }

  // Architectural floor spandrels, recessed shadow reveals & sky-reflective multi-pane windows
  const floorH = 128;
  const bayW = 128;
  for (let row = 0; row < 4; row++) {
    const fy = row * floorH;

    // Dholpur sandstone concrete slab fascia
    g.fillStyle = trimHex;
    g.fillRect(0, fy + 104, 512, 22);
    g.fillStyle = 'rgba(15, 23, 42, 0.16)';
    g.fillRect(0, fy + 102, 512, 3);
    g.fillStyle = 'rgba(255, 255, 255, 0.25)';
    g.fillRect(0, fy + 124, 512, 2);

    for (let col = 0; col < 4; col++) {
      const bx = col * bayW;
      // Vertical structural pilaster edge shadow
      g.fillStyle = 'rgba(230, 221, 208, 0.22)';
      g.fillRect(bx, fy, 8, floorH);
      g.fillStyle = 'rgba(15, 23, 42, 0.12)';
      g.fillRect(bx + 8, fy, 3, floorH - 24);

      // Window recess opening
      const wx = bx + 20;
      const wy = fy + 20;
      const ww = 88;
      const wh = 68;

      g.fillStyle = '#2b2420';
      g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Reflected sky gradient inside glazing
      const winGrad = g.createLinearGradient(wx, wy, wx, wy + wh);
      winGrad.addColorStop(0, '#5a83a8');
      winGrad.addColorStop(0.45, '#2b4f72');
      winGrad.addColorStop(1, '#182b3e');
      g.fillStyle = winGrad;
      g.fillRect(wx, wy, ww, wh);

      // Subtle diagonal daylight reflection sheen
      g.fillStyle = 'rgba(219, 234, 254, 0.18)';
      g.beginPath();
      g.moveTo(wx + 8, wy);
      g.lineTo(wx + 38, wy);
      g.lineTo(wx + 12, wy + wh);
      g.lineTo(wx, wy + wh);
      g.closePath();
      g.fill();

      // Anodized mullions (3-pane split + transom bar)
      g.fillStyle = '#d4d8df';
      g.fillRect(wx + 28, wy, 3, wh);
      g.fillRect(wx + 57, wy, 3, wh);
      g.fillRect(wx, wy + 18, ww, 3);

      // Protruding Dholpur sandstone sill & header lintel
      g.fillStyle = trimHex;
      g.fillRect(wx - 5, wy + wh + 1, ww + 10, 7);
      g.fillRect(wx - 4, wy - 5, ww + 8, 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Dholpur Cream Sandstone Cladding for Portico, Main Gate & Library Podium
function makeSandstoneTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const rng = makeSeededRng(701);
  g.fillStyle = '#dfd4c1';
  g.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const off = row % 2 === 0 ? 0 : 32;
    for (let x = -64 + off; x < 256; x += 64) {
      const d = Math.round((rng() - 0.5) * 14);
      g.fillStyle = `rgb(${222 + d}, ${210 + d}, ${190 + d})`;
      g.fillRect(x + 1, y + 1, 62, 30);
    }
  }
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(90,72,50,0.05)';
    g.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 512x512 Modern Curtain-Wall Glazing (APJ Complex / Smart Block / Library)
function makeGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');

  g.fillStyle = '#cfd6de'; // composite stone cladding spandrel
  g.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 4; row++) {
    const fy = row * 128;
    // Aluminum / cladding band
    g.fillStyle = '#b9c3ce';
    g.fillRect(0, fy + 98, 512, 30);
    g.fillStyle = '#475569';
    g.fillRect(0, fy + 96, 512, 3);

    for (let col = 0; col < 8; col++) {
      const wx = col * 64;
      const grad = g.createLinearGradient(wx, fy, wx, fy + 96);
      grad.addColorStop(0, '#6aa3cf');
      grad.addColorStop(0.5, '#2b557c');
      grad.addColorStop(1, '#19344e');
      g.fillStyle = grad;
      g.fillRect(wx + 3, fy + 4, 58, 90);

      g.fillStyle = 'rgba(240, 249, 255, 0.2)';
      g.beginPath();
      g.moveTo(wx + 6, fy + 4);
      g.lineTo(wx + 24, fy + 4);
      g.lineTo(wx + 12, fy + 94);
      g.lineTo(wx + 3, fy + 94);
      g.closePath();
      g.fill();

      g.fillStyle = '#64748b';
      g.fillRect(wx + 30, fy + 4, 2, 90);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 512x512 Sunlit Delhi Campus Grass Lawn Texture
function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const rng = makeSeededRng(4207);

  g.fillStyle = '#4f843a';
  g.fillRect(0, 0, 512, 512);

  // Subtle lawn mowing bands
  for (let x = 0; x < 512; x += 64) {
    g.fillStyle = (x / 64) % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    g.fillRect(x, 0, 64, 512);
  }

  // Organic grass tufts & sun-dappled variations
  for (let i = 0; i < 6500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const w = 1.5 + rng() * 3.5;
    const h = 1.5 + rng() * 4.5;
    const pick = rng();
    if (pick < 0.35) g.fillStyle = 'rgba(118, 173, 74, 0.25)';
    else if (pick < 0.72) g.fillStyle = 'rgba(60, 108, 42, 0.26)';
    else g.fillStyle = 'rgba(154, 182, 92, 0.14)';
    g.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 512x512 Weathered Road Asphalt with Lane Markings & Tire Wear
function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const rng = makeSeededRng(9091);

  g.fillStyle = '#383d46';
  g.fillRect(0, 0, 512, 512);

  // Subtle tire wear lanes
  g.fillStyle = 'rgba(24, 28, 34, 0.18)';
  g.fillRect(92, 0, 88, 512);
  g.fillRect(332, 0, 88, 512);

  // Clean natural mineral aggregate grain (true PRNG, zero repeating lattice)
  for (let i = 0; i < 6500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.065)';
    g.fillRect(x, y, 2, 2);
  }

  // Painted edge strips + dashed yellow centerline
  g.fillStyle = 'rgba(241, 245, 249, 0.62)';
  g.fillRect(18, 0, 8, 512);
  g.fillRect(486, 0, 8, 512);

  g.fillStyle = 'rgba(245, 198, 42, 0.78)';
  for (let y = 20; y < 512; y += 128) {
    g.fillRect(251, y, 10, 68);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Sandstone & Interlocking Terracotta Paver Texture for Walkways & Plazas
function makePaverTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const rng = makeSeededRng(311);
  g.fillStyle = '#c4a98c';
  g.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const off = row % 2 === 0 ? 0 : 16;
    for (let x = -32 + off; x < 256; x += 32) {
      const tint = rng();
      g.fillStyle = tint < 0.35 ? '#c79779' : tint < 0.7 ? '#d3ba9e' : '#bfa082';
      g.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Refined subtle architectural plaque label (clean, unobtrusive, readable)
function makeSignSprite(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12, 18, 28, 0.74)';
  g.beginPath();
  g.roundRect(14, 14, 484, 52, 10);
  g.fill();
  g.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  g.lineWidth = 2;
  g.stroke();

  g.font = '700 28px "Rajdhani", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f8fafc';
  g.fillText(text, 256, 41);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(12.5, 2.0, 1);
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce4f4);
    this.scene.fog = new THREE.FogExp2(0xd5e7f3, 0.0009);

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.25, 1100);

    // Warm Delhi Daylight + Green-Sandstone Ground Bounce Lighting
    this.hemiLight = new THREE.HemisphereLight(0xf0f7ff, 0x7b8563, 1.42);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4df, 1.65);
    this.sunLight.position.set(110, 155, 85);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 125;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.001;
    this.sunLight.shadow.normalBias = 0.05;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Base ground fill far outside tiles
    const baseFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 2600),
      new THREE.MeshLambertMaterial({ color: 0x3b5835 })
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.y = -0.08;
    baseFloor.receiveShadow = true;
    this.scene.add(baseFloor);

    // Atmospheric Shader Sky + Clouds
    this.skyUniforms = null;
    this.cloudGroup = new THREE.Group();
    this._buildSkyDome();

    // Scene Layers
    this.tileGroup18 = new THREE.Group();
    this.tileGroup19 = new THREE.Group();
    this.campusLawnGroup = new THREE.Group();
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
      this.campusLawnGroup,
      this.groundSurfaceGroup,
      this.roadGuideGroup,
      this.buildingGroup,
      this.propGroup,
      this.skidGroup,
      this.markerGroup,
      this.dynamicGroup
    );

    // Google Maps Tile Loader & Caches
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

    this.fountainRing = null;
    this.fountainSpire = null;
    this.flagCloth = null;
    this.lampHalos = [];

    this._buildCampusGroundFeatures();
    this._buildBuildings();
    this._buildCampusProps();
    this._buildRoadGuides();
    this._initBaseCampusTiles();
  }

  _buildSkyDome() {
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x2f6fb8) },
      uMidColor: { value: new THREE.Color(0x78b6e6) },
      uHorizonColor: { value: new THREE.Color(0xdcebf5) },
      uSunColor: { value: new THREE.Color(0xfff4d6) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.55, 0.45).normalize() },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
          float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 16.0) * 0.34;
          col += uSunColor * smoothstep(0.996, 0.9994, sunAmt) * 0.95;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(780, 24, 16), skyMat);
    this.scene.add(this.skyDome);

    // Subtle procedural clouds drifting slowly high overhead
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      fog: false,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    const rng = makeSeededRng(88);
    for (let i = 0; i < 16; i++) {
      const cl = new THREE.Group();
      const baseX = (rng() - 0.5) * 900;
      const baseZ = (rng() - 0.5) * 900;
      const baseY = 145 + rng() * 45;
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set((j - 1.5) * 14, (rng() - 0.5) * 4, (rng() - 0.5) * 9);
        puff.scale.set(22 + rng() * 16, 6 + rng() * 4, 15 + rng() * 10);
        cl.add(puff);
      }
      cl.position.set(baseX, baseY, baseZ);
      this.cloudGroup.add(cl);
    }
    this.scene.add(this.cloudGroup);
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
    this.campusLawnGroup.visible = type !== 'm';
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
      this.scene.background.setHex(0x0b1224);
      this.scene.fog.color.setHex(0x0d152a);
      this.scene.fog.density = 0.0021;
      this.sunLight.color.setHex(0x9ec5ff);
      this.sunLight.intensity = 0.58;
      this.hemiLight.color.setHex(0x3a5278);
      this.hemiLight.groundColor.setHex(0x1f2a22);
      this.hemiLight.intensity = 0.62;
      this.renderer.toneMappingExposure = 0.96;
      if (this.skyUniforms) {
        this.skyUniforms.uTopColor.value.setHex(0x060b19);
        this.skyUniforms.uMidColor.value.setHex(0x0d1832);
        this.skyUniforms.uHorizonColor.value.setHex(0x1a2847);
        this.skyUniforms.uSunColor.value.setHex(0xcbd5e1);
      }
      this.cloudGroup.visible = false;
      this.lampHalos.forEach((h) => {
        h.visible = true;
        h.material.opacity = 0.34;
      });
    } else if (tod === 'sunset') {
      this.scene.background.setHex(0xd4855c);
      this.scene.fog.color.setHex(0xdd966e);
      this.scene.fog.density = 0.0014;
      this.sunLight.color.setHex(0xffb878);
      this.sunLight.intensity = 1.5;
      this.hemiLight.color.setHex(0xffdab9);
      this.hemiLight.groundColor.setHex(0x6b5c49);
      this.hemiLight.intensity = 1.05;
      this.renderer.toneMappingExposure = 1.05;
      if (this.skyUniforms) {
        this.skyUniforms.uTopColor.value.setHex(0x344c7d);
        this.skyUniforms.uMidColor.value.setHex(0xb86d64);
        this.skyUniforms.uHorizonColor.value.setHex(0xf6b97a);
        this.skyUniforms.uSunColor.value.setHex(0xffe1a6);
      }
      this.cloudGroup.visible = true;
      this.lampHalos.forEach((h) => {
        h.visible = true;
        h.material.opacity = 0.18;
      });
    } else {
      this.scene.background.setHex(0xcce4f4);
      this.scene.fog.color.setHex(0xd5e7f3);
      this.scene.fog.density = 0.0009;
      this.sunLight.color.setHex(0xfff4df);
      this.sunLight.intensity = 1.65;
      this.hemiLight.color.setHex(0xf0f7ff);
      this.hemiLight.groundColor.setHex(0x7b8563);
      this.hemiLight.intensity = 1.42;
      this.renderer.toneMappingExposure = 1.08;
      if (this.skyUniforms) {
        this.skyUniforms.uTopColor.value.setHex(0x2f6fb8);
        this.skyUniforms.uMidColor.value.setHex(0x78b6e6);
        this.skyUniforms.uHorizonColor.value.setHex(0xdcebf5);
        this.skyUniforms.uSunColor.value.setHex(0xfff4d6);
      }
      this.cloudGroup.visible = true;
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
    mesh.position.set(worldLeft + size / 2, isHiRes ? 0.015 : 0, worldTop + size / 2);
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

  // Real 3D Campus Lawns, Brick Footpaths, Asphalt Roads, Plazas, Running Track & Courts
  _buildCampusGroundFeatures() {
    const grassTex = makeGrassTexture();
    const grassMat = new THREE.MeshLambertMaterial({ map: grassTex });
    const roadTex = makeAsphaltTexture();
    const roadMat = new THREE.MeshLambertMaterial({
      map: roadTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const capMat = new THREE.MeshLambertMaterial({ color: 0x383d46 });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0xbeb8ae });
    const paverTex = makePaverTexture();
    const paverMat = new THREE.MeshLambertMaterial({ map: paverTex });
    const sandstoneTex = makeSandstoneTexture();
    const sandstoneMat = new THREE.MeshLambertMaterial({ map: sandstoneTex });

    // 1. Crisp Campus Grass Lawn Quadrangles inside NSUT Core (covers blurry zoomed-in satellite grass!)
    const campusLawns = [
      { lat: 28.61045, lng: 77.0358, w: 145, h: 120, rot: -0.22 },  // West Academic / Nescafe Lawns
      { lat: 28.6090, lng: 77.0359, w: 165, h: 115, rot: -0.24 },   // Main Gate & Admin South Lawns
      { lat: 28.6111, lng: 77.0375, w: 175, h: 135, rot: -0.15 },   // Moksha Ground & Central Greens
      { lat: 28.6125, lng: 77.0362, w: 235, h: 160, rot: -0.14 },   // Boys Hostels & SC Courtyard Greens
      { lat: 28.6102, lng: 77.0394, w: 160, h: 170, rot: 0.05 },    // Library / East Campus Greens
      { lat: 28.6085, lng: 77.0389, w: 150, h: 115, rot: -0.16 },   // Girls Hostel & Guest House Lawns
    ];
    for (const l of campusLawns) {
      const pos = latLngToMeters(l.lat, l.lng);
      const geom = new THREE.PlaneGeometry(l.w, l.h);
      const uv = geom.attributes.uv;
      const rx = l.w / 14;
      const ry = l.h / 14;
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, uv.getX(k) * rx, uv.getY(k) * ry);
      }
      const lawnMesh = new THREE.Mesh(geom, grassMat);
      lawnMesh.rotation.x = -Math.PI / 2;
      lawnMesh.rotation.z = l.rot;
      lawnMesh.position.set(pos.x, 0.026, pos.y);
      lawnMesh.receiveShadow = true;
      this.campusLawnGroup.add(lawnMesh);
    }

    // 2. Crisp 3D Road Ribbons & Cleanly Trimmed Kerbs (no floating overhang planks at junctions!)
    ROADS.forEach((road, roadIdx) => {
      const layerY = 0.068 + roadIdx * 0.014;
      const curbY = 0.028 + roadIdx * 0.002;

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

        // Clean sandstone/concrete kerbs tucked smoothly to segment length
        const curbMesh = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(1, len - 0.8), 0.036, road.width + 1.1),
          curbMat
        );
        curbMesh.position.set(mx, curbY, mz);
        curbMesh.rotation.y = -ang;
        curbMesh.receiveShadow = true;
        this.groundSurfaceGroup.add(curbMesh);

        // Asphalt surface with UV-scaled lane markings
        const roadGeom = new THREE.PlaneGeometry(road.width, len + 0.5);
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

      // Smooth circular junction apron under asphalt plane
      const capGeo = new THREE.CylinderGeometry(road.width / 2 + 0.15, road.width / 2 + 0.35, 0.032, 16);
      for (const p of road.pts) {
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(p.x, layerY - 0.018, p.y);
        cap.receiveShadow = true;
        this.groundSurfaceGroup.add(cap);
      }
    });

    // 3. Interlocking Sandstone Brick Plazas & Promenade Footpaths
    const plazaSpots = [
      { lat: 28.61013, lng: 77.03784, r: 23 }, // Central Fountain Plaza
      { lat: 28.60985, lng: 77.03655, r: 17 }, // Flagpole / Admin Forecourt
      { lat: 28.61172, lng: 77.03695, r: 18 }, // APJ / Student Centre Plaza
      { lat: 28.60932, lng: 77.03522, r: 12 }, // Main Gate Arrival Court
    ];
    for (const pl of plazaSpots) {
      const m = latLngToMeters(pl.lat, pl.lng);
      const border = new THREE.Mesh(
        new THREE.CylinderGeometry(pl.r + 0.5, pl.r + 0.7, 0.04, 32),
        sandstoneMat
      );
      border.position.set(m.x, 0.025, m.y);
      border.receiveShadow = true;

      const discGeo = new THREE.CylinderGeometry(pl.r, pl.r, 0.055, 32);
      const uv = discGeo.attributes.uv;
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, uv.getX(k) * 5, uv.getY(k) * 5);
      }
      const disc = new THREE.Mesh(discGeo, paverMat);
      disc.position.set(m.x, 0.038, m.y);
      disc.receiveShadow = true;
      this.groundSurfaceGroup.add(border, disc);
    }

    // Pedestrian sandstone brick walkways linking Main Gate, Admin, Fountain, Library, APJ
    const walkwayPaths = [
      [[28.60985, 77.03655], [28.60968, 77.03716]], // Forecourt -> Admin Portico Steps
      [[28.61013, 77.03784], [28.61036, 77.03875]], // Central Fountain -> Library Steps
      [[28.61013, 77.03784], [28.61172, 77.03695]], // Fountain -> APJ Promenade
    ];
    for (const [p1, p2] of walkwayPaths) {
      const a = latLngToMeters(p1[0], p1[1]);
      const b = latLngToMeters(p2[0], p2[1]);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const pathGeo = new THREE.BoxGeometry(len, 0.06, 4.2);
      const uv = pathGeo.attributes.uv;
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, uv.getX(k) * (len / 4), uv.getY(k));
      }
      const pathMesh = new THREE.Mesh(pathGeo, paverMat);
      pathMesh.position.set((a.x + b.x) / 2, 0.034, (a.y + b.y) / 2);
      pathMesh.rotation.y = -ang;
      pathMesh.receiveShadow = true;
      this.groundSurfaceGroup.add(pathMesh);
    }

    // 4. 400m Synthetic Running Track + Painted Lanes + Football Field + Goalposts + Bleachers
    const trackCenter = latLngToMeters(28.60872, 77.04115);
    const trackGrp = new THREE.Group();
    trackGrp.position.set(trackCenter.x, 0.04, trackCenter.y);
    trackGrp.rotation.y = 0.08;

    const trackOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.05, 42),
      new THREE.MeshLambertMaterial({ color: 0xb94a3e })
    );
    trackOuter.scale.set(40, 1, 66);
    trackOuter.receiveShadow = true;
    trackGrp.add(trackOuter);

    // Crisp white lane markings on the synthetic track
    const laneMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (const scaleFrac of [0.78, 0.85, 0.92, 0.98]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.992, 1.0, 48), laneMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      ring.scale.set(40 * scaleFrac, 66 * scaleFrac, 1);
      trackGrp.add(ring);
    }

    const trackField = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.06, 40),
      new THREE.MeshLambertMaterial({ color: 0x357a3f })
    );
    trackField.scale.set(30, 1, 56);
    trackField.position.y = 0.01;
    trackField.receiveShadow = true;
    trackGrp.add(trackField);

    // Football goalposts at north & south ends of infield
    const postMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    for (const gz of [-46, 46]) {
      const gPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8), postMat);
      gPostL.position.set(-3.6, 1.25, gz);
      const gPostR = gPostL.clone();
      gPostR.position.x = 3.6;
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.3, 8), postMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, 2.5, gz);
      trackGrp.add(gPostL, gPostR, crossbar);
    }

    // Track pavilion bleachers + canopy roof
    const bleacherMat = new THREE.MeshLambertMaterial({ color: 0xd6dce5 });
    for (let step = 0; step < 4; step++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75 + step * 0.65, 52), bleacherMat);
      tier.position.set(-43 - step * 2.0, 0.38 + step * 0.32, 0);
      tier.castShadow = true;
      tier.receiveShadow = true;
      trackGrp.add(tier);
    }
    this.groundSurfaceGroup.add(trackGrp);

    // 5. NSUT Cricket Outfield & Pitch
    const cricketPos = latLngToMeters(28.61035, 77.04105);
    const outfield = new THREE.Mesh(
      new THREE.CylinderGeometry(52, 52, 0.04, 40),
      new THREE.MeshLambertMaterial({ color: 0x3b8142 })
    );
    outfield.position.set(cricketPos.x, 0.025, cricketPos.y);
    outfield.receiveShadow = true;
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.06, 20),
      new THREE.MeshLambertMaterial({ color: 0xc9af82 })
    );
    pitch.position.set(cricketPos.x, 0.04, cricketPos.y);
    pitch.receiveShadow = true;
    this.groundSurfaceGroup.add(outfield, pitch);

    // 6. Basketball Court (with painted lines & hoops) & Tennis Court
    const bballPos = latLngToMeters(28.61015, 77.04025);
    const bballCourt = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.08, 16),
      new THREE.MeshLambertMaterial({ color: 0x2563eb })
    );
    bballCourt.position.set(bballPos.x, 0.04, bballPos.y);
    bballCourt.receiveShadow = true;
    const centerCircle = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.0, 24), laneMat);
    centerCircle.rotation.x = -Math.PI / 2;
    centerCircle.position.set(bballPos.x, 0.09, bballPos.y);
    this.groundSurfaceGroup.add(bballCourt, centerCircle);

    for (const bx of [-13.2, 13.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.3, 8), postMat);
      pole.position.set(bballPos.x + bx, 1.65, bballPos.y);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 1.7), postMat);
      board.position.set(bballPos.x + bx * 0.94, 3.1, bballPos.y);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 14), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(bballPos.x + bx * 0.9, 2.95, bballPos.y);
      this.groundSurfaceGroup.add(pole, board, rim);
    }

    const tennisPos = latLngToMeters(28.60945, 77.04055);
    const tennisCourt = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.08, 16),
      new THREE.MeshLambertMaterial({ color: 0x16803d })
    );
    tennisCourt.position.set(tennisPos.x, 0.04, tennisPos.y);
    tennisCourt.receiveShadow = true;
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.95, 13),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.78 })
    );
    net.position.set(tennisPos.x, 0.52, tennisPos.y);
    this.groundSurfaceGroup.add(tennisCourt, net);
  }

  // Real Multi-Part 3D NSUT Campus Architecture
  _buildBuildings() {
    const brickTex = makeBrickTexture([164, 72, 54], '#e8dfd2');
    const hostelTex = makeBrickTexture([172, 102, 74], '#efe9e0');
    const glassTex = makeGlassTexture();
    const sandstoneTex = makeSandstoneTexture();

    const sandstoneMat = new THREE.MeshLambertMaterial({ map: sandstoneTex });
    const trimMat = new THREE.MeshLambertMaterial({ color: 0xece6dc });
    const plinthMat = new THREE.MeshLambertMaterial({ color: 0x7c828d });
    const friezeMat = new THREE.MeshLambertMaterial({ color: 0xa44533 });
    const darkDoorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.6 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x4ea3d1, roughness: 0.2, metalness: 0.65 });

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
      const ry = Math.max(1, Math.round(b.height / 11));
      const wallKey = `${b.style}:${rx}:${ry}`;
      let wallMat = wallMatCache.get(wallKey);
      if (!wallMat) {
        const baseTex = isGlass ? glassTex : isHostel ? hostelTex : brickTex;
        const wallTex = baseTex.clone();
        wallTex.needsUpdate = true;
        wallTex.repeat.set(rx, ry);
        wallMat = isGlass
          ? new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.22, metalness: 0.5 })
          : new THREE.MeshLambertMaterial({ map: wallTex });
        wallMatCache.set(wallKey, wallMat);
      }

      let roofMat = roofMatCache.get(b.roofColor);
      if (!roofMat) {
        roofMat = new THREE.MeshLambertMaterial({ color: b.roofColor });
        roofMatCache.set(b.roofColor, roofMat);
      }

      // Stepped Dholpur plinth base
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 2.2, 0.75, b.h + 2.2), sandstoneMat);
      plinth.position.y = 0.375;
      plinth.receiveShadow = true;
      grp.add(plinth);

      if (isCurved) {
        // Central Library Pavilion + Twin Side Staircases + Cantilevered Cornice + Dome Skylight
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.43, b.w * 0.45, b.height, 28),
          wallMat
        );
        drum.position.y = b.height / 2 + 0.7;
        drum.castShadow = true;
        drum.receiveShadow = true;
        grp.add(drum);

        // Sandstone fluted exterior pilasters around drum
        for (let k = 0; k < 10; k++) {
          const theta = (k / 10) * Math.PI * 2;
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.9, b.height, 0.9), sandstoneMat);
          rib.position.set(
            Math.cos(theta) * b.w * 0.44,
            b.height / 2 + 0.7,
            Math.sin(theta) * b.w * 0.44
          );
          rib.rotation.y = -theta;
          grp.add(rib);
        }

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(b.w * 0.49, b.w * 0.47, 1.2, 28),
          trimMat
        );
        cap.position.y = b.height + 1.2;
        cap.castShadow = true;
        grp.add(cap);

        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(b.w * 0.25, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          domeMat
        );
        dome.position.y = b.height + 1.75;
        grp.add(dome);

        // Twin side entry staircases up to raised entrance terrace
        for (const side of [-1, 1]) {
          for (let s = 0; s < 4; s++) {
            const st = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 0.9), sandstoneMat);
            st.position.set(side * (b.w * 0.34), 0.2 + s * 0.22, -b.h * 0.46 - (3 - s) * 0.85);
            st.receiveShadow = true;
            grp.add(st);
          }
        }
      } else {
        // Main Multi-Story Architectural Mass
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.height, b.h), wallMat);
        body.position.y = b.height / 2 + 0.7;
        body.castShadow = true;
        body.receiveShadow = true;
        grp.add(body);

        // Vertical architectural concrete brise-soleil fins along front & rear facades
        const finCount = Math.max(3, Math.floor(b.w / 6.5));
        for (let f = 0; f <= finCount; f++) {
          const fx = -b.w / 2 + (f / finCount) * b.w;
          const finF = new THREE.Mesh(new THREE.BoxGeometry(0.65, b.height + 0.3, 0.75), trimMat);
          finF.position.set(fx, b.height / 2 + 0.75, -b.h / 2 - 0.15);
          const finB = finF.clone();
          finB.position.z = b.h / 2 + 0.15;
          grp.add(finF, finB);
        }

        // Corner stairwell / architectural towers on large blocks
        if (b.w >= 30) {
          for (const sx of [-1, 1]) {
            const tower = new THREE.Mesh(new THREE.BoxGeometry(4.6, b.height + 2.4, b.h * 0.42), sandstoneMat);
            tower.position.set(sx * (b.w / 2 + 0.6), (b.height + 2.4) / 2 + 0.7, 0);
            tower.castShadow = true;
            grp.add(tower);
          }
        }

        // Overhanging cantilevered cornice + terracotta parapet + roof slab
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.4, 1.05, b.h + 1.4), trimMat);
        parapet.position.y = b.height + 1.15;
        grp.add(parapet);

        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.4, 0.45, b.h - 0.4), roofMat);
        roofSlab.position.y = b.height + 1.5;
        roofSlab.receiveShadow = true;
        grp.add(roofSlab);

        // Rooftop service penthouse / solar pergola
        const mech = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(10, b.w * 0.25), 2.1, Math.min(8, b.h * 0.25)),
          trimMat
        );
        mech.position.set(b.w * 0.18, b.height + 2.6, -b.h * 0.1);
        grp.add(mech);

        // Entrance lobby canopy & glazed doors
        if (b.style !== 'brick_portico') {
          const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 3.2), trimMat);
          canopy.position.set(0, 3.8, -b.h / 2 - 1.5);
          canopy.castShadow = true;
          const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.1, 0.25), darkDoorMat);
          door.position.set(0, 2.25, -b.h / 2 - 0.1);
          grp.add(canopy, door);
        }
      }

      // Admin Block Grand Portico, Architrave Frieze, Glazed Entry, Cupola Dome & Grand Steps
      if (b.style === 'brick_portico') {
        const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.25, 7.6), sandstoneMat);
        porticoRoof.position.set(0, 7.6, -b.h / 2 - 3.4);
        porticoRoof.castShadow = true;
        grp.add(porticoRoof);

        const archFrieze = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.4, 7.9), friezeMat);
        archFrieze.position.set(0, 8.9, -b.h / 2 - 3.4);
        grp.add(archFrieze);

        // Classical pediment crown + rooftop clock/cupola lantern
        const pediment = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 1.8, 4), sandstoneMat);
        pediment.rotation.y = Math.PI / 4;
        pediment.scale.set(2.2, 1, 0.9);
        pediment.position.set(0, 10.4, -b.h / 2 - 3.4);
        grp.add(pediment);

        const cupolaBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 2.6, 16), sandstoneMat);
        cupolaBase.position.set(0, b.height + 2.8, 0);
        const cupolaDome = new THREE.Mesh(
          new THREE.SphereGeometry(3.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          friezeMat
        );
        cupolaDome.position.set(0, b.height + 4.1, 0);
        grp.add(cupolaBase, cupolaDome);

        // Grand glazed recessed foyer behind the columns
        const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(11.5, 5.2, 0.35), darkDoorMat);
        lobbyGlass.position.set(0, 3.35, -b.h / 2 - 0.15);
        grp.add(lobbyGlass);

        // 4 Fluted Sandstone Columns with bases & capitals
        for (const cx of [-6.4, -2.2, 2.2, 6.4]) {
          const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.5, 1.15), plinthMat);
          base.position.set(cx, 0.95, -b.h / 2 - 6.0);
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 6.2, 14), sandstoneMat);
          col.position.set(cx, 4.1, -b.h / 2 - 6.0);
          col.castShadow = true;
          const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.45, 1.18), trimMat);
          cap.position.set(cx, 7.1, -b.h / 2 - 6.0);
          grp.add(base, col, cap);
        }

        // Grand 5-step entrance staircase
        for (let s = 0; s < 5; s++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(17.2 + (4 - s) * 0.6, 0.2, 0.95), sandstoneMat);
          step.position.set(0, 0.1 + s * 0.18, -b.h / 2 - 8.4 + s * 0.72);
          step.receiveShadow = true;
          grp.add(step);
        }
      }

      // Clean architectural plaque pin
      const sign = makeSignSprite(b.label);
      sign.position.set(0, b.height + 5.2, 0);
      grp.add(sign);

      this.buildingGroup.add(grp);
    }
  }

  _buildCampusProps() {
    const brickTex = makeBrickTexture([160, 68, 50], '#e6ddd0');
    const brickMat = new THREE.MeshLambertMaterial({ map: brickTex });
    const sandstoneTex = makeSandstoneTexture();
    const sandstoneMat = new THREE.MeshLambertMaterial({ map: sandstoneTex });
    const ironMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

    // 1. Central Fountain (tiered Dholpur stone basin + shimmering water + vertical jet spire)
    const fPos = latLngToMeters(28.61013, 77.03784);
    const fountain = new THREE.Group();
    fountain.position.set(fPos.x, 0, fPos.y);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.35,
    });

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.55, 14, 36), sandstoneMat);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.55;
    outerRim.castShadow = true;
    fountain.add(outerRim);

    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.55, 32), waterMat);
    basinWater.position.y = 0.62;
    fountain.add(basinWater);

    const tierCol = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.15, 3.0, 16), sandstoneMat);
    tierCol.position.y = 1.5;
    tierCol.castShadow = true;
    fountain.add(tierCol);

    const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 0.85, 0.55, 24), sandstoneMat);
    topBowl.position.y = 2.85;
    topBowl.castShadow = true;
    fountain.add(topBowl);

    this.fountainRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.14, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 })
    );
    this.fountainRing.rotation.x = Math.PI / 2;
    this.fountainRing.position.y = 3.25;
    fountain.add(this.fountainRing);

    this.fountainSpire = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 2.2, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    this.fountainSpire.position.y = 4.1;
    fountain.add(this.fountainSpire);
    this.propGroup.add(fountain);

    // 2. Iconic NSUT Main Gate + Curved Brick Name Wall + Guard Kiosk + Perimeter Fence along Azad Hind Fauj Marg
    const gatePos = latLngToMeters(28.6092, 77.0349);
    const gate = new THREE.Group();
    gate.position.set(gatePos.x, 0, gatePos.y);
    gate.rotation.y = 0.25;

    for (const zOff of [-6.8, 6.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.1, 7.2, 2.1), brickMat);
      col.position.set(0, 3.6, zOff);
      col.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.55, 2.5), sandstoneMat);
      cap.position.set(0, 7.45, zOff);
      gate.add(col, cap);
    }

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 15.6), sandstoneMat);
    lintel.position.set(0, 7.4, 0);
    lintel.castShadow = true;

    const archFascia = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 1.0, 14.8),
      new THREE.MeshLambertMaterial({ color: 0x0f172a })
    );
    archFascia.position.set(0, 7.45, 0);

    // Curved Left Brick Wall & Entrance Planter Median
    const nameWall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.6, 18), brickMat);
    nameWall.position.set(-2.6, 1.3, -17.5);
    nameWall.rotation.y = -0.22;
    nameWall.castShadow = true;
    const wallCap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 18.4), sandstoneMat);
    wallCap.position.set(-2.6, 2.75, -17.5);
    wallCap.rotation.y = -0.22;

    // Security Guard Kiosk + Boom Barrier
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 2.8), sandstoneMat);
    cabin.position.set(2.0, 1.45, -4.4);
    cabin.castShadow = true;
    const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 3.4), brickMat);
    cabinRoof.position.set(2.0, 3.0, -4.4);

    // Boundary walls extending north & south along Azad Hind Fauj Marg
    for (const sideZ of [-52, 42]) {
      const bWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.1, 62), brickMat);
      bWall.position.set(-3.8, 1.05, sideZ);
      bWall.castShadow = true;
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 62), ironMat);
      grille.position.set(-3.8, 2.55, sideZ);
      gate.add(bWall, grille);
    }

    const gateSign = makeSignSprite('NETAJI SUBHAS UNIVERSITY OF TECHNOLOGY');
    gateSign.scale.set(20, 3.1, 1);
    gateSign.position.set(0, 9.8, 0);
    gate.add(lintel, archFascia, nameWall, wallCap, cabin, cabinRoof, gateSign);
    this.propGroup.add(gate);

    // 3. NSUT Flagpole
    const flagPos = latLngToMeters(28.60964, 77.03628);
    const flagBase = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.5, 0.95, 20), sandstoneMat);
    flagBase.position.set(flagPos.x, 0.47, flagPos.y);
    flagBase.castShadow = true;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.22, 16.5, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 })
    );
    pole.position.set(flagPos.x, 8.4, flagPos.y);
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
    this.flagCloth.position.set(flagPos.x + 2.2, 14.8, flagPos.y);
    this.propGroup.add(this.flagCloth);

    // 4. 3D Stunt Ramps
    const rampTex = makeRampTexture();
    const rampMat = new THREE.MeshLambertMaterial({ map: rampTex });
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

    // 5. Lush Sunlit Multi-Species Campus Trees (Forked Neem/Banyan Shade Trees + Royal Palms + Trimmed Hedges)
    const rng = makeSeededRng(42);
    const treeSpecs = [];
    for (let attempt = 0; attempt < 640 && treeSpecs.length < 185; attempt++) {
      const tx = -420 + rng() * 860;
      const ty = -420 + rng() * 840;
      const roadInfo = getNearestRoadInfo(tx, ty);
      if (roadInfo.distance < roadInfo.road.width * 0.72 + 3.6) continue;

      let insideBldg = false;
      for (const b of BUILDINGS) {
        if (Math.hypot(tx - b.x, ty - b.y) < Math.max(b.w, b.h) * 0.7 + 4.8) {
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
        s: 0.85 + rng() * 0.65,
        rotY: rng() * Math.PI * 2,
      });
    }

    if (treeSpecs.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.3, 7);
      const branchGeo = new THREE.CylinderGeometry(0.11, 0.18, 2.2, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4b32 });

      // Smooth multi-tuft sunlit neem/banyan canopy (brighter natural foliage tones, no black spheres)
      const leafGeo = new THREE.IcosahedronGeometry(1, 1);
      const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const leafPalette = [
        new THREE.Color(0x4b8f3c),
        new THREE.Color(0x5b9e43),
        new THREE.Color(0x3f823e),
        new THREE.Color(0x69a74c),
      ];

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpecs.length);
      trunkInst.castShadow = true;
      const branchInst = new THREE.InstancedMesh(branchGeo, trunkMat, treeSpecs.length * 2);
      const crownInst = new THREE.InstancedMesh(leafGeo, leafMat, treeSpecs.length * 5);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const subOffsets = [
        { ox: 0.0, oy: 5.2, oz: 0.0, sx: 2.35, sy: 1.55, sz: 2.35 },
        { ox: 1.25, oy: 4.5, oz: 0.65, sx: 1.75, sy: 1.35, sz: 1.75 },
        { ox: -1.15, oy: 4.6, oz: -0.75, sx: 1.7, sy: 1.35, sz: 1.7 },
        { ox: 0.45, oy: 4.4, oz: -1.15, sx: 1.55, sy: 1.25, sz: 1.55 },
        { ox: -0.6, oy: 5.8, oz: 0.4, sx: 1.5, sy: 1.15, sz: 1.5 },
      ];

      treeSpecs.forEach((sp, i) => {
        const cos = Math.cos(sp.rotY);
        const sin = Math.sin(sp.rotY);

        dummy.position.set(sp.tx, 1.65 * sp.s, sp.ty);
        dummy.rotation.set(0, sp.rotY, 0);
        dummy.scale.setScalar(sp.s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        // 2 primary forked limbs
        for (let b = 0; b < 2; b++) {
          const sign = b === 0 ? 1 : -1;
          const bx = sign * 0.45 * cos * sp.s;
          const bz = sign * 0.45 * sin * sp.s;
          dummy.position.set(sp.tx + bx, 3.2 * sp.s, sp.ty + bz);
          dummy.rotation.set(0, sp.rotY, sign * 0.55);
          dummy.scale.setScalar(sp.s);
          dummy.updateMatrix();
          branchInst.setMatrixAt(i * 2 + b, dummy.matrix);
        }

        const col = leafPalette[i % leafPalette.length];
        subOffsets.forEach((c, j) => {
          const rx = (c.ox * cos - c.oz * sin) * sp.s;
          const rz = (c.ox * sin + c.oz * cos) * sp.s;
          dummy.position.set(sp.tx + rx, c.oy * sp.s, sp.ty + rz);
          dummy.rotation.set(0, sp.rotY + j * 0.9, 0);
          dummy.scale.set(c.sx * sp.s, c.sy * sp.s, c.sz * sp.s);
          dummy.updateMatrix();
          const idx = i * 5 + j;
          crownInst.setMatrixAt(idx, dummy.matrix);
          crownInst.setColorAt(idx, col);
        });
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      branchInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      this.propGroup.add(trunkInst, branchInst, crownInst);
    }

    // Royal Palm Avenues framing Main Gate Entrance & Central Fountain Promenade
    const palmSpots = [
      [28.60942, 77.03528], [28.60921, 77.03542],
      [28.60966, 77.03585], [28.60945, 77.03600],
      [28.60992, 77.03638], [28.60972, 77.03652],
      [28.61028, 77.03762], [28.61028, 77.03806],
      [28.60998, 77.03762], [28.60998, 77.03806],
    ];
    const palmTrunkMat = new THREE.MeshLambertMaterial({ color: 0x7d6b58 });
    const palmFrondMat = new THREE.MeshLambertMaterial({ color: 0x4d923a, side: THREE.DoubleSide });
    const palmTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 6.2, 8);
    const frondGeo = new THREE.ConeGeometry(1.1, 3.2, 5, 1, false);
    for (const [la, lo] of palmSpots) {
      const m = latLngToMeters(la, lo);
      const palm = new THREE.Group();
      palm.position.set(m.x, 0, m.y);
      const pt = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
      pt.position.y = 3.1;
      pt.castShadow = true;
      palm.add(pt);
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(frondGeo, palmFrondMat);
        frond.position.set(Math.cos(ang) * 1.15, 6.1, Math.sin(ang) * 1.15);
        frond.rotation.z = -1.15;
        frond.rotation.y = -ang;
        frond.scale.set(0.55, 1, 0.25);
        frond.castShadow = true;
        palm.add(frond);
      }
      this.propGroup.add(palm);
    }

    // Trimmed Campus Hedges & Nescafe Outdoor Patio Umbrellas
    const hedgeMat = new THREE.MeshLambertMaterial({ color: 0x3f7b37 });
    const hedgeSpots = [
      [28.60958, 77.03582, 0.28, 12],
      [28.60978, 77.03632, 0.28, 10],
      [28.60952, 77.03728, -0.38, 16],
    ];
    for (const [la, lo, ang, w] of hedgeSpots) {
      const m = latLngToMeters(la, lo);
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 1.3), hedgeMat);
      hedge.position.set(m.x, 0.45, m.y);
      hedge.rotation.y = ang;
      hedge.castShadow = true;
      hedge.receiveShadow = true;
      this.propGroup.add(hedge);
    }

    const nescafeUmbrellaSpots = [
      [28.61042, 77.03642],
      [28.61052, 77.03655],
      [28.61036, 77.03668],
    ];
    const umbrellaMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const poleUmMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    for (const [la, lo] of nescafeUmbrellaSpots) {
      const m = latLngToMeters(la, lo);
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 12), poleUmMat);
      table.position.set(m.x, 0.78, m.y);
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), poleUmMat);
      uPole.position.set(m.x, 1.15, m.y);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.7, 8), umbrellaMat);
      canopy.position.set(m.x, 2.35, m.y);
      canopy.castShadow = true;
      this.propGroup.add(table, uPole, canopy);
    }

    // 6. Campus Benches & Heritage Streetlamps
    const benchWood = new THREE.MeshLambertMaterial({ color: 0x854d27 });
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

    if (this.cloudGroup.visible) {
      this.cloudGroup.rotation.y = nowMs * 0.000004;
    }

    if (this.fountainRing) {
      this.fountainRing.position.y = 3.25 + Math.sin(nowMs * 0.008) * 0.25;
      this.fountainRing.scale.setScalar(1 + Math.sin(nowMs * 0.005) * 0.12);
    }
    if (this.fountainSpire) {
      this.fountainSpire.scale.y = 0.92 + Math.sin(nowMs * 0.011) * 0.14;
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
    if (this.skyDome) {
      this.skyDome.position.copy(this.camera.position);
    }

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
