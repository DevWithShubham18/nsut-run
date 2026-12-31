// Complete Real NSUT Dwarka 3D Campus Scene Builder
// Ported faithfully from amananand958123/nsut-campus-3d (campus.html) for Three.js r188
// Attributions: OpenStreetMap contributors (ODbL), Meta & WRI tree canopy (CC BY 4.0),
// Poly Haven PBR textures, Prateek Karandikar (Admin portico photo CC BY-SA 3.0), Google Maps imagery.

import * as THREE from 'three';
import {
  BARRIERS,
  CAMPUS_BAYS,
  CAMPUS_BOUNDARY_LONLAT,
  CAMPUS_LAT0,
  CAMPUS_LINKS,
  CAMPUS_LON0,
  CTX,
  D,
  FLAGS,
  GATES,
  GROUND,
  META,
  PLACE_DATA,
  RESEARCH,
  TREES_RAW,
  WALLS,
  WOODS,
} from '../map/nsutExactData.js';
import { createCampusDetailSystem } from './nsutCampusDetails.js';
import {
  InteriorLayout,
  medianRoofColour,
  roofSamplePoints,
} from './nsutInteriorLayout.js';

const SOURCES = {
  'admin-portico-photo': 'assets/tex/admin-portico-photo.jpg',
  bark: 'assets/tex/bark.jpg',
  barkN: 'assets/tex/barkN.jpg',
  brick: 'assets/tex/brick.jpg',
  brickN: 'assets/tex/brickN.jpg',
  lawn: 'assets/tex/lawn.jpg',
  lawnN: 'assets/tex/lawnN.jpg',
  road: 'assets/tex/road.jpg',
  roadN: 'assets/tex/roadN.jpg',
  sky: 'assets/tex/sky.jpg',
  stone: 'assets/tex/stone.jpg',
  stoneN: 'assets/tex/stoneN.jpg',
};

const M = Object.fromEntries(
  Object.entries(META).map(([id, meta]) => [id, { ...meta }])
);

const LON0 = CAMPUS_LON0;
const LAT0 = CAMPUS_LAT0;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 111320;
export const P = ([lo, la]) => [(lo - LON0) * KX, (la - LAT0) * KY];

const DH = {
  yes: 12,
  apartments: 12,
  university: 15,
  service: 4,
  guardhouse: 3,
  grandstand: 5,
  shed: 4,
  garages: 3,
  greenhouse: 4,
  retail: 8,
  barn: 5,
  office: 12,
  construction: 6,
};
const H = (f) => {
  const p = f.properties;
  const m = M[f.id] || {};
  return m.height || +p.height || +p['building:levels'] * 3.2 || DH[p.building] || 10;
};
const FL = (f) => (M[f.id] && M[f.id].floors) || Math.max(1, Math.round(H(f) / 3.2));
const NOTBRICK = /^(service|guardhouse|shed|garages|greenhouse|construction|grandstand|barn)$/;
const RINGS = (f) => (f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates[0]);

function inPoly(x, y, rings) {
  let c = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i];
      const b = r[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        c = !c;
      }
    }
  }
  return c;
}

function area(r) {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  }
  return Math.abs(s / 2);
}

function bbox(r) {
  const xs = r.map((p) => p[0]);
  const ys = r.map((p) => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}

function distanceToSection(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function setAttrRange(attr, count) {
  attr.clearUpdateRanges();
  if (count > 0) attr.addUpdateRange(0, count);
  attr.needsUpdate = true;
}

export function buildNsutCampusWorld({
  scene,
  renderer,
  sunLight,
  hemiLight,
  campusOffsetX,
  campusOffsetZ,
  getCameraWorldPos,
  isMobile = false,
}) {
  const S = new THREE.Group();
  S.name = 'NSUT_Exact_Campus_3D';
  S.position.set(campusOffsetX, 0, campusOffsetZ);
  scene.add(S);

  const mobile = isMobile;
  const placeData = PLACE_DATA;
  const campusBoundary = CAMPUS_BOUNDARY_LONLAT.map(P);
  const col = new THREE.Color();
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Admin Passage Geometry Params
  const adminPassage = placeData.admin;
  const adminOrigin = P(adminPassage.front);
  const adminExit = P(adminPassage.rear);
  const isAdminPassageGate = (g) => g.c[0] === adminPassage.front[0] && g.c[1] === adminPassage.front[1];
  const adminLength = Math.hypot(adminExit[0] - adminOrigin[0], adminExit[1] - adminOrigin[1]);
  const [adminDX, adminDY] = adminExit.map((v, i) => (v - adminOrigin[i]) / adminLength);
  const adminAcross = ([x, y]) => (y - adminOrigin[1]) * adminDX - (x - adminOrigin[0]) * adminDY;
  const adminAlong = ([x, y]) => (x - adminOrigin[0]) * adminDX + (y - adminOrigin[1]) * adminDY;
  const adminWorld = (x, z) => [adminOrigin[0] + z * adminDX - x * adminDY, adminOrigin[1] + z * adminDY + x * adminDX];
  const adminRearStair = adminLength - adminPassage.rearFlight;
  const adminApron = { half: 11.85, y: adminPassage.floor - 0.004, edge: [], back: -3.05 };

  function forecourtHeight(x, y) {
    if (Math.abs(x - adminOrigin[0]) > 29 || Math.abs(y - adminOrigin[1]) > 29 || !adminApron.edge.length) return 0;
    const p = [x, y];
    const u = adminAcross(p);
    const v = adminAlong(p);
    const { half, edge, back } = adminApron;
    if (Math.abs(u) > half || v > back) return 0;
    const k = ((u + half) / (2 * half)) * (edge.length - 1);
    const i = Math.min(edge.length - 2, Math.floor(k));
    return v >= edge[i] + (edge[i + 1] - edge[i]) * (k - i) ? adminApron.y : 0;
  }

  function adminSurface(x, z) {
    const a = adminPassage;
    if (z < a.stairBase || z > adminLength || Math.abs(x) > (z < 0 ? a.stairHalf : a.halfWidth)) return 0;
    const fraction = z < a.stairTop ? (z - a.stairBase) / (a.stairTop - a.stairBase) : 1;
    if (z > adminRearStair) return ((a.floor + a.rise) * (adminLength - z)) / a.rearFlight;
    return a.floor + a.rise * fraction;
  }

  function passageHeight(x, y) {
    const p = [x, y];
    return adminSurface(adminAcross(p), adminAlong(p));
  }

  function clipAdminRing(ring, side, edge, axis = adminAcross) {
    const result = [];
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1];
      const b = ring[i];
      const u = side * (axis(a) - edge);
      const v = side * (axis(b) - edge);
      if ((u < 0 && v > 0) || (u > 0 && v < 0)) {
        const t = u / (u - v);
        result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
      if (v >= 0) result.push(b);
    }
    if (result.length) result.push(result[0]);
    return result;
  }

  const adminWings = () => placeData.wings.map((g) => g.coordinates.map((r) => r.map(P)));
  const campusFootprints = (feature) =>
    feature.id === adminPassage.id ? adminWings() : [RINGS(feature).map((r) => r.map(P))];

  // Textures & PBR Materials
  const loader = new THREE.TextureLoader();
  const loaded = {};
  const baseTex = {};
  const clonesByKey = {};
  const maxAniso = Math.min(mobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy());

  function surface(key, x = 1, y = 1) {
    const id = `${key}/${x}/${y}`;
    if (loaded[id]) return loaded[id];
    let base = baseTex[key];
    if (!base) {
      const waitList = (clonesByKey[key] = []);
      base = loader.load(SOURCES[key], () => {
        for (const cl of waitList) cl.needsUpdate = true;
      });
      if (!key.endsWith('N') && key !== 'sky') base.colorSpace = THREE.SRGBColorSpace;
      base.wrapS = base.wrapT = THREE.RepeatWrapping;
      base.anisotropy = maxAniso;
      baseTex[key] = base;
    }
    if (x === 1 && y === 1) return (loaded[id] = base);
    const t = base.clone();
    t.repeat.set(x, y);
    if (base.image) t.needsUpdate = true;
    else clonesByKey[key].push(t);
    return (loaded[id] = t);
  }

  function mapped(key, x, y, gain, color = '#ffffff') {
    return {
      map: surface(key, x, y),
      normalMap: surface(key + 'N', x, y),
      normalScale: new THREE.Vector2(gain, gain),
      color,
      roughness: 0.93,
    };
  }

  function tex(w, h, draw, o = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (o.flip === false) t.flipY = false;
    if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (o.rep) t.repeat.set(...o.rep);
    return t;
  }

  function speckle(g, w, h, n, cols, s0, s1, a0 = 0.06, a1 = 0.2) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = cols[(rnd() * cols.length) | 0];
      g.globalAlpha = a0 + rnd() * (a1 - a0);
      const z = s0 + rnd() * (s1 - s0);
      g.fillRect(rnd() * w, rnd() * h, z, z);
    }
    g.globalAlpha = 1;
  }

  function brickFill(g, w, h) {
    g.fillStyle = '#a8927f';
    g.fillRect(0, 0, w, h);
    for (let y = 0, r = 0; y < h; y += 6, r++) {
      for (let x = -(r % 2) * 12; x < w; x += 24) {
        const v = rnd();
        g.fillStyle = v < 0.3 ? '#9a5a42' : v < 0.6 ? '#874832' : v < 0.85 ? '#925139' : '#7a3f2c';
        g.fillRect(x + 1, y + 1, 22, 4.6);
      }
    }
  }

  // Shaders updated cleanly for Three.js r188 (vMapUv / vNormalMapUv / opaque_fragment)
  function masonry() {
    const mat = new THREE.MeshStandardMaterial(mapped('brick', 1, 1, 0.47));
    mat.customProgramCacheKey = () => 'nsut-masonry';
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vec3 instSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 instBlock = position * instSize;
        vec2 masonryUv = vec2(abs(normal.x) > .5 ? instBlock.z : instBlock.x, abs(normal.y) > .5 ? instBlock.z : instBlock.y + instanceMatrix[3].y) / 1.32;
        #ifdef USE_MAP
          vMapUv = masonryUv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = masonryUv;
        #endif`
      );
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb = diffuseColor.rgb * vec3(.76, .65, .61) + vec3(.188, .065, .032);`
      );
    };
    return mat;
  }

  const skyYaw = { value: 0 };
  const skyU = {
    top: { value: new THREE.Color('#4a7bb3') },
    hor: { value: new THREE.Color('#ccd8e4') },
    dome: { value: surface('sky') },
    light: { value: 1.0 },
  };

  function finishFacade(mat, style) {
    const brick = surface('brick');
    const skyMap = surface('sky');
    mat.customProgramCacheKey = () => 'nsut-facade-' + style;
    mat.onBeforeCompile = (s) => {
      s.uniforms.clayPhoto = { value: brick };
      s.uniforms.glassSky = { value: skyMap };
      s.uniforms.isBrick = { value: style === 'plaster' || style === 'smart' ? 0 : 1 };
      s.uniforms.skyAngle = skyYaw;
      s.uniforms.skyLight = skyU.light;
      if (renderer.capabilities.isWebGL2) {
        s.fragmentShader = '#define BAY_GRADIENTS\n' + s.fragmentShader;
      }
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#ifdef BAY_GRADIENTS
          vec3 glassMask = textureGrad(emissiveMap, roomUv, dFdx(vMapUv), dFdy(vMapUv)).rgb;
        #else
          vec3 glassMask = texture2D(emissiveMap, vMapUv).rgb;
        #endif
        float occupancy = smoothstep(.48, .60, variation);
        float power = mix(.33, occupancy * (.66 + .31 * roomSeed), fade);
        totalEmissiveRadiance *= glassMask * power * mix(vec3(1., .88, .78), vec3(.94, 1.08, 1.35), roomSeed);`
      );
      s.fragmentShader =
        'uniform sampler2D clayPhoto,glassSky;uniform float isBrick,skyAngle,skyLight;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `vec2 bay = floor(vMapUv * 4.);
          float variation = fract(sin(dot(bay, vec2(27.143, 51.97))) * 4879.38);
          float roomSeed = fract(sin(dot(bay + 3., vec2(72.547, 19.33))) * 3617.74);
          float fade = 1. - smoothstep(.16, .40, length(fwidth(vMapUv)) * 4.);
          vec2 roomUv = vec2((floor(roomSeed * 4.) + fract(vMapUv.x * 4.)) * .25, vMapUv.y);
          #ifdef BAY_GRADIENTS
            diffuseColor *= textureGrad(map, roomUv, dFdx(vMapUv), dFdy(vMapUv));
          #else
            diffuseColor *= texture2D(map, vMapUv);
          #endif
          vec3 a = diffuseColor.rgb;
          float clay = isBrick * smoothstep(.033, .086, a.r - a.g) * (1. - smoothstep(.34, .5, a.g));
          vec3 brickSample = texture2D(clayPhoto, vMapUv * vec2(11., -12.)).rgb;
          diffuseColor.rgb = mix(a, a * .51 + brickSample * vec3(.74, .64, .56) + vec3(.071, .019, .007), clay * .94);
          float pane = smoothstep(.005, .042, a.b - a.r);
          vec3 dir = inverseTransformDirection(reflect(-normalize(vViewPosition), normalize(vNormal)), viewMatrix);
          vec3 refl = texture2D(glassSky, vec2(1. - (atan(dir.z, dir.x) + skyAngle) / 6.283185 + .5, .5 + asin(clamp(dir.y, -1., 1.)) / 3.141593)).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, a * (.50 + fade * (variation - .5) * .34) + refl * refl * vec3(.118, .16, .19) * skyLight, pane);
          diffuseColor.rgb *= .72 + .28 * smoothstep(0., 1.1, -(viewMatrix[1].x * vViewPosition.x + viewMatrix[1].y * vViewPosition.y + viewMatrix[1].z * vViewPosition.z) + cameraPosition.y);`
        );
    };
    return mat;
  }

  function facade(style) {
    const size = 1024;
    const smart = style === 'smart';
    const brick = style !== 'plaster' && !smart;
    const residence = style === 'residence';
    const hostel = style === 'hostel' || residence;
    const academic = style === 'strip';
    const warm = Array.from({ length: 16 }, () => rnd() < 0.43);
    const trim = residence ? '#a59f87' : brick ? '#bbb5a0' : '#e0dbcb';

    function draw(ctx, lights) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);
      if (!lights) {
        if (brick) brickFill(ctx, size, size);
        else {
          ctx.fillStyle = smart ? '#d6d7ca' : '#d1c5af';
          ctx.fillRect(0, 0, size, size);
          speckle(ctx, size, size, 9000, ['#aa9f90', '#ece0cf', '#ac9682'], 1, 4);
        }
      }
      for (let f = 0; f < 4; f++) {
        const base = f * 256;
        if (!lights) {
          ctx.fillStyle = brick ? '#475b51' : smart ? '#b2b4a5' : '#b3a48d';
          ctx.fillRect(0, base + 9, size, brick ? 11 : 8);
          ctx.fillStyle = 'rgba(52,32,27,.24)';
          ctx.fillRect(0, base + 20, size, 3);
        }
        for (let b = 0; b < 4; b++) {
          const id = f * 4 + b;
          const width = academic ? 166 : residence ? 134 : hostel ? 86 : 119;
          const height = academic ? 90 : residence ? 94 : hostel ? 105 : 112;
          const x = b * 256 + (256 - width) * 0.5;
          const y = base + (academic ? 93 : hostel ? 88 : 78);
          const panels = academic ? 4 : residence ? 3 : hostel ? 2 : 3;
          if (!lights) {
            ctx.fillStyle = '#5e4437';
            ctx.fillRect(x - 7, y - 8, width + 14, height + 15);
            ctx.fillStyle = trim;
            ctx.fillRect(x - 3, y - 3, width + 6, height + 6);
            ctx.fillStyle = hostel ? '#ccbea6' : '#96614c';
            ctx.fillRect(x - 12, y - 17, width + 24, 10);
            const drip = ctx.createLinearGradient(0, y + height + 8, 0, y + height + 35);
            drip.addColorStop(0, 'rgba(20,13,10,.38)');
            drip.addColorStop(1, 'rgba(35,17,14,0)');
            ctx.fillStyle = drip;
            ctx.fillRect(x - 6, y + height + 8, width + 15, 27);
            ctx.fillStyle = '#c9b99e';
            ctx.fillRect(x - 7, y + height + 4, width + 16, 6);
          }
          for (let j = 0; j < panels; j++) {
            const a = x + (j * width) / panels;
            const w = width / panels;
            const g = ctx.createLinearGradient(0, y, 0, y + height);
            const blind = (id * 3 + j * 7) % 11;
            if (lights) {
              g.addColorStop(0, warm[id] ? '#ffdaa1' : '#fff1cb');
              g.addColorStop(1, '#967a5d');
            } else {
              g.addColorStop(0, '#4f6264');
              g.addColorStop(0.18, '#697677');
              g.addColorStop(0.61, '#394549');
              g.addColorStop(1, '#293638');
            }
            ctx.fillStyle = g;
            ctx.fillRect(a, y, w + 0.25, height);
            if (blind < 3) {
              const bh = (0.31 + 0.16 * blind) * height;
              ctx.fillStyle = lights ? '#705a3a' : '#818889';
              ctx.fillRect(a, y, w, bh);
              ctx.fillStyle = lights ? '#242015' : '#394643';
              ctx.fillRect(a, y + bh - 2, w, 2);
            } else if (blind === 4) {
              ctx.fillStyle = lights ? '#463525' : '#242e2d';
              ctx.fillRect(a, y + height * 0.29, w, height * 0.71);
              ctx.fillStyle = lights ? '#181912' : '#514f48';
              ctx.fillRect(a + 3, y + height * 0.29, 3, height * 0.71);
            }
            ctx.fillStyle = lights ? '#000' : trim;
            ctx.fillRect(a, y, 2.7, height);
            ctx.fillStyle = lights ? '#000' : '#303933';
            ctx.fillRect(a + 2.7, y, 1.6, height);
          }
          ctx.fillStyle = lights ? '#000' : trim;
          ctx.fillRect(x, y + height * 0.283, width, 3);
          ctx.fillStyle = lights ? '#000' : '#3b3e38';
          ctx.fillRect(x, y + height * 0.283 + 3, width, 1.7);
          if (residence) {
            ctx.fillStyle = lights ? '#000' : '#46504a';
            for (let j = 1; j < 10; j++) ctx.fillRect(x + (j * width) / 10, y + 4, 1.45, height - 8);
            ctx.fillRect(x, y + height * 0.62, width, 1.4);
          }
          if (!lights) {
            const shade = ctx.createLinearGradient(0, y - 6, 0, y + 42);
            shade.addColorStop(0, 'rgba(23,16,10,.67)');
            shade.addColorStop(1, 'rgba(35,22,14,0)');
            ctx.fillStyle = shade;
            ctx.fillRect(x - 6, y - 7, width + 13, 49);
          }
        }
      }
    }
    return [tex(size, size, (g) => draw(g, false), { flip: false }), tex(size, size, (g) => draw(g, true), { flip: false })];
  }

  const FAC = Object.fromEntries(['punched', 'strip', 'hostel', 'plaster'].map((s) => [s, facade(s)]));
  {
    const previous = seed;
    FAC.smart = facade('smart');
    seed = previous;
    FAC.residence = facade('residence');
    seed = previous;
  }

  const styleOf = (f) => {
    if (f.id === 952148764 || f.id === 952398107) return 'smart';
    if ([12824485, 12824487, 12824488].includes(f.id)) return 'residence';
    const p = f.properties;
    const n = M[f.id]?.name ?? p.name ?? '';
    if (NOTBRICK.test(p.building)) return 'plaster';
    if (/hostel/i.test(n) || p.building === 'apartments') return 'hostel';
    if (/^Block [456]$|Connecting|Smart Class|Fashion|Training|Design|Lecture/i.test(n)) return 'strip';
    return 'punched';
  };

  const roofTex = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#9d978c';
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, 14000, ['#7d776d', '#b8b2a6', '#8a8478'], 1, 5);
    for (let i = 0; i < 10; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 20 + rnd() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(60,55,45,.22)');
      gr.addColorStop(1, 'rgba(60,55,45,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = 'rgba(0,0,0,.12)';
    for (let i = 0; i < w; i += 128) {
      g.fillRect(i, 0, 2, h);
      g.fillRect(0, i, w, 2);
    }
  });
  const brickTex = tex(256, 256, brickFill, { rep: [2, 2] });
  const leafTex = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#2f5222';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = rnd();
      g.fillStyle = v < 0.3 ? '#5d8a3a' : v < 0.6 ? '#44702c' : v < 0.85 ? '#2a4a1d' : '#7a9c48';
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 4, 1.2 + rnd() * 2.5, rnd() * 3, 0, 7);
      g.fill();
    }
  });
  const detailTex = tex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 20000, ['#5a5a5a', '#a8a8a8', '#707070', '#909090'], 1, 3, 0.3, 0.8);
    },
    { srgb: false }
  );

  // Sky Dome matching cloud panorama & horizon lighting
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(2600, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: skyU,
      vertexShader: `varying vec2 coord; varying float h;
      void main() {
        coord = uv;
        h = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
      fragmentShader: `uniform vec3 top, hor; uniform float light; uniform sampler2D dome; varying vec2 coord; varying float h;
      void main() {
        vec3 gradient = mix(hor, top, pow(clamp(h, 0., 1.), .55));
        vec3 clouds = texture2D(dome, coord).rgb;
        gl_FragColor = vec4(mix(gradient, clouds, smoothstep(.0, .23, h) * light * .85), 1.);
      }`,
    })
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // Ground satellite imagery + procedural walking-scale soil/turf + contact shadows
  const Z = mobile ? 17 : 18;
  const N = 2 ** Z;
  const tx = (lo) => ((lo + 180) / 360) * N;
  const ty = (la) => {
    const s = Math.sin((la * Math.PI) / 180);
    return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N;
  };
  const lo2 = (x) => (x / N) * 360 - 180;
  const la2 = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI;
  const X0 = Math.floor(tx(77.03));
  const X1 = Math.floor(tx(77.046));
  const Y0 = Math.floor(ty(28.619));
  const Y1 = Math.floor(ty(28.603));
  const cv = document.createElement('canvas');
  cv.width = (X1 - X0 + 1) * 256;
  cv.height = (Y1 - Y0 + 1) * 256;
  const g2 = cv.getContext('2d', { willReadFrequently: true });
  const loadedTiles = new Set();
  const satTex = new THREE.CanvasTexture(cv);
  satTex.colorSpace = THREE.SRGBColorSpace;
  satTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const [gx0, gy1] = P([lo2(X0), la2(Y1 + 1)]);
  const [gx1, gy0] = P([lo2(X1 + 1), la2(Y0)]);

  // Ribbon builder for roads, paths, margins, track markings
  function ribbons(lines, y, proj) {
    const pos = [];
    const uv = [];
    const idx = [];
    for (const [line, width] of lines) {
      const points = proj ? line : line.map(P);
      const half = width / 2;
      let length = 0;
      let last = null;
      function add(p, dx, dy, u, v) {
        const height = typeof y === 'function' ? y(p, dx, dy) : y;
        const k = pos.length / 3;
        pos.push(p[0] + dx, height, -p[1] - dy);
        uv.push(u, v / 3);
        return k;
      }
      const tri = (a, b, c) => idx.push(a, b, c);
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1];
        const b = points[j];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const d = Math.hypot(dx, dy);
        if (d < 1e-5) continue;
        const heading = Math.atan2(dy, dx);
        const x = (-dy * half) / d;
        const n = (dx * half) / d;
        if (last !== null) {
          const diff = Math.atan2(Math.sin(heading - last), Math.cos(heading - last));
          if (Math.abs(diff) > 0.0002) {
            const side = diff > 0 ? -1 : 1;
            const mid = add(a, 0, 0, 0.5, length);
            const steps = Math.ceil(Math.abs(diff) * 4);
            let prior = -1;
            for (let k = 0; k <= steps; k++) {
              const t = last + (diff * k) / steps;
              const pt = add(a, -Math.sin(t) * half * side, Math.cos(t) * half * side, (1 - side) / 2, length);
              if (k) diff > 0 ? tri(mid, prior, pt) : tri(mid, pt, prior);
              prior = pt;
            }
          }
        }
        const pieces = typeof y === 'function' ? Math.ceil(d / 0.4) : 1;
        for (let i = 0; i <= pieces; i++) {
          const p = [a[0] + (dx * i) / pieces, a[1] + (dy * i) / pieces];
          const s = length + (d * i) / pieces;
          const k = add(p, x, n, 0, s);
          add(p, -x, -n, 1, s);
          if (i) {
            tri(k - 2, k - 1, k);
            tri(k - 1, k + 1, k);
          }
        }
        last = heading;
        length += d;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function isPromenade(coords) {
    const p = coords.map(P);
    return (
      p.length >= 2 &&
      Math.abs(p[0][0] - p.at(-1)[0]) > 30 &&
      p.every(([x, y]) => x > -75 && x < 89 && Math.abs(y - 0.29 * x + 106.7) < 2)
    );
  }

  // Spatial instanced batching & distance LOD culling
  const fixedInstances = [];
  function spatialBatch(mesh, detailRange = Infinity, distantShape = null, span = 38) {
    if (mesh.count < 32 && !distantShape) return mesh;
    const cells = new Map();
    const stride = 16;
    const geometry = mesh.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const unit = geometry.boundingSphere;
    const mat = new THREE.Matrix4();
    const tmp = new THREE.Sphere();
    const input = mesh.instanceMatrix.array;
    const colors = mesh.instanceColor?.array;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, mat);
      tmp.copy(unit).applyMatrix4(mat);
      const { x, z } = tmp.center;
      const key = `${Math.floor(x / span)},${Math.floor(z / span)}`;
      let item = cells.get(key);
      if (!item) {
        item = { ids: [], bounds: new THREE.Box3() };
        cells.set(key, item);
      }
      item.ids.push(i);
      const c = tmp.center;
      const r = tmp.radius;
      const b = item.bounds;
      b.min.x = Math.min(b.min.x, c.x - r);
      b.min.y = Math.min(b.min.y, c.y - r);
      b.min.z = Math.min(b.min.z, c.z - r);
      b.max.x = Math.max(b.max.x, c.x + r);
      b.max.y = Math.max(b.max.y, c.y + r);
      b.max.z = Math.max(b.max.z, c.z + r);
    }
    const chunks = [];
    for (const item of cells.values()) {
      const count = item.ids.length;
      const packed = new Float32Array(count * stride);
      const tints = colors && new Float32Array(count * 3);
      for (let j = 0; j < count; j++) {
        const i = item.ids[j];
        packed.set(input.subarray(i * stride, (i + 1) * stride), j * stride);
        if (colors) tints.set(colors.subarray(i * 3, i * 3 + 3), j * 3);
      }
      const bounds = item.bounds.getBoundingSphere(new THREE.Sphere());
      bounds.radius += 1.75;
      chunks.push({ packed, tints, count, bounds, level: -1 });
    }
    const far = distantShape ? new THREE.InstancedMesh(distantShape, mesh.material, mesh.count) : null;
    if (far) {
      if (colors) far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3);
      far.receiveShadow = mesh.receiveShadow;
      far.castShadow = mesh.castShadow;
      S.add(far);
    }
    for (const group of [mesh, far]) {
      if (group) {
        group.frustumCulled = false;
        group.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        group.instanceColor?.setUsage(THREE.DynamicDrawUsage);
      }
    }
    fixedInstances.push({ mesh, far, chunks, detailRange });
    return mesh;
  }

  const batchFrustum = new THREE.Frustum();
  const batchProjection = new THREE.Matrix4();
  const previousView = new THREE.Vector3(2e5, 0, 0);
  const previousAngle = new THREE.Quaternion();
  let previousZoom = 0;

  // OSM surface materials
  const surfacePolys = [];
  const surfaceGrid = new Map();
  const laneGrid = new Map();
  const flat = (rings, y, type = false) => {
    const s = new THREE.Shape(rings[0].map((c) => new THREE.Vector2(...P(c))));
    for (const h of rings.slice(1)) s.holes.push(new THREE.Path(h.map((c) => new THREE.Vector2(...P(c)))));
    const geo = new THREE.ShapeGeometry(s);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, 0);
    if (type) surfacePolys.push({ rings: rings.map((r) => r.map(P)), y, b: bbox(rings[0].map(P)) });
    return geo;
  };

  const grassM = new THREE.MeshStandardMaterial(mapped('lawn', 0.16, 0.16, 0.43, '#b8db9d'));
  const pitchM = new THREE.MeshStandardMaterial(mapped('lawn', 0.1, 0.1, 0.2, '#c6ef9c'));
  const parkM = new THREE.MeshStandardMaterial(mapped('road', 0.23, 0.23, 0.35));
  const waterM = new THREE.MeshStandardMaterial({ color: '#398897', roughness: 0.19, metalness: 0.08 });
  const basinM = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 });
  const roadM = new THREE.MeshStandardMaterial(mapped('road', 1.6, 0.8, 0.48, '#e2dcd5'));
  const paveM = new THREE.MeshStandardMaterial(mapped('stone', 1, 1, 0.42));

  for (const mat of [paveM, roadM]) {
    const isPaved = mat === paveM;
    mat.customProgramCacheKey = () => (isPaved ? 'nsut-pave' : 'nsut-road');
    mat.onBeforeCompile = (s) => {
      s.uniforms.paved = { value: isPaved ? 1 : 0 };
      s.fragmentShader =
        'uniform float paved;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float edge = min(vMapUv.x, 1. + .6 * (1. - paved) - vMapUv.x);
          if (paved > .5) {
            vec2 tiles = vMapUv * vec2(5., 7.);
            tiles.x += mod(floor(tiles.y), 2.) * .5;
            vec2 tileEdge = .5 - abs(fract(tiles) - .5);
            vec2 antialias = max(fwidth(tiles), vec2(.001));
            vec2 joint = smoothstep(vec2(.016), vec2(.016) + antialias, tileEdge);
            float seams = mix(1., joint.x * joint.y, 1. - smoothstep(.08, .38, max(antialias.x, antialias.y)));
            float wear = fract(sin(dot(floor(tiles), vec2(27.13, 57.59))) * 4375.34);
            float detail = mix(.91 + .10 * wear, 1., smoothstep(.08, .38, max(antialias.x, antialias.y)));
            diffuseColor.rgb *= vec3(2.27, 2.28, 2.24) * mix(.75, 1., seams) * detail;
            float border = 1. - smoothstep(.023, .036, abs(edge - .092));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.68, .43, .34), border);
          } else {
            float dust = 1. - smoothstep(.008, .146, edge);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .25, .17), dust * .32);
            if (edge < .032) diffuseColor.rgb += vec3(.106);
          }`
        );
    };
  }

  const turf = tex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#909090';
      g.fillRect(0, 0, w, h);
      for (const radius of [76, 39, 16, 6]) {
        for (let i = 0; i < Math.round(500000 / (radius * radius)); i++) {
          const px = rnd() * w;
          const py = rnd() * h;
          const color = rnd() < 0.48 ? '#e5e5e5' : '#242424';
          for (const x of [px - w, px, px + w]) {
            for (const y of [py - h, py, py + h]) {
              if (x < -radius || x > w + radius || y < -radius || y > h + radius) continue;
              const grad = g.createRadialGradient(x, y, 0, x, y, radius);
              grad.addColorStop(0, color + '99');
              grad.addColorStop(1, color + '00');
              g.fillStyle = grad;
              g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
            }
          }
        }
      }
    },
    { srgb: false }
  );

  for (const material of [grassM, pitchM]) {
    material.customProgramCacheKey = () => 'nsut-turf-lawn';
    material.onBeforeCompile = (shader) => {
      shader.uniforms.turf = { value: turf };
      shader.vertexShader =
        'varying vec2 lawn;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlawn = transformed.xz;');
      shader.fragmentShader =
        'varying vec2 lawn; uniform sampler2D turf;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float patchiness = texture2D(turf, lawn / 119.).r * .67 + texture2D(turf, lawn / 17.).r * .33;
          vec3 turfColor = diffuseColor.rgb * vec3(.64, .86, .66);
          turfColor = mix(turfColor, vec3(.072, .145, .038), .26);
          diffuseColor.rgb = turfColor * (.78 + .53 * patchiness);
          vec2 p = lawn - vec2(6.78, 104.85);
          vec2 local = vec2(.9595 * p.x - .2817 * p.y, .2817 * p.x + .9595 * p.y);
          vec2 square = abs(local);
          float court = 1. - smoothstep(21., 23., square.y);
          court *= 1. - smoothstep(58., 62., square.x);
          court *= smoothstep(2.4, 3.1, min(square.x, square.y)) * smoothstep(10.35, 11.25, length(local));
          vec2 tile = local / 1.73;
          vec2 pixel = max(fwidth(tile), vec2(.00001));
          vec2 inside = 1. - smoothstep(vec2(.151) - pixel * .5, vec2(.151) + pixel * .5, abs(fract(tile) - .5));
          float mark = inside.x * inside.y * court * (1. - smoothstep(.19, .82, max(pixel.x, pixel.y)));
          float wear = fract(sin(dot(floor(tile), vec2(11.2, 93.7))) * 35761.);
          vec2 within = abs(fract(tile) - .5);
          float chip = min(1., .69 + 1.15 * texture2D(turf, lawn * .77).g);
          float edge = (1. - smoothstep(.105, .155, max(within.x, within.y))) * chip;
          vec3 stone = mix(vec3(.172, .076, .035), vec3(.334, .204, .105), wear);
          stone *= .65 + .47 * texture2D(turf, tile * .53).r + .21 * patchiness;
          diffuseColor.rgb = mix(diffuseColor.rgb, stone * (.61 + edge * .38), mark * (.68 + .36 * patchiness));`
        );
    };
  }

  // Forward-declared contact shadow texture populated after obstacles/trees
  const groundContact = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  groundContact.needsUpdate = true;
  let actualGroundContactTex = groundContact;

  const groundOffsetUniform = { value: new THREE.Vector2(campusOffsetX, campusOffsetZ) };
  const groundContactUniform = { value: actualGroundContactTex };
  const mapModeUniform = { value: 0 }; // 0=sat, 1=hybrid, 2=street

  const groundM = new THREE.MeshStandardMaterial({ map: satTex, roughness: 1 });
  groundM.customProgramCacheKey = () => 'nsut-sat-ground';
  groundM.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      detail: { value: detailTex },
      cover: { value: turf },
      greens: { value: grassM.map },
      groundContact: groundContactUniform,
      uCampusOffset: groundOffsetUniform,
      uMapMode: mapModeUniform,
    });
    shader.vertexShader =
      'uniform vec2 uCampusOffset;\nvarying vec2 vWp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xz - uCampusOffset;'
      );
    shader.fragmentShader =
      'uniform sampler2D detail, cover, greens, groundContact; uniform float uMapMode;\nvarying vec2 vWp;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float localCover = texture2D(cover, vWp / 124.).r * .62 + texture2D(cover, vWp / 22.).r * .38;
        float grit = texture2D(detail, vWp * .53).r - .5;
        float contact = texture2D(groundContact, vMapUv).r;
        vec3 field = texture2D(greens, vWp * .153).rgb;
        float leaves = smoothstep(.40, .68, localCover + grit * .29 + .07 * field.g - .17 * (1. - contact));
        vec3 dry = vec3(.107, .076, .047) + field * vec3(.28, .16, .12);
        vec3 green = vec3(.036, .057, .017) + field * vec3(.26, .49, .16);
        vec3 soil = mix(dry, green, leaves) * (.62 + localCover * .75 + grit * .55);
        float closeUp = 1. - smoothstep(20., 87., length(vViewPosition));
        float imagery = diffuseColor.a;
        vec3 groundImage = diffuseColor.rgb / max(.01, imagery);
        if (uMapMode > 1.5) {
          diffuseColor.rgb = mix(vec3(.88), groundImage, imagery) * mix(1., contact, .35);
        } else {
          diffuseColor.rgb = mix(soil, groundImage * (1. + grit * .68), imagery * (1. - .37 * closeUp)) * contact;
        }
        diffuseColor.a = 1.;`
      );
  };

  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(gx1 - gx0, gy0 - gy1), groundM);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set((gx0 + gx1) / 2, 0, -(gy0 + gy1) / 2);
  groundMesh.receiveShadow = true;
  S.add(groundMesh);

  // Surrounding terrain apron so horizon never drops into void
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#394f31', roughness: 1 });
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), skirtMat);
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.set(0, -0.09, 0);
  skirt.receiveShadow = true;
  S.add(skirt);

  // Extruded Building Helpers
  function shape(rings, project = P) {
    const points = (ring) => ring.map((c) => new THREE.Vector2(...project(c)));
    const s = new THREE.Shape(points(rings[0]));
    for (const ring of rings.slice(1)) {
      const hole = points(ring);
      if (THREE.ShapeUtils.isClockWise(hole)) hole.reverse();
      s.holes.push(new THREE.Path(hole));
    }
    return s;
  }

  function extrudeRaw(rings, h, mats, project = P, add = true) {
    const geo = new THREE.ExtrudeGeometry(shape(rings, project), { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mats);
    m.castShadow = m.receiveShadow = true;
    if (add) S.add(m);
    return m;
  }

  function building(rings, h, fh, mats, base = 0, project = P, add = true) {
    const m = extrudeRaw(rings, h, mats, project, add);
    const uv = m.geometry.attributes.uv;
    const [cap, side] = m.geometry.groups;
    for (let i = cap.start; i < cap.start + cap.count; i++) uv.setXY(i, uv.getX(i) / 12, uv.getY(i) / 12);
    for (let i = side.start; i < side.start + side.count; i++) uv.setY(i, (uv.getY(i) - base - 1) / (4 * fh));
    const pos = m.geometry.attributes.position;
    for (let i = side.start; i + 5 < side.start + side.count; i += 6) {
      const x0 = pos.getX(i);
      const z0 = pos.getZ(i);
      let x1 = x0;
      let z1 = z0;
      for (let j = 1; j < 6; j++) {
        const x = pos.getX(i + j);
        const z = pos.getZ(i + j);
        if (Math.hypot(x - x0, z - z0) > 1e-3) {
          x1 = x;
          z1 = z;
          break;
        }
      }
      const L = Math.hypot(x1 - x0, z1 - z0) || 1;
      const n = Math.round(L / 3.6);
      for (let j = 0; j < 6; j++) {
        const d = Math.hypot(pos.getX(i + j) - x0, pos.getZ(i + j) - z0) / L;
        uv.setX(i + j, n ? (d * n) / 4 : d * 0.04);
      }
    }
    if (base) m.geometry.translate(0, base, 0);
    return m;
  }

  const wallOf = (s) =>
    finishFacade(
      new THREE.MeshStandardMaterial({
        map: FAC[s][0],
        emissiveMap: FAC[s][1],
        emissive: '#ffcf7a',
        emissiveIntensity: 0,
        roughness: s === 'plaster' ? 0.92 : 0.9,
      }),
      s
    );
  const plasWall = () => wallOf('plaster');
  const roofM = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 });
  const winMats = [];

  // Runtime state collections
  const obstacles = [];
  const restSpots = [];
  const doorAprons = [];
  const canopies = [];
  const elevatedWalks = [];
  const stairZones = [];
  const cartBarriers = [];
  let designSlope = null;
  let cafeApronHeight = () => 0;

  function bridgeSurface(x, y, currentFoot = 0) {
    let best = null;
    let bestDiff = Infinity;
    for (const s of elevatedWalks) {
      const dx = s.b[0] - s.a[0];
      const dy = s.b[1] - s.a[1];
      const L = Math.hypot(dx, dy) || 1;
      const proj = ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / L;
      const t = Math.max(0, Math.min(1, proj / L));
      const d = Math.hypot(x - s.a[0] - t * dx, y - s.a[1] - t * dy);
      if (d > s.half) continue;
      let h = s.y0;
      if (s.y0 !== s.y1) {
        const pad = 1.25;
        const u =
          s.y1 > s.y0 ? Math.min(1, Math.max(0, proj / (L - pad))) : Math.min(1, Math.max(0, (proj - pad) / (L - pad)));
        h = s.y0 + u * (s.y1 - s.y0);
      }
      const diff = Math.abs(h - currentFoot);
      if (diff <= 0.42 && diff < bestDiff) {
        bestDiff = diff;
        best = h;
      }
    }
    return best;
  }

  // GROUND features: grass, pitches, running track, parking, water, roads, paths
  const hardCourt = new THREE.MeshStandardMaterial({ color: '#5b867f', roughness: 0.86 });
  const clayCourt = new THREE.MeshStandardMaterial({ color: '#ab674e', roughness: 0.94 });
  const roads = [];
  const paths = [];
  const bridges = [];
  const roadBridges = [];
  const stairways = [];
  const lawnMeshes = [];

  for (const f of GROUND.features) {
    const k = f.properties.k;
    const p = f.properties;
    const g = f.geometry;
    let m;
    if (g.type === 'LineString') {
      if (p.highway === 'steps') {
        for (let i = 1; i < g.coordinates.length; i++) stairZones.push([P(g.coordinates[i - 1]), P(g.coordinates[i])]);
      }
      if (p.bridge && k === 'path') {
        bridges.push([g.coordinates, p]);
        continue;
      }
      if (p.bridge && k === 'road') roadBridges.push([g.coordinates, p.w]);
      if (p.highway === 'steps') stairways.push([g.coordinates, p]);
      (k === 'road' ? roads : paths).push([g.coordinates, k === 'road' ? p.w : isPromenade(g.coordinates) ? 3.2 : 2.4]);
      continue;
    }
    if (k === 'grass') {
      m = new THREE.Mesh(flat(g.coordinates, 0.03, true), grassM);
      lawnMeshes.push(m);
    } else if (k === 'pitch') {
      m = new THREE.Mesh(
        flat(g.coordinates, 0.04, true),
        f.properties.sport === 'tennis' ? hardCourt : f.properties.sport === 'basketball' ? clayCourt : pitchM
      );
      lawnMeshes.push(m);
    } else if (k === 'track') {
      m = new THREE.Mesh(flat(g.coordinates, 0.049, true), clayCourt);
      lawnMeshes.push(m);
      const rings = g.coordinates.map((r) => r.map(P));
      const inner = rings[1].slice(0, -1);
      const [cx, cy] = inner.reduce(([x, y], [a, b]) => [x + a / inner.length, y + b / inner.length], [0, 0]);
      const boundaryAt = (ring, dx, dy) => {
        let best = Infinity;
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i - 1];
          const b = ring[i];
          const ax = a[0] - cx;
          const ay = a[1] - cy;
          const sx = b[0] - a[0];
          const sy = b[1] - a[1];
          const det = sx * dy - sy * dx;
          if (Math.abs(det) < 1e-7) continue;
          const t = (ay * dx - ax * dy) / det;
          const d = (ax + t * sx) * dx + (ay + t * sy) * dy;
          if (t >= 0 && t <= 1 && d > 0) best = Math.min(best, d);
        }
        return best;
      };
      const lanesArr = Array.from({ length: 7 }, () => []);
      for (let i = 0; i <= 144; i++) {
        const angle = (i / 144) * Math.PI * 2;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const a = boundaryAt(rings[1], dx, dy);
        const b = boundaryAt(rings[0], dx, dy);
        if (!Number.isFinite(a + b) || a >= b) continue;
        lanesArr.forEach((line, j) => {
          const d = a + ((b - a) * (j + 1)) / 8;
          line.push([cx + dx * d, cy + dy * d]);
        });
      }
      const markings = new THREE.Mesh(
        ribbons(lanesArr.map((line) => [line, 0.053]), 0.052, true),
        new THREE.MeshStandardMaterial({ color: '#e6ddc4', roughness: 0.92 })
      );
      markings.receiveShadow = true;
      S.add(markings);
      lawnMeshes.push(markings);
    } else if (k === 'parking') {
      m = new THREE.Mesh(flat(g.coordinates, 0.045, true), parkM);
    } else if (k === 'water') {
      const b = extrudeRaw(g.coordinates, 0.5, basinM);
      b.material = [waterM, basinM];
      b.geometry.translate(0, -0.15, 0);
      continue;
    }
    if (m) {
      m.receiveShadow = true;
      S.add(m);
    }
  }

  // Pedestrian bridges, barriers & stairways
  {
    const deckM = new THREE.MeshStandardMaterial(mapped('stone', 1, 1, 0.3, '#d7d1c3'));
    const railM = new THREE.MeshStandardMaterial({ color: '#234840', roughness: 0.45, metalness: 0.55 });
    const pierM = new THREE.MeshStandardMaterial({ color: '#cfc8b8', roughness: 0.88 });
    const stepM = new THREE.MeshStandardMaterial({ color: '#b5aba0', roughness: 0.85 });
    const BRIDGE_Y = 5.2;
    const addPart = (geo, mat, x, y, z, ry = 0, rx = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0, 'YXZ');
      m.castShadow = m.receiveShadow = true;
      S.add(m);
      return m;
    };
    for (const [coords, p] of bridges) {
      const pts = coords.map(P);
      const steps = p.highway === 'steps';
      const yStart = steps ? (p.incline === 'up' ? 0.081 : BRIDGE_Y) : BRIDGE_Y;
      const yEnd = steps ? (p.incline === 'up' ? BRIDGE_Y : 0.081) : BRIDGE_Y;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const L = Math.hypot(dx, dy);
        if (L < 0.2) continue;
        const ux = dx / L;
        const uy = dy / L;
        const ang = Math.atan2(dx, -dy);
        const w = 2.5;
        const half = w / 2;
        elevatedWalks.push({ a, b, half: half + 0.15, y0: yStart, y1: yEnd });
        if (steps) {
          const pad = 1.25;
          const s0 = yStart < yEnd ? a : [a[0] + ux * pad, a[1] + uy * pad];
          const s1 = yStart < yEnd ? [b[0] - ux * pad, b[1] - uy * pad] : b;
          const sdx = s1[0] - s0[0];
          const sdy = s1[1] - s0[1];
          const sL = Math.hypot(sdx, sdy);
          const cx = (s0[0] + s1[0]) / 2;
          const cy = (s0[1] + s1[1]) / 2;
          const slope = Math.atan2(yEnd - yStart, sL);
          const span = Math.hypot(sL, yEnd - yStart);
          addPart(new THREE.BoxGeometry(w, 0.24, span), deckM, cx, (yStart + yEnd) / 2 - 0.18, -cy, ang, -slope);
          const nSteps = Math.max(8, Math.round(sL / 0.5));
          for (let s = 0; s < nSteps; s++) {
            const t = (s + 0.5) / nSteps;
            const sx = s0[0] + sdx * t;
            const sy = s0[1] + sdy * t;
            const sh = yStart + (yEnd - yStart) * t;
            addPart(new THREE.BoxGeometry(w - 0.16, 0.14, sL / nSteps + 0.04), stepM, sx, sh - 0.06, -sy, ang);
          }
          for (const side of [-1, 1]) {
            const ox = -uy * side * (half - 0.07);
            const oy = ux * side * (half - 0.07);
            addPart(new THREE.BoxGeometry(0.06, 0.06, span), railM, cx + ox, (yStart + yEnd) / 2 + 0.95, -(cy + oy), ang, -slope);
            addPart(new THREE.BoxGeometry(0.045, 0.045, span), railM, cx + ox, (yStart + yEnd) / 2 + 0.55, -(cy + oy), ang, -slope);
            for (let k = 0; k <= 4; k++) {
              const t = k / 4;
              addPart(new THREE.BoxGeometry(0.055, 0.95, 0.055), railM, s0[0] + sdx * t + ox, yStart + (yEnd - yStart) * t + 0.47, -(s0[1] + sdy * t + oy), ang);
            }
          }
        } else {
          const cx = (a[0] + b[0]) / 2;
          const cy = (a[1] + b[1]) / 2;
          addPart(new THREE.BoxGeometry(w, 0.28, L + w), deckM, cx, BRIDGE_Y - 0.14, -cy, ang);
          for (const side of [-1, 1]) {
            const ox = -uy * side * (half - 0.08);
            const oy = ux * side * (half - 0.08);
            addPart(new THREE.BoxGeometry(0.16, 0.24, L + w), pierM, cx + ox, BRIDGE_Y + 0.12, -(cy + oy), ang);
            addPart(new THREE.BoxGeometry(0.06, 0.06, L + w), railM, cx + ox, BRIDGE_Y + 1.02, -(cy + oy), ang);
            addPart(new THREE.BoxGeometry(0.045, 0.045, L + w), railM, cx + ox, BRIDGE_Y + 0.58, -(cy + oy), ang);
            const posts = Math.max(4, Math.round(L / 2.6));
            for (let k = 0; k <= posts; k++) {
              const t = k / posts;
              addPart(new THREE.BoxGeometry(0.06, 1.02, 0.06), railM, a[0] + dx * t + ox, BRIDGE_Y + 0.51, -(a[1] + dy * t + oy), ang);
            }
          }
          for (const end of [a, b]) {
            addPart(new THREE.BoxGeometry(w + 0.3, 0.35, 0.6), pierM, end[0], BRIDGE_Y - 0.45, -end[1], ang);
            for (const side of [-1, 1]) {
              const px = end[0] - uy * side * (half - 0.25);
              const py = end[1] + ux * side * (half - 0.25);
              addPart(new THREE.CylinderGeometry(0.26, 0.32, BRIDGE_Y - 0.5, 10), pierM, px, (BRIDGE_Y - 0.5) / 2, -py);
            }
          }
        }
      }
    }
    for (const [coords, w] of roadBridges) {
      const pts = coords.map(P);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const L = Math.hypot(dx, dy);
        if (L < 0.2) continue;
        const ux = dx / L;
        const uy = dy / L;
        const ang = Math.atan2(dx, -dy);
        for (const side of [-1, 1]) {
          const ox = -uy * side * (w / 2 + 0.22);
          const oy = ux * side * (w / 2 + 0.22);
          addPart(new THREE.BoxGeometry(0.26, 0.68, L), pierM, (a[0] + b[0]) / 2 + ox, 0.4, -((a[1] + b[1]) / 2 + oy), ang);
        }
      }
    }
    for (const [coords] of stairways) {
      const pts = coords.map(P);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const L = Math.hypot(dx, dy);
        if (L < 0.2) continue;
        const ux = dx / L;
        const uy = dy / L;
        const ang = Math.atan2(dx, -dy);
        const nSteps = Math.max(4, Math.round(L / 0.48));
        for (let s = 0; s < nSteps; s++) {
          const t = (s + 0.5) / nSteps;
          const sx = a[0] + dx * t;
          const sy = a[1] + dy * t;
          addPart(new THREE.BoxGeometry(2.3, 0.032, 0.16), stepM, sx, 0.096, -sy, ang);
        }
        for (const side of [-1, 1]) {
          const ox = -uy * side * 1.22;
          const oy = ux * side * 1.22;
          addPart(new THREE.BoxGeometry(0.05, 0.05, L), railM, (a[0] + b[0]) / 2 + ox, 0.92, -((a[1] + b[1]) / 2 + oy), ang);
          for (const t of [0, 0.5, 1]) addPart(new THREE.BoxGeometry(0.045, 0.86, 0.045), railM, a[0] + dx * t + ox, 0.49, -(a[1] + dy * t + oy), ang);
        }
      }
    }
    for (const B of BARRIERS) {
      const [bx, by] = P(B.c);
      const [dx, dy] = B.d;
      const nx = -dy;
      const ny = dx;
      const ang = Math.atan2(dx, -dy);
      cartBarriers.push([bx, by]);
      if (B.t === 'cycle_barrier') {
        for (const s of [-1, 1]) {
          const px = bx + dx * s * 0.48 - nx * s * 0.25;
          const py = by + dy * s * 0.48 - ny * s * 0.25;
          addPart(new THREE.BoxGeometry(1.3, 0.05, 0.05), railM, px, 0.95, -py, ang);
          for (const u of [-0.6, 0.6]) addPart(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), railM, px + nx * u, 0.475, -(py + ny * u));
        }
      } else {
        for (const u of [-1.05, 1.05]) addPart(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8), railM, bx + nx * u, 0.41, -(by + ny * u));
        addPart(new THREE.BoxGeometry(2.1, 0.035, 0.035), railM, bx, 0.66, -by, ang);
      }
    }
  }

  function drawRibbonLayer(lines, elevation, material, bit, order, projected = false) {
    material.stencilWrite = true;
    material.stencilWriteMask = bit;
    material.stencilFuncMask = bit;
    material.stencilRef = bit;
    material.stencilFunc = THREE.NotEqualStencilFunc;
    material.stencilZPass = THREE.ReplaceStencilOp;
    const ordered = lines.slice().sort((a, b) => b[1] - a[1]);
    const mesh = new THREE.Mesh(ribbons(ordered, elevation, projected), material);
    mesh.renderOrder = order;
    mesh.receiveShadow = true;
    S.add(mesh);
    return mesh;
  }

  const parkingMargins = GROUND.features
    .filter((f) => f.properties.k === 'parking' && f.geometry.type === 'Polygon')
    .flatMap((f) => f.geometry.coordinates.map((r) => [r, 0.74]));
  if (parkingMargins.length) {
    const worn = new THREE.MeshStandardMaterial(mapped('road', 0.72, 1.2, 0.3, '#cebb9b'));
    worn.roughness = 0.98;
    const shoulder = new THREE.Mesh(ribbons(parkingMargins, 0.049, false), worn);
    shoulder.receiveShadow = true;
    S.add(shoulder);
  }
  drawRibbonLayer(roads, 0.06, roadM, 1, 1);
  drawRibbonLayer(paths, 0.081, paveM, 2, 2);

  const borders = paths.filter(([line]) => isPromenade(line)).map(([line]) => [line, 4.72]);
  const grit = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#a49170';
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, 15000, ['#d1b695', '#6a543e', '#897554', '#d4c3a2'], 1, 4, 0.2, 0.6);
  });
  const soilBed = new THREE.Mesh(ribbons(borders, 0.055), new THREE.MeshStandardMaterial({ map: grit, roughness: 1 }));
  soilBed.receiveShadow = true;
  S.add(soilBed);

  // Box & InstancedBoxes helpers
  const box = new THREE.BoxGeometry(1, 1, 1);
  const o3 = new THREE.Object3D();
  function instBoxes(list, mat, cast = true) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(box, mat, list.length);
    im.castShadow = cast;
    im.receiveShadow = true;
    list.forEach(([x, y, z, sx, sy, sz, ry = 0], i) => {
      o3.position.set(x, y, z);
      o3.rotation.set(0, ry, 0);
      o3.scale.set(sx, sy, sz);
      o3.updateMatrix();
      im.setMatrixAt(i, o3.matrix);
    });
    S.add(im);
    return spatialBatch(im);
  }

  // Indoor portal metadata (used by exterior doorway builders & cutPortal)
  const indoorLayouts = new Map();
  for (const feature of D.features) {
    const result = campusFootprints(feature)
      .map((rings) => InteriorLayout.fit(feature, rings, GATES, P, inPoly))
      .find(Boolean);
    if (result && !indoorLayouts.has(feature.id)) {
      indoorLayouts.set(feature.id, result);
      if (feature.id === 5260165) {
        indoorLayouts.set(-5260165, {
          ...result,
          id: -5260165,
          name: 'Student Activity Centre',
          room: 'Badminton Court',
          upperRoom: null,
          type: 'sac',
          levels: 1,
          hasLift: false,
          upper: false,
          stair: null,
          upperPartition: null,
          upperTarget: null,
          upperDoor: null,
          plinth: 0,
          half: 5.5,
          depth: 14,
          partition: 7.4,
          roomDoor: 0,
        });
      }
    }
  }
  const interiorEntrances = new Map([...indoorLayouts.values()].filter((l) => !l.previewOnly).map((l) => [l.gate, l]));

  function cutPortal(geometry, layout, rear = false, side = false, crossing = false) {
    const court = layout.court;
    const opening = crossing ? 1.28 : side ? 0.91 : rear ? (court?.link ? 6.98 : 7) : InteriorLayout.doorHalf;
    const centerZ = crossing ? 45.7 : rear ? (court?.link ? 17.95 : court?.portal || 0) : 0;
    const tolerance = crossing ? 4 : rear ? (court?.link ? 3.99 : 0.6) : side ? 1.26 : 0.47;
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    const components = ['position', 'normal', 'uv'];
    const attrs = components.map((name) => source.getAttribute(name));
    const output = attrs.map(() => []);
    const raised = layout.id === 5260165 ? 2.48 : layout?.plinth || 0;
    const cut = [
      ([, y]) => y - raised + 0.06,
      ([x]) => x + opening,
      ([x]) => opening - x,
      ([, y]) => raised + (crossing ? 3.13 : rear ? 3.42 : side ? 2.65 : InteriorLayout.doorTop) - y,
      ([, , z]) => z - centerZ + tolerance,
      ([, , z]) => centerZ + tolerance - z,
    ];
    function clip(poly, plane, keep) {
      const points = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const u = plane(a.local);
        const v = plane(b.local);
        const pa = keep * u >= 0;
        const pb = keep * v >= 0;
        if (pa) points.push(a);
        if (pa !== pb) {
          const t = u / (u - v);
          const mix = (va, vb) => va.map((n, idx) => n + (vb[idx] - n) * t);
          points.push({ local: mix(a.local, b.local), attrs: a.attrs.map((arr, idx) => mix(arr, b.attrs[idx])) });
        }
      }
      return points;
    }
    function emit(poly) {
      for (let i = 1; i + 1 < poly.length; i++) {
        for (const v of [poly[0], poly[i], poly[i + 1]]) {
          v.attrs.forEach((values, j) => output[j].push(...values));
        }
      }
    }
    const replacement = new THREE.BufferGeometry();
    for (const { start, count, materialIndex } of source.groups) {
      const first = output[0].length / 3;
      for (let i = start; i < start + count; i += 3) {
        let poly = [i, i + 1, i + 2].map((j) => {
          const values = attrs.map((a) => Array.from(a.array.slice(j * a.itemSize, (j + 1) * a.itemSize)));
          const [x, y, z] = values[0];
          const [u, v] = layout.local(x, -z);
          return { attrs: values, local: [side && court ? u - court.exitX : u, y, v] };
        });
        if (materialIndex !== 1) {
          emit(poly);
          continue;
        }
        if (cut.some((plane) => poly.every((p) => plane(p.local) < 0))) {
          emit(poly);
          continue;
        }
        for (const plane of cut) {
          emit(clip(poly, plane, -1));
          poly = clip(poly, plane, 1);
          if (poly.length < 3) break;
        }
      }
      replacement.addGroup(first, output[0].length / 3 - first, materialIndex);
    }
    output.forEach((arr, i) => replacement.setAttribute(components[i], new THREE.Float32BufferAttribute(arr, attrs[i].itemSize)));
    replacement.computeBoundingSphere();
    if (source !== geometry) source.dispose();
    geometry.dispose();
    if (!court || crossing) return replacement;
    if (side) return cutPortal(replacement, layout, false, false, true);
    if (layout.id === 5260165 && !rear && !side) return cutPortal(replacement, { ...layout, id: -5260165, plinth: 0 }, false, false);
    return rear ? cutPortal(replacement, layout, false, true) : cutPortal(replacement, layout, true);
  }

  // Shared context helpers for nsutCampusDetails.js
  const lanes = roads.concat(paths).flatMap(([c, w]) => {
    const p = c.map(P);
    const y = roads.some(([r]) => r === c) ? 0.06 : 0.081;
    return p.slice(1).map((b, i) => [p[i], b, w / 2, y]);
  });

  function along(c, sp, fn) {
    const p = c.map(P);
    let d = 0;
    let next = sp / 2;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1];
      const b = p[i];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!L) continue;
      const ux = (b[0] - a[0]) / L;
      const uy = (b[1] - a[1]) / L;
      while (next <= d + L) {
        const t = next - d;
        fn(a[0] + ux * t, a[1] + uy * t, ux, uy);
        next += sp;
      }
      d += L;
    }
  }

  const headM = new THREE.MeshStandardMaterial({
    color: '#f2ead2',
    emissive: '#ffd98f',
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  const BLOCK = [
    ...GROUND.features.filter((f) => f.properties.k === 'water').map((f) => [f.geometry.coordinates.map((r) => r.map(P))]),
    ...D.features.flatMap((f) => campusFootprints(f).map((r) => [r, f])),
    ...CTX.features.map((f) => [RINGS(f).map((r) => r.map(P))]),
    ...WALLS.features.map((f) => [f.geometry.coordinates.map((r) => r.map(P))]),
  ].map(([r, f]) => [bbox(r[0]), r, f]);

  const campus = [];
  const flyOccluders = [];
  let gateFootprintsRef = () => [];

  const getCamLocal = () => {
    const c = getCameraWorldPos();
    return { x: c.x - campusOffsetX, y: c.y, z: c.z - campusOffsetZ };
  };

  const details = createCampusDetailSystem({
    S,
    mobile,
    tex,
    surface,
    mapped,
    box,
    headM,
    spatialBatch,
    P,
    shape,
    inPoly,
    area,
    distanceToSection,
    D,
    GATES,
    M,
    H,
    FL,
    RINGS,
    placeData,
    campus,
    flyOccluders,
    indoorLayouts,
    interiorEntrances,
    BLOCK,
    paths,
    along,
    isPromenade,
    instBoxes,
    adminPassage,
    adminOrigin,
    adminDX,
    adminDY,
    adminLength,
    adminRearStair,
    adminApron,
    adminSurface,
    adminWorld,
    adminWings,
    isAdminPassageGate,
    lanes,
    obstacles,
    restSpots,
    canopies,
    gateFootprints: (g) => gateFootprintsRef(g),
    getCamLocal,
    setDesignSlope: (v) => {
      designSlope = v;
    },
    setCafeApronHeight: (fn) => {
      cafeApronHeight = fn;
    },
  });

  // Central Fountain & Promenade Plaza
  const fountainPoint = GROUND.features.find(
    (f) => f.properties.k === 'water' && inPoly(6.78, -104.85, [f.geometry.coordinates[0].map(P)])
  );
  let advanceWater = () => {};
  let courtSurface = () => 0;
  if (fountainPoint) {
    const ring = fountainPoint.geometry.coordinates[0].map(P);
    const [west, east, south, north] = bbox(ring);
    const cx = (east + west) / 2;
    const cz = -(south + north) / 2;
    const radius = Math.sqrt(area(ring) / Math.PI);
    const inset = new THREE.CircleGeometry(radius + 9.75, 96);
    inset.rotateX(-Math.PI / 2);
    inset.translate(cx, 0.024, cz);
    const insetPos = inset.attributes.position;
    const coords = inset.attributes.uv;
    for (let i = 0; i < insetPos.count; i++) coords.setXY(i, insetPos.getX(i), -insetPos.getZ(i));
    const turfInset = new THREE.Mesh(inset, grassM);
    turfInset.receiveShadow = true;
    S.add(turfInset);
    lawnMeshes.push(turfInset);

    const plazaStone = new THREE.MeshStandardMaterial(mapped('stone', 0.31, 0.31, 0.32));
    plazaStone.color.setRGB(1.9, 1.85, 1.75);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(radius + 5.48, 96), plazaStone);
    const uv = plaza.geometry.attributes.uv;
    const p = plaza.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(cx, 0.052, cz);
    plaza.receiveShadow = true;
    S.add(plaza);

    const sandstone = new THREE.MeshStandardMaterial(mapped('stone', 9, 9, 0.21));
    sandstone.color.setRGB(1.15, 0.51, 0.33);
    const brownStone = new THREE.MeshStandardMaterial({ color: 0x6b382c, roughness: 0.83 });
    const coping = new THREE.MeshStandardMaterial({ color: 0xc6b49b, roughness: 0.65 });
    const basinRibs = tex(
      256,
      96,
      (g, w, h) => {
        for (let x = 0; x < w; x += 16) {
          const strip = g.createLinearGradient(x, 0, x + 16, 0);
          strip.addColorStop(0, '#47312a');
          strip.addColorStop(0.2, '#6d5145');
          strip.addColorStop(0.73, '#65483d');
          strip.addColorStop(0.94, '#50372e');
          strip.addColorStop(1, '#47312a');
          g.fillStyle = strip;
          g.fillRect(x, 0, 16, h);
        }
      },
      { rep: [11, 1] }
    );
    const basinTiles = tex(
      128,
      64,
      (g, w, h) => {
        g.fillStyle = '#244759';
        g.fillRect(0, 0, w, h);
        for (let row = 0; row < 4; row++) {
          for (let cIdx = 0; cIdx < 8; cIdx++) {
            g.fillStyle = ['#317096', '#2d668c', '#377b9d', '#245f86'][(row + cIdx * 3) % 4];
            g.fillRect(cIdx * 16 + 1, row * 16 + 1, 15, 15);
          }
        }
      },
      { rep: [24, 1] }
    );
    const basinWall = new THREE.MeshStandardMaterial({ map: basinRibs, roughness: 0.76, side: THREE.DoubleSide });
    const basinLining = new THREE.MeshStandardMaterial({ map: basinTiles, roughness: 0.54, side: THREE.DoubleSide });
    const gravel = new THREE.MeshStandardMaterial({
      color: 0xeee3cc,
      roughness: 1,
      map: tex(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#b4ab98';
          ctx.fillRect(0, 0, w, h);
          const previous = seed;
          speckle(ctx, w, h, 8900, ['#fff4db', '#756557', '#ffefd1', '#705a49', '#fffdf6'], 1, 5, 0.44, 0.95);
          seed = previous;
        },
        { rep: [6, 6] }
      ),
    });
    const outline = new THREE.MeshStandardMaterial({ color: 0x424d4a, roughness: 0.82 });
    const place = (geo, mat, h) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, h, cz);
      mesh.castShadow = mesh.receiveShadow = true;
      S.add(mesh);
      return mesh;
    };
    function courtRing(inner, outer, y, mat, start = 0, angle = 2 * Math.PI) {
      const mesh = place(new THREE.RingGeometry(inner, outer, 80, 1, start, angle), mat, y);
      mesh.rotation.x = -Math.PI / 2;
      mesh.castShadow = false;
      return mesh;
    }
    courtRing(radius + 0.12, radius + 1.06, 0.092, gravel);
    const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.93 }), 1200);
    const pebble = new THREE.Object3D();
    for (let i = 0; i < stones.count; i++) {
      const a = i * 2.399963;
      const r = radius + 0.27 + 0.72 * (((i * 73) % 229) / 229);
      pebble.position.set(cx + r * Math.cos(a), 0.105, cz + r * Math.sin(a));
      pebble.rotation.set(0.19 * i, a, 0.3);
      pebble.scale.set(0.067 + 0.008 * (i % 5), 0.041, 0.055);
      pebble.updateMatrix();
      stones.setMatrixAt(i, pebble.matrix);
      stones.setColorAt(i, new THREE.Color([0xe5dfd2, 0xb2aca5, 0xf2eadb, 0xd0cac4][i % 4]));
    }
    stones.receiveShadow = true;
    S.add(stones);
    courtRing(radius + 1.1, radius + 1.23, 0.099, outline);
    courtRing(radius + 1.41, radius + 1.52, 0.099, outline);
    courtRing(radius - 0.12, radius + 0.22, 0.471, brownStone);
    place(new THREE.CylinderGeometry(radius + 0.18, radius + 0.2, 0.35, 96, 1, true), basinWall, 0.27);
    place(new THREE.CylinderGeometry(radius - 0.11, radius - 0.11, 0.35, 96, 1, true), basinLining, 0.27);
    const copingMesh = place(new THREE.TorusGeometry(radius + 0.03, 0.117, 8, 96), coping, 0.45);
    copingMesh.rotation.x = -Math.PI / 2;
    const [axis] = paths.filter(([line]) => isPromenade(line));
    const points = axis?.[0].map(P);
    const angle = points ? Math.atan2(points.at(-1)[1] - points[0][1], points.at(-1)[0] - points[0][0]) : 0.27;
    courtSurface = (x, y) => {
      const u = x - cx;
      const v = y + cz;
      if (Math.abs(u) > 15 || Math.abs(v) > 15) return 0;
      const d = Math.hypot(u, v) - radius;
      if (d < 0.22 || d > 9.75) return 0;
      if (d < 1.06) return 0.092;
      if ((d > 1.1 && d < 1.23) || (d > 1.41 && d < 1.52)) return 0.099;
      if (d >= 2.77 && d <= 5.65) {
        const delta = Math.abs(Math.cos(2 * (Math.atan2(v, u) - angle)));
        if (delta < Math.sin(0.96)) return 0.101;
      }
      return d < 5.48 ? 0.052 : 0.024;
    };
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x567033, roughness: 1 });
    const hedgebed = new THREE.Group();
    S.add(hedgebed);
    const garden = details.campusGarden(hedgebed, 28763, mobile);
    for (let bay = 0; bay < 4; bay++) {
      const heading = angle + (bay * Math.PI) / 2 + Math.PI / 4;
      const sweep = 0.96;
      const r = radius + 5.57;
      const midRadius = radius + 4.2;
      courtRing(radius + 2.77, r + 0.08, 0.097, outline, heading - sweep / 2, sweep);
      courtRing(radius + 2.92, r - 0.12, 0.101, sandstone, heading - sweep / 2 + 0.019, sweep - 0.038);
      for (let j = 0; j <= 14; j++) {
        const a = heading - sweep / 2 + (j * sweep) / 14;
        obstacles.push([cx + r * Math.cos(a), -cz + r * Math.sin(a), 0.38]);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.465, 0.62), hedgeMat);
        leaf.position.set(cx + r * Math.cos(a), 0.312, cz - r * Math.sin(a));
        leaf.rotation.y = a + Math.PI / 2;
        leaf.castShadow = leaf.receiveShadow = true;
        hedgebed.add(leaf);
        garden.bush(leaf.position.x, 0.438, leaf.position.z, 0.443, 0.262, 0.441, j % 3 ? 0x8dad3d : 0x7a9e3b);
      }
      for (const [sideIdx, edgeA] of [-1, 1].map((s, idx) => [idx, heading + s * (sweep / 2 + 0.055)])) {
        const pr = r + 0.16;
        const px = cx + pr * Math.cos(edgeA);
        const py = -cz + pr * Math.sin(edgeA);
        garden.pot(px, 0.052, -py, 0.34, false, (bay + sideIdx) % 2 ? 0x264c34 : 0xae5638, [0xd94570, 0xf0be35, 0xcb3a46, 0xf2e9dc][(bay + sideIdx) % 4]);
        obstacles.push([px, py, 0.24]);
      }
      for (const offset of [-0.245, 0.245]) {
        const a = heading + offset;
        const x = midRadius * Math.cos(a);
        const z = -midRadius * Math.sin(a);
        obstacles.push([cx + x, -cz - z, 0.28, Math.sin(a) * 1.02, -Math.cos(a) * 1.02]);
        restSpots.push([cx + x, -cz - z, a + Math.PI / 2, 0.481 + 0.052 + 0.138 / 2]);
        for (const [dx, h, w, thick, dep] of [
          [0, 0.481, 2.52, 0.138, 0.55],
          [0, 0.267, 2.41, 0.298, 0.501],
          [-0.95, 0.124, 0.31, 0.13, 0.44],
          [0.95, 0.124, 0.31, 0.13, 0.44],
        ]) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, thick, dep), brownStone);
          mesh.position.set(cx + x + dx * Math.sin(a), h + 0.052, cz + z + dx * Math.cos(a));
          mesh.receiveShadow = mesh.castShadow = true;
          mesh.rotation.y = a + Math.PI / 2;
          hedgebed.add(mesh);
        }
      }
    }
    garden.finish();
    const nozzle = new THREE.MeshStandardMaterial({ color: 0x777b72, roughness: 0.52, metalness: 0.54 });
    place(new THREE.CylinderGeometry(0.075, 0.094, 0.54, 16), nozzle, 0.56);
    place(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), nozzle, 0.85);
    const stoneInset = new THREE.MeshStandardMaterial({ color: 0xd9d4bd, roughness: 0.62 });
    place(new THREE.CylinderGeometry(0.258, 0.315, 0.121, 28), stoneInset, 0.402);
    place(new THREE.CylinderGeometry(0.127, 0.164, 0.07, 16), nozzle, 0.49);
    const jetHeight = 2.76;
    const jetBase = 0.88;
    const nozzleRing = radius * 0.54;
    const landing = radius * 0.91;
    const uplift = place(
      new THREE.CylinderGeometry(0.01, 0.029, jetHeight - jetBase, 8),
      new THREE.MeshStandardMaterial({ color: 0xebfaff, transparent: true, opacity: 0.6, metalness: 0.12, roughness: 0.14, depthWrite: false }),
      (jetBase + jetHeight) / 2
    );
    uplift.castShadow = false;
    const manifold = place(new THREE.TorusGeometry(nozzleRing, 0.024, 6, 80), nozzle, 0.34);
    manifold.rotation.x = -Math.PI / 2;
    manifold.castShadow = false;
    const sprayMat = new THREE.MeshStandardMaterial({ color: 0xc2e8e9, roughness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });
    const arcs = [];
    const count = mobile ? 24 : 44;
    const jets = new THREE.Group();
    jets.position.set(cx, 0, cz);
    S.add(jets);
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const x = dx * nozzleRing;
      const z = dz * nozzleRing;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.041, 0.084, 6), nozzle);
      head.position.set(x, 0.383, z);
      jets.add(head);
      const arc = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x, 0.423, z),
        new THREE.Vector3(dx * (nozzleRing + 0.11), 3.07, dz * (nozzleRing + 0.11)),
        new THREE.Vector3(dx * landing, 0.29, dz * landing)
      );
      arcs.push(arc);
      jets.add(new THREE.Mesh(new THREE.TubeGeometry(arc, 16, 0.008, 4, false), sprayMat));
    }
    const per = mobile ? 9 : 14;
    const n = per * (count + 2);
    const drops = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    drops.setAttribute('position', pos);
    const mist = new THREE.Points(drops, new THREE.PointsMaterial({ color: '#ebfbff', size: 0.036, opacity: 0.72, transparent: true, depthWrite: false }));
    mist.position.set(cx, 0, cz);
    mist.frustumCulled = false;
    S.add(mist);
    const flow = { value: 0 };
    waterM.customProgramCacheKey = () => 'nsut-fountain-water';
    waterM.onBeforeCompile = (s) => {
      s.uniforms.flow = flow;
      s.vertexShader =
        'varying vec2 poolPos;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npoolPos = transformed.xz;');
      s.fragmentShader =
        'varying vec2 poolPos; uniform float flow;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 p = poolPos - vec2(${cx.toFixed(4)}, ${cz.toFixed(4)});
          float radius = length(p);
          float ring = sin(radius * 17. - flow * 5. + sin(p.y * 1.8 + flow) * .29);
          float crossing = sin(dot(p, vec2(5.62, 3.9)) + flow * 1.75 + ring * .31);
          float shimmer = sin(dot(p, vec2(-3.7, 8.1)) - flow * 2.7 + crossing * .9);
          float ripple = ring * .54 + crossing * .29 + shimmer * .21;
          float sparkle = pow(max(0., ripple), 7.) * (1. - smoothstep(.12, .36, fwidth(radius)));
          float splash = exp(-18. * abs(radius - ${landing.toFixed(3)})) + exp(-5. * radius);
          float fresnel = pow(1. - abs(dot(normalize(vViewPosition), normalize(vNormal))), 3.);
          float shade = 1. - .44 * smoothstep(3.45, 4.27, radius) * (1. - step(5., radius));
          diffuseColor.rgb *= shade * (.89 + .115 * ripple);
          diffuseColor.rgb += vec3(.051, .117, .157) * (.62 + .38 * ripple) * exp(-radius * .27);
          diffuseColor.rgb += vec3(.44, .59, .66) * (sparkle * .41 + splash * (.37 + .35 * shimmer));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .52, .57), .54 * fresnel);`
        );
    };
    const v = new THREE.Vector3();
    advanceWater = (t) => {
      flow.value = t;
      const c = getCamLocal();
      const dx = c.x - mist.position.x;
      const dz = c.z - mist.position.z;
      if (dx * dx + dz * dz > 360 * 360) return;
      for (let i = 0; i < n; i++) {
        const j = Math.floor(i / per);
        const u = (i / per + t * 0.99 + j * 0.38197) % 1;
        if (j < count) arcs[j].getPoint(u, v);
        else v.set(0, jetBase + u * (7.52 - 7.52 * u), 0);
        const w = j < count ? 0.014 + u * u * 0.085 : 0.025 + u * u * 0.28;
        pos.setXYZ(i, v.x + w * Math.cos(i * 19), v.y + w * 0.5 * Math.sin(i * 37), v.z + w * Math.sin(i * 19));
      }
      pos.needsUpdate = true;
    };
    advanceWater(0);
  }

  // Buildings: Admin Passage + Grandstand + Workshop + Blocks + Neighbours + Boundary Walls
  function buildAdminPassage(feature, mats, interior) {
    const height = H(feature);
    const floorHeight = height / FL(feature);
    const { halfWidth, clearance, porticoDepth, porticoClearance } = adminPassage;
    const concrete = new THREE.MeshStandardMaterial({ color: '#cbbb9d', roughness: 0.92 });
    const clay = details.campusClay();
    const outline = RINGS(feature)[0].map(P);
    const corridor = clipAdminRing(clipAdminRing(outline, 1, -halfWidth), -1, halfWidth);
    function overhead(side, base) {
      const segment = clipAdminRing(corridor, side, porticoDepth, adminAlong);
      const mesh = building([segment], height - base, floorHeight, [...mats, concrete], base, (p) => p);
      const [cap, walls] = mesh.geometry.groups;
      const half = cap.count / 2;
      mesh.geometry.clearGroups();
      mesh.geometry.addGroup(cap.start, half, 2);
      mesh.geometry.addGroup(cap.start + half, half, 0);
      const { position } = mesh.geometry.attributes;
      for (let i = walls.start; i < walls.start + walls.count; i += 6) {
        const transition = Array.from(
          { length: 6 },
          (_, j) => Math.abs(adminAlong([position.getX(i + j), -position.getZ(i + j)]) - porticoDepth) < 0.002
        ).every(Boolean);
        const material = transition ? 2 : 1;
        const last = mesh.geometry.groups.at(-1);
        if (last.materialIndex === material) last.count += 6;
        else mesh.geometry.addGroup(i, 6, material);
      }
      return mesh;
    }
    const upper = overhead(1, clearance);
    upper.add(overhead(-1, porticoClearance));
    for (const wing of adminWings(feature)) {
      const mesh = building(wing, height, floorHeight, [...mats, clay], 0, (p) => p);
      const geo = mesh.geometry;
      const { position, uv } = geo.attributes;
      const [cap, walls] = geo.groups;
      geo.clearGroups();
      geo.addGroup(cap.start, cap.count, 0);
      for (let i = walls.start; i < walls.start + walls.count; i += 6) {
        const points = Array.from({ length: 6 }, (_, j) => [position.getX(i + j), -position.getZ(i + j)]);
        const lining = points.every((pt) => Math.abs(Math.abs(adminAcross(pt)) - halfWidth) < 0.002);
        const material = lining ? 2 : 1;
        const last = geo.groups.at(-1);
        if (last.materialIndex === material) last.count += 6;
        else geo.addGroup(i, 6, material);
        if (lining) {
          for (let j = 0; j < 6; j++) uv.setXY(i + j, adminAlong(points[j]) / 1.32, position.getY(i + j) / 1.32);
        }
      }
      if (interior && inPoly(...interior.world(0, 0.55), wing)) mesh.geometry = cutPortal(geo, interior);
      upper.add(mesh);
    }
    const paving = new THREE.ShapeGeometry(shape([corridor], (p) => p));
    paving.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(paving, new THREE.MeshStandardMaterial(mapped('stone', 0.62, 0.62, 0.35, '#c2a28c')));
    floor.position.y = 0.065;
    floor.receiveShadow = true;
    S.add(floor);
    return upper;
  }

  function buildGrandstand(feature, trackPoint) {
    const ring = RINGS(feature)[0].map(P);
    const [a, b] = ring
      .slice(1)
      .reduce(
        (longest, end, i) => {
          const start = ring[i];
          return Math.hypot(end[0] - start[0], end[1] - start[1]) >
            Math.hypot(longest[1][0] - longest[0][0], longest[1][1] - longest[0][1])
            ? [start, end]
            : longest;
        },
        [ring[0], ring[1]]
      );
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (a[1] - b[1]) / length;
    const ny = (b[0] - a[0]) / length;
    const axis = ([x, y]) => (x - a[0]) * nx + (y - a[1]) * ny;
    const depths = ring.map(axis);
    const near = Math.min(...depths);
    const far = Math.max(...depths);
    const side = axis(trackPoint) > (near + far) / 2 ? -1 : 1;
    const front = side > 0 ? near : far;
    const tread = new THREE.MeshStandardMaterial(mapped('stone', 1, 1, 0.2, '#a77965'));
    const brick = details.campusClay();
    const mats = [tread, brick];
    const rows = 5;
    const peak = H(feature) * 0.76;
    const base = building([ring], peak / rows, 1, mats, 0, (p) => p);
    base.userData.fixedFinish = true;
    for (let row = 1; row < rows; row++) {
      const edge = front + (side * (far - near) * row) / rows;
      const step = clipAdminRing(ring, side, edge, axis);
      if (step.length < 4) continue;
      const tier = building([step], peak / rows, 1, mats, (peak * row) / rows, (p) => p, false);
      base.add(tier);
    }
    base.traverse((part) => {
      const { position, normal, uv } = part.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const y = position.getY(i);
        const z = position.getZ(i);
        uv.setXY(i, (Math.abs(normal.getX(i)) > 0.55 ? z : x) / 1.34, (Math.abs(normal.getY(i)) > 0.55 ? z : y) / 1.34);
      }
    });
    return base;
  }

  function buildWorkshopShell(feature) {
    const ring = RINGS(feature)[0].map(P);
    const h = H(feature);
    const wall = details.campusClay();
    const roof = new THREE.MeshStandardMaterial({ color: 0x806b60, roughness: 0.88 });
    const canopy = new THREE.MeshStandardMaterial({ color: 0xa59d89, roughness: 0.78 });
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x40504e, roughness: 0.37 });
    const shell = building([ring], h, h, [roof, wall], 0, (p) => p);
    shell.userData.fixedFinish = true;
    const facadeGroup = shell.geometry.groups.find((group) => group.materialIndex === 1);
    const { position, normal, uv } = shell.geometry.attributes;
    for (let i = facadeGroup.start; i < facadeGroup.start + facadeGroup.count; i++) {
      const alongDist = position.getX(i) * normal.getZ(i) - position.getZ(i) * normal.getX(i);
      uv.setXY(i, alongDist / 1.47, position.getY(i) / 1.47);
    }
    function trim(material, x, y, z, w, th, d, angle) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), material);
      mesh.position.set(x, y, z);
      mesh.rotation.y = angle;
      mesh.castShadow = mesh.receiveShadow = true;
      shell.add(mesh);
    }
    for (let j = 1; j < ring.length; j++) {
      const a = ring[j - 1];
      const b = ring[j];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 2.4) continue;
      const ux = dx / len;
      const uy = dy / len;
      const angle = Math.atan2(uy, ux);
      let nx = -uy;
      let ny = ux;
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      if (inPoly(mx + nx * 0.18, my + ny * 0.18, [ring])) {
        nx = -nx;
        ny = -ny;
      }
      trim(canopy, mx + nx * 0.09, h - 0.075, -my - ny * 0.09, len, 0.15, 0.25, angle);
      const entry = indoorLayouts.get(feature.id);
      const doorway = entry && Math.hypot(...entry.local(mx, my)) < 0.12;
      if (doorway) {
        const span = len / 2 - 1.42;
        for (const side of [-1, 1]) {
          const shift = side * (1.42 + span / 2);
          trim(canopy, mx + ux * shift + nx * 0.035, 0.46, -my - uy * shift - ny * 0.035, span, 0.91, 0.1, angle);
        }
        trim(canopy, mx + nx * 0.72, 3.55, -my - ny * 0.72, 4, 0.14, 1.65, angle);
      } else trim(canopy, mx + nx * 0.035, 0.46, -my - ny * 0.035, len, 0.91, 0.1, angle);
      const count = Math.max(1, Math.round(len / 4.3));
      const bay = len / count;
      for (let k = 0; k < count; k++) {
        const offset = (k + 0.5) * bay - len / 2;
        const x = mx + offset * ux;
        const y = my + offset * uy;
        if (doorway && Math.abs(offset) < 1.42 + bay * 0.39) continue;
        trim(windowMat, x + nx * 0.049, h * 0.71, -y - ny * 0.049, bay * 0.74, 0.92, 0.076, angle);
        trim(canopy, x + nx * 0.077, h * 0.71 - 0.471, -y - ny * 0.077, bay * 0.78, 0.065, 0.17, angle);
        for (let m = -1; m <= 1; m++) {
          const offM = m * bay * 0.18;
          trim(canopy, x + nx * 0.095 + ux * offM, h * 0.71, -y - ny * 0.095 - uy * offM, 0.035, 0.92, 0.055, angle);
        }
      }
    }
    return shell;
  }

  const athletics = GROUND.features.find((f) => f.properties.k === 'track');
  const sportsBounds = bbox(athletics.geometry.coordinates[1].map(P));
  const sportsCenter = [(sportsBounds[0] + sportsBounds[1]) / 2, (sportsBounds[2] + sportsBounds[3]) / 2];

  const campusBuildingGroup = new THREE.Group();
  S.add(campusBuildingGroup);

  for (const f of D.features) {
    const grandstand = f.properties.building === 'grandstand';
    const w = wallOf(styleOf(f));
    if (!grandstand) winMats.push(w);
    const interior = indoorLayouts.get(f.id);
    const mats = [roofM.clone(), w];
    const m = grandstand
      ? buildGrandstand(f, sportsCenter)
      : f.id === 12824490
      ? buildWorkshopShell(f)
      : f.id === adminPassage.id
      ? buildAdminPassage(f, mats, interior)
      : building(RINGS(f), H(f), H(f) / FL(f), mats);
    const uPhase = (f.id % 4) * 0.25;
    const vPhase = (Math.floor(f.id / 4) % 4) * 0.25;
    m.traverse((part) => {
      if (grandstand || f.id === 12824490 || !part.isMesh) return;
      const geo = part.geometry;
      const uv = geo.attributes.uv;
      for (const g of geo.groups) {
        if (g.materialIndex === 1) {
          for (let i = g.start; i < g.start + g.count; i++) uv.setXY(i, uv.getX(i) + uPhase, uv.getY(i) + vPhase);
        }
      }
    });
    m.userData.c = m.material[1].color.clone();
    m.userData.featureId = f.id;
    if (interior && !interior.previewOnly && f.id !== adminPassage.id) m.geometry = cutPortal(m.geometry, interior);
    const upper = RESEARCH.upper[f.id];
    if (upper) {
      for (const polygon of upper.polygons) {
        const level = H(f) / FL(f);
        const addition = building(polygon, level, level, [mats[0].clone(), w], 0, P, false);
        addition.userData.roofRings = polygon;
        addition.position.y = H(f) - 0.07;
        m.add(addition);
      }
    }
    campus.push([f, m]);
    flyOccluders.push(m);
  }

  function mergeTileMeshes(meshes, mats, cellSize = 240) {
    const buckets = new Map();
    const multi = Array.isArray(mats);
    for (const m of meshes) {
      const g = m.geometry;
      const p = g.attributes.position;
      let x0 = Infinity;
      let x1 = -Infinity;
      let z0 = Infinity;
      let z1 = -Infinity;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
      const key = `${Math.floor((x0 + x1) / 2 / cellSize)},${Math.floor((z0 + z1) / 2 / cellSize)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = [];
        buckets.set(key, bucket);
      }
      bucket.push(m);
    }
    for (const list of buckets.values()) {
      const parts = multi ? [[], []] : [[]];
      for (const m of list) {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
        const groups = multi && g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
        for (const grp of groups) parts[grp.materialIndex ? 1 : 0].push([g, grp.start, grp.count]);
      }
      const total = parts.reduce((s, p) => s + p.reduce((a, [, , c]) => a + c, 0), 0);
      const pos = new Float32Array(total * 3);
      const norm = new Float32Array(total * 3);
      const uv = new Float32Array(total * 2);
      const merged = new THREE.BufferGeometry();
      let offset = 0;
      for (let mi = 0; mi < parts.length; mi++) {
        const start = offset;
        for (const [g, s, c] of parts[mi]) {
          pos.set(g.attributes.position.array.subarray(s * 3, (s + c) * 3), offset * 3);
          norm.set(g.attributes.normal.array.subarray(s * 3, (s + c) * 3), offset * 3);
          if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(s * 2, (s + c) * 2), offset * 2);
          offset += c;
        }
        if (offset > start && multi) merged.addGroup(start, offset - start, mi);
      }
      merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      merged.computeBoundingSphere();
      const out = new THREE.Mesh(merged, mats);
      out.castShadow = out.receiveShadow = true;
      S.add(out);
      flyOccluders.push(out);
      for (const m of list) m.geometry.dispose();
    }
  }

  const ctxWall = plasWall();
  winMats.push(ctxWall);
  mergeTileMeshes(
    CTX.features.map((f) => building(RINGS(f), f.properties.hh, 3, [roofM, ctxWall], 0, P, false)),
    [roofM, ctxWall]
  );

  // Boundary walls
  const bwM = new THREE.MeshStandardMaterial({ color: '#b5967e', roughness: 0.95 });
  bwM.customProgramCacheKey = () => 'nsut-boundary-wall';
  bwM.onBeforeCompile = (s) => {
    s.uniforms.stucco = { value: detailTex };
    s.vertexShader =
      'varying vec3 wallPoint;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwallPoint = transformed;');
    s.fragmentShader =
      'varying vec3 wallPoint; uniform sampler2D stucco;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float high = wallPoint.y;
        vec2 st = vec2(wallPoint.x + wallPoint.z * .719, high);
        float scale = max(fwidth(high), .003);
        float grain = texture2D(stucco, st * .37).r - .5;
        float stain = texture2D(stucco, st * vec2(.022, .004)).g;
        float lip = smoothstep(2.098 - scale, 2.098 + scale, high);
        float base = 1. - smoothstep(.39 - scale, .39 + scale, high + .019 * grain);
        float breakLine = abs(fract(st.x / 3.15 + .5) - .5);
        float pier = 1. - smoothstep(.031, .032 + min(.2, fwidth(st.x) / 3.15), breakLine);
        vec3 plaster = diffuseColor.rgb * (.81 + grain * .51 + stain * .34);
        vec3 edge = mix(vec3(.128, .065, .043), vec3(.256, .154, .086), stain);
        vec3 wall = mix(plaster, edge, .47 * pier * (1. - smoothstep(.035, .21, fwidth(st.x))));
        wall = mix(wall, edge, base * .93);
        wall = mix(wall, vec3(.197, .147, .11), lip);
        float drip = 1. - smoothstep(0., .105, abs(high - 2.052));
        diffuseColor.rgb = wall * (.61 + .39 * smoothstep(.0, .92, high)) * (1. - drip * .3);`
      );
  };
  mergeTileMeshes(
    WALLS.features.map((f) => extrudeRaw(f.geometry.coordinates, 2.2, bwM, P, false)),
    bwM
  );

  // Parapets, coping, cream plinths, rooftop stair towers, black water tanks
  const bandM = new THREE.MeshStandardMaterial({ color: '#3f4b48', roughness: 0.8 });
  const plinthM = new THREE.MeshStandardMaterial({ color: '#d3c8aa', roughness: 0.9 });
  const parM = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.95 });
  {
    const par = [];
    const cop = [];
    const pl = [];
    for (const f of D.features) {
      if (NOTBRICK.test(f.properties.building)) continue;
      const h = H(f);
      for (const r of RINGS(f)) {
        for (let j = 0; j + 1 < r.length; j++) {
          const [a, b] = [P(r[j]), P(r[j + 1])];
          const x1 = a[0];
          const z1 = -a[1];
          const x2 = b[0];
          const z2 = -b[1];
          const L = Math.hypot(x2 - x1, z2 - z1);
          const ry = -Math.atan2(z2 - z1, x2 - x1);
          const cx = (x1 + x2) / 2;
          const cz = (z1 + z2) / 2;
          par.push([cx, h + 0.5, cz, L + 0.3, 1, 0.3, ry]);
          cop.push([cx, h + 1.07, cz, L + 0.42, 0.15, 0.42, ry]);
          if (!indoorLayouts.has(f.id)) pl.push([cx, 0.45, cz, L + 0.16, 0.9, 0.16, ry]);
        }
      }
    }
    instBoxes(par, parM);
    instBoxes(cop, bandM);
    instBoxes(pl, plinthM, false);
  }

  function supportsRoofBox(rings, x, y, m) {
    if (!inPoly(x, y, rings)) return false;
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1];
        const b = ring[i];
        let low = 0;
        let high = 1;
        for (let k = 0; k < 2; k++) {
          const d = b[k] - a[k];
          const c = (k ? y : x) - a[k];
          if (!d) {
            if (Math.abs(c) > m) {
              high = -1;
              break;
            }
            continue;
          }
          const t = c / d;
          const extent = m / Math.abs(d);
          low = Math.max(low, t - extent);
          high = Math.min(high, t + extent);
        }
        if (low <= high) return false;
      }
    }
    return true;
  }

  const towersB = [];
  const towersP = [];
  const tanks = [];
  for (const f of D.features) {
    if (RESEARCH.upper[f.id]) continue;
    const rings = RINGS(f).map((r) => r.map(P));
    const h = H(f);
    const a = area(rings[0]);
    const [x0, x1, y0, y1] = bbox(rings[0]);
    const ins = (x, y, m) => supportsRoofBox(rings, x, y, m);
    if (!NOTBRICK.test(f.properties.building) && a > 250) {
      const want = Math.min(4, Math.max(1, Math.round(a / 1000)));
      const cand = [];
      const pick = [];
      for (let y = y0 + 2; y < y1; y += 2.5) {
        for (let x = x0 + 2; x < x1; x += 2.5) if (ins(x, y, 2.4) && !ins(x, y, 7)) cand.push([x, y]);
      }
      while (pick.length < want && cand.length) {
        let best = null;
        let bd = -1;
        for (const c of cand) {
          const d = pick.length ? Math.min(...pick.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) : rnd();
          if (d > bd) {
            bd = d;
            best = c;
          }
        }
        if (pick.length && bd < 20) break;
        pick.push(best);
      }
      for (const [x, y] of pick) {
        towersB.push([x, h + 1.6, -y, 4, 3.2, 4]);
        tanks.push([x - 0.9, h + 3.2, -y], [x + 0.9, h + 3.2, -y]);
      }
    } else if (a > 40) {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (ins(cx, cy, 1.2)) tanks.push([cx, h, -cy]);
    }
  }
  for (const f of CTX.features) {
    const rings = RINGS(f).map((r) => r.map(P));
    const h = f.properties.hh;
    const a = area(rings[0]);
    const [x0, x1, y0, y1] = bbox(rings[0]);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    if (a > 60 && supportsRoofBox(rings, cx, cy, 1.5)) {
      towersP.push([cx, h + 1.3, -cy, 2.6, 2.6, 2.6]);
      tanks.push([cx, h + 2.6, -cy]);
    }
  }
  instBoxes(towersB, parM);
  instBoxes(towersP, new THREE.MeshStandardMaterial({ color: '#d6c8ad', roughness: 0.95 }));
  if (tanks.length) {
    const im = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.72, 0.72, 1.35, 14),
      new THREE.MeshStandardMaterial({ color: '#1f1f1f', roughness: 0.6 }),
      tanks.length
    );
    tanks.forEach(([x, y, z], i) => {
      o3.position.set(x, y + 0.68, z);
      o3.rotation.set(0, 0, 0);
      o3.scale.set(1, 1, 1);
      o3.updateMatrix();
      im.setMatrixAt(i, o3.matrix);
    });
    im.castShadow = true;
    S.add(spatialBatch(im));
  }

  // Flagpole + Flag
  let flagGeo = null;
  const flagW = 9;
  let flagAnchor = new THREE.Vector3();
  let flagCloth = null;
  for (const f of FLAGS.features) {
    if (f.properties.col !== '#d8d8d8') continue;
    extrudeRaw(
      f.geometry.coordinates,
      f.properties.top,
      new THREE.MeshStandardMaterial({ color: '#e4e4e4', metalness: 0.6, roughness: 0.35 })
    );
    const r = f.geometry.coordinates[0].map(P);
    const cx = (r[0][0] + r[2][0]) / 2;
    const cy = (r[0][1] + r[2][1]) / 2;
    const H0 = f.properties.top;
    obstacles.push([cx, cy, 0.34]);
    const ft = tex(600, 400, (g, w, h) => {
      g.fillStyle = '#ff9933';
      g.fillRect(0, 0, w, h / 3);
      g.fillStyle = '#ffffff';
      g.fillRect(0, h / 3, w, h / 3);
      g.fillStyle = '#138808';
      g.fillRect(0, (2 * h) / 3, w, h / 3);
      const X = w / 2;
      const Y = h / 2;
      const rr = (h / 6) * 0.92;
      g.strokeStyle = '#000080';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(X, Y, rr, 0, 7);
      g.stroke();
      g.lineWidth = 2;
      for (let k = 0; k < 24; k++) {
        const a = (k * Math.PI) / 12;
        g.beginPath();
        g.moveTo(X, Y);
        g.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr);
        g.stroke();
      }
      g.fillStyle = '#000080';
      g.beginPath();
      g.arc(X, Y, rr * 0.18, 0, 7);
      g.fill();
    });
    flagAnchor = new THREE.Vector3(cx, H0 - 3.2, -cy);
    flagGeo = new THREE.PlaneGeometry(flagW, 6, 36, 24);
    flagGeo.translate(flagW / 2, 0, 0);
    flagGeo.userData.x0 = flagGeo.attributes.position.array.slice();
    const fm = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: ft, side: THREE.DoubleSide, roughness: 0.8 }));
    fm.position.set(cx + 0.36, H0 - 3.2, -cy);
    fm.castShadow = true;
    S.add(fm);
    flagCloth = fm;
  }

  function waveFlag(t) {
    if (!flagCloth?.visible) return;
    const c = getCamLocal();
    const dx = c.x - flagAnchor.x;
    const dy = c.y - flagAnchor.y;
    const dz = c.z - flagAnchor.z;
    if (dx * dx + dy * dy + dz * dz > 550 * 550) return;
    const p = flagGeo.attributes.position;
    const a = p.array;
    const b = flagGeo.userData.x0;
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i];
      const y = b[i + 1];
      const k = x / flagW;
      a[i + 2] = Math.sin(x * 0.7 - t * 3.2 + y * 0.15) * 0.55 * k + Math.sin(x * 1.9 - t * 5.1) * 0.12 * k;
      a[i + 1] = y - k * k * 0.6;
    }
    p.needsUpdate = true;
    flagGeo.computeVertexNormals();
  }

  // Academic Block relief (slabs, piers, rails, spandrels) & Courtyard galleries
  {
    const slabs = [];
    const piers = [];
    const rails = [];
    const brickEnds = [];
    const sills = [];
    const spandrels = [];
    for (const [feature] of campus) {
      const academic = [12821731, 12821732, 12824489].includes(feature.id);
      const library = feature.id === 5260165;
      if (!academic && !library) continue;
      const ring = RINGS(feature)[0].map(P);
      const floors = FL(feature);
      const height = H(feature);
      const level = height / floors;
      const entrance = indoorLayouts.get(feature.id);
      for (let i = 1; i < ring.length; i++) {
        const [x, y] = ring[i - 1];
        const dx = ring[i][0] - x;
        const dy = ring[i][1] - y;
        const width = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        if (width < 0.25) continue;
        const entranceEnds = entrance && [entrance.local(x, y), entrance.local(x + dx, y + dy)];
        const followsDoorWall = entranceEnds?.every(([, v]) => Math.abs(v) < 0.66);
        const span = entranceEnds?.map(([u]) => u).sort((a, b) => a - b);
        const front = academic && followsDoorWall && span[0] < entrance.half && span[1] > -entrance.half;
        function add(list, offset, elevation, w, h, depth) {
          const trim = front ? Math.max(0, depth / 2 - 0.1) : 0;
          const cx = x + (dx * offset) / width;
          const cy = y + (dy * offset) / width;
          list.push([
            front ? cx - (entrance.nx * trim) / 2 : cx,
            elevation,
            front ? -cy + (entrance.ny * trim) / 2 : -cy,
            w,
            h,
            depth - trim,
            angle,
          ]);
        }
        if (width < 7) {
          if (academic && !indoorLayouts.has(feature.id)) add(brickEnds, width / 2, height / 2, width + 0.06, height, 0.26);
          continue;
        }
        if (library && followsDoorWall && span[0] >= -7.99 && span[1] <= 7.99) continue;
        const passesDoor = followsDoorWall && span[0] < 1.48 && span[1] > -1.48;
        const openingTop = library ? details.libraryApproach.rise + InteriorLayout.doorTop + 0.05 : 2.75;
        const openingBase = library ? details.libraryApproach.rise - 0.12 : 0;
        const bays = Math.max(2, Math.round(width / 3.6));
        const depth = library ? 0.58 : 1.95;
        for (let floor = 0; floor < floors; floor++) {
          const base = floor * level;
          const belt = base + level;
          const center = followsDoorWall
            ? (width * (0 - entranceEnds[0][0])) / (entranceEnds[1][0] - entranceEnds[0][0] || 1)
            : 0;
          const runs =
            passesDoor && belt >= openingBase && belt - 0.55 <= openingTop
              ? [
                  [0, center - 1.53],
                  [center + 1.53, width],
                ]
              : [[0, width]];
          for (const [a, b] of runs) {
            if (b - a < 0.12) continue;
            add(slabs, (a + b) / 2, belt - 0.18, b - a + 0.075, 0.31, depth + 0.21);
            add(sills, (a + b) / 2, belt - 0.374, b - a + 0.076, 0.112, depth + 0.23);
            if (academic) add(spandrels, (a + b) / 2, belt + 0.026, b - a + 0.072, 0.26, depth + 0.19);
          }
          if (!floor || library) continue;
          const rail = (alongPos, py, rw, rh) => {
            const offset = depth / 2 - 0.045;
            for (const face of [-1, 1]) {
              if (front && face * (dx * entrance.ny - dy * entrance.nx) > 0) continue;
              rails.push([
                x + (dx * alongPos - dy * offset * face) / width,
                py,
                -y - (dy * alongPos + dx * offset * face) / width,
                rw,
                rh,
                0.055,
                angle,
              ]);
            }
          };
          rail(width / 2, base + 0.97, width, 0.065);
          rail(width / 2, base + 0.59, width, 0.041);
          for (let j = 0; j < bays * 4; j++) rail(((j + 0.5) * width) / (bays * 4), base + 0.55, 0.038, 0.82);
        }
        for (let j = 0; j <= bays; j++) {
          const point = j / bays;
          const local = entrance?.local(x + dx * point, y + dy * point);
          if (academic && local && entrance.court && Math.abs(local[0] - entrance.court.exitX) < 1.97 && Math.abs(local[1]) < 1.5) {
            add(piers, point * width, (height + 3.22) / 2, 0.53, height - 3.22, depth);
          } else if (local && Math.abs(local[0]) < 1.66 && Math.abs(local[1]) < 1.2) {
            if (library) {
              if (openingBase > 0.01) add(piers, point * width, openingBase / 2, 0.24, openingBase, depth);
              if (height > openingTop) add(piers, point * width, (height + openingTop) / 2, 0.24, height - openingTop, depth);
            }
          } else {
            add(piers, point * width, height / 2, library ? 0.24 : 0.53, height, depth);
            if (academic) {
              const mx = x + dx * point;
              const my = y + dy * point;
              const extent = depth / 2 - 0.23;
              obstacles.push([mx, my, 0.278, (-dy / width) * extent, (dx / width) * extent]);
            }
          }
        }
      }
    }
    const clay = masonry();
    instBoxes(slabs, clay);
    instBoxes(spandrels, clay);
    instBoxes(piers, clay);
    instBoxes(brickEnds, clay);
    instBoxes(sills, new THREE.MeshStandardMaterial({ color: '#4c5651', roughness: 0.8 }));
    instBoxes(rails, new THREE.MeshStandardMaterial({ color: '#a7a18e', roughness: 0.65 }), false);
  }

  {
    const soffits = [];
    const columns = [];
    const rails = [];
    const lights = [];
    const drains = [];
    const sleeves = [];
    const parapets = [];
    const copings = [];
    const galleryBuildings = new Set([12821731, 12821732, 12824489, 12824485, 12824486, 12824487, 12824488]);
    for (const f of D.features) {
      if (!galleryBuildings.has(f.id)) continue;
      const rings = RINGS(f).map((r) => r.map(P));
      const height = H(f);
      const level = height / FL(f);
      for (const court of rings.slice(1)) {
        for (let i = 1; i < court.length; i++) {
          const [x, y] = court[i - 1];
          const dx = court[i][0] - x;
          const dy = court[i][1] - y;
          const length = Math.hypot(dx, dy);
          const layout = indoorLayouts.get(f.id);
          const rear = layout?.court && Math.min(layout.local(x, y)[1], layout.local(x + dx, y + dy)[1]) > 41;
          if (length < (rear ? 1 : 5)) continue;
          const ux = dx / length;
          const uy = dy / length;
          const sign = inPoly(x + dx / 2 - uy * 0.5, y + dy / 2 + ux * 0.5, [court]) ? 1 : -1;
          const nx = -uy * sign;
          const ny = ux * sign;
          const angle = Math.atan2(dy, dx);
          const bays = Math.max(1, Math.round(length / 3.7));
          function add(list, alongPos, offset, pz, w, h, d) {
            list.push([x + ux * alongPos + nx * offset, pz, -y - uy * alongPos - ny * offset, w, h, d, angle]);
          }
          if (rear) {
            for (let j = 0; j < bays; j++) {
              const u = ((j + 0.18) * length) / bays;
              const [cx, cz] = layout.local(x + ux * u + nx * 0.94, y + uy * u + ny * 0.94);
              if (Math.abs(cx) < (cz < layout.court.back + 0.25 ? 4.1 : 1.58)) continue;
              add(columns, u, 0.94, level / 2, 0.3, level, 0.3);
              add(soffits, u, 0.94, 0.47, 0.35, 0.94, 0.35);
            }
          }
          for (let floor = 1; floor < FL(f); floor++) {
            const base = floor * level;
            add(soffits, length / 2, 0.51, base - 0.14, length, 0.28, 1.14);
            const academic = [12821731, 12821732, 12824489].includes(f.id);
            add(rails, length / 2, 1.04, base + 0.88, length, 0.06, 0.065);
            if (academic) {
              add(parapets, length / 2, 1.08, base + 0.22, length, 0.45, 0.14);
              add(copings, length / 2, 1.08, base + 0.46, length, 0.075, 0.2);
              for (let j = 0; j < bays * 3; j++) add(rails, ((j + 0.5) * length) / (bays * 3), 1.04, base + 0.68, 0.036, 0.42, 0.045);
            } else {
              for (let j = 0; j < bays * 7; j++) add(rails, ((j + 0.5) * length) / (bays * 7), 1.04, base + 0.46, 0.036, 0.84, 0.045);
            }
            for (let j = 0; j < bays; j++) {
              add(columns, ((j + 0.18) * length) / bays, 0.94, base + level / 2, 0.3, level, 0.3);
              add(lights, ((j + 0.66) * length) / bays, 0.48, base - 0.32, 0.58, 0.07, 0.19);
            }
          }
          if (length > 14) {
            const nearEnd = length - 0.55;
            add(drains, nearEnd, 0.085, height / 2, 0.115, height, 0.115);
            for (let li = 0; li < FL(f); li++) add(sleeves, nearEnd, 0.085, li * level + 0.55, 0.17, 0.085, 0.17);
          }
        }
      }
    }
    instBoxes(soffits, plinthM);
    instBoxes(columns, parM);
    instBoxes(parapets, details.campusClay());
    instBoxes(copings, plinthM);
    instBoxes(rails, new THREE.MeshStandardMaterial({ color: '#bdbfb2', roughness: 0.65 }), false);
    const pipeMaterial = new THREE.MeshStandardMaterial({ color: '#686b60', roughness: 0.8 });
    instBoxes(drains, pipeMaterial, false);
    instBoxes(sleeves, pipeMaterial, false);
    instBoxes(lights, new THREE.MeshStandardMaterial({ color: '#d8d7c8', emissive: '#e4d9bc', emissiveIntensity: 0.18 }), false);
  }

  // Street furniture: lamps, benches, hedges, cypresses
  const CAMP = [
    ...D.features,
    ...CTX.features,
    ...WALLS.features,
    ...GROUND.features.filter((f) => f.properties.k === 'water'),
  ].map((f) => {
    const r = RINGS(f).map((q) => q.map(P));
    return [bbox(r[0]), r];
  });
  const inBuilding = (x, y, pad = 0) =>
    CAMP.some(
      ([b, r]) =>
        x >= b[0] - pad &&
        x <= b[1] + pad &&
        y >= b[2] - pad &&
        y <= b[3] + pad &&
        (inPoly(x, y, r) || (pad > 0 && r.some((ring) => ring.some((p, i) => i && distanceToSection([x, y], ring[i - 1], p) < pad))))
    );
  const [cbx0, cby0] = P([77.033205, 28.605982]);
  const [cbx1, cby1] = P([77.042687, 28.6159608]);
  const inCampus = (x, y) => x > cbx0 && x < cbx1 && y > cby0 && y < cby1;

  for (const s of surfacePolys) {
    for (let i = Math.floor(s.b[0] / 32); i <= Math.floor(s.b[1] / 32); i++) {
      for (let j = Math.floor(s.b[2] / 32); j <= Math.floor(s.b[3] / 32); j++) {
        const k = `${i},${j}`;
        if (!surfaceGrid.has(k)) surfaceGrid.set(k, []);
        surfaceGrid.get(k).push(s);
      }
    }
  }
  function indexLane(seg) {
    const [a, b, half] = seg;
    for (let i = Math.floor((Math.min(a[0], b[0]) - half) / 32); i <= Math.floor((Math.max(a[0], b[0]) + half) / 32); i++) {
      for (let j = Math.floor((Math.min(a[1], b[1]) - half) / 32); j <= Math.floor((Math.max(a[1], b[1]) + half) / 32); j++) {
        const k = `${i},${j}`;
        if (!laneGrid.has(k)) laneGrid.set(k, []);
        laneGrid.get(k).push(seg);
      }
    }
  }
  for (const seg of lanes) indexLane(seg);

  function groundSurface(x, y) {
    if (x < gx0 || x > gx1 || y < gy1 || y > gy0) return 0.081;
    const k = `${Math.floor(x / 32)},${Math.floor(y / 32)}`;
    let h = courtSurface(x, y) || forecourtHeight(x, y);
    if (designSlope && Math.abs(x - designSlope.cx) < 10 && Math.abs(y - designSlope.cy) < 10) {
      const { cx, cy, ux, uy } = designSlope;
      const alongV = (x - cx) * ux + (y - cy) * uy;
      const acrossV = (x - cx) * uy - (y - cy) * ux;
      if (Math.abs(alongV) <= 6.72 && acrossV >= -6.48 && acrossV <= 0) h = Math.max(h, 0.054);
    }
    for (const [a, b, half, ly] of laneGrid.get(k) || []) {
      if (distanceToSection([x, y], a, b) <= half && ly > h) h = ly;
    }
    if (h >= 0.05) return h;
    for (const s of surfaceGrid.get(k) || []) {
      if (x >= s.b[0] && x <= s.b[1] && y >= s.b[2] && y <= s.b[3] && inPoly(x, y, s.rings) && s.y > h) h = s.y;
    }
    return h;
  }

  function approachSurface(x, y, currentFoot = 0) {
    const elevated = bridgeSurface(x, y, currentFoot);
    if (elevated !== null) return elevated;
    if (currentFoot > 1.2 || (currentFoot > 0.25 && elevatedWalks.some((s) => distanceToSection([x, y], s.a, s.b) < s.half + 1.2))) {
      return 0;
    }
    if (designSlope) {
      const { cx, cy, ux, uy, start, finish, z, slope } = designSlope;
      const alongV = (x - cx) * ux + (y - cy) * uy;
      const acrossV = (x - cx) * uy - (y - cy) * ux;
      if (alongV >= start && alongV <= finish && Math.abs(acrossV - z) < 0.77) return 0.084 + (alongV - start) * slope;
      if (alongV >= finish && alongV <= 5.75 && acrossV > -2.864 && acrossV < 0) return 0.606;
    }
    const residence = details.residentialHeight(x, y);
    if (residence) return residence;
    const lib = indoorLayouts.get(5260165);
    if (lib) {
      const [lu, lv] = lib.local(x, y);
      const lh = details.entryApproachHeight(lib, lu, lv, currentFoot);
      if (lh) return lh;
    }
    for (const [a, b, dx, dy, nx, ny, half] of doorAprons) {
      if (Math.abs(x - a) > 5 || Math.abs(y - b) > 5) continue;
      const z = (x - a) * nx + (y - b) * ny;
      if (z > 0 && z < 1.95 && Math.abs((x - a) * dx + (y - b) * dy) < half) return 0.18;
    }
    return cafeApronHeight(x, y) || passageHeight(x, y);
  }

  const fixtures = [];
  function nearLane(x, y, r) {
    if (Math.abs(x - adminOrigin[0]) < 45) {
      const p = [x, y];
      const alongV = adminAlong(p);
      if (alongV > -25 - r && alongV < adminLength + 3 + r && Math.abs(adminAcross(p)) < (alongV < 1 ? 12 : 4.2) + r) return true;
    }
    if (elevatedWalks.some((s) => s.y0 !== s.y1 && distanceToSection([x, y], s.a, s.b) < s.half + r + 0.4)) return true;
    return lanes.some(([a, b, half]) => {
      const buffer = half + r;
      if (x < Math.min(a[0], b[0]) - buffer || x > Math.max(a[0], b[0]) + buffer || y < Math.min(a[1], b[1]) - buffer || y > Math.max(a[1], b[1]) + buffer) return false;
      return distanceToSection([x, y], a, b) < buffer;
    });
  }

  function reserve(x, y, r) {
    if (Math.hypot(x - 6.78, y + 104.85) < 5.25 + r) return false;
    if (
      GATES.some((g) => {
        if (g.t !== 'door') return false;
        const [gx, gy] = P(g.c);
        const [dx, dy] = g.d;
        return Math.abs((x - gx) * dx + (y - gy) * dy) < 2.7 + r && Math.abs((x - gx) * dy - (y - gy) * dx) < 8;
      })
    )
      return false;
    const library = indoorLayouts.get(5260165);
    if (library) {
      const [across, alongV] = library.local(x, y);
      if (Math.abs(across) < details.libraryApproach.outer + r && alongV < 0.4 && alongV > details.libraryApproach.bottom - 2 - r) return false;
    }
    if (nearLane(x, y, r)) return false;
    if (fixtures.some(([px, py, pr]) => Math.hypot(px - x, py - y) < pr + r + 0.3)) return false;
    fixtures.push([x, y, r]);
    return true;
  }

  const lamps = [];
  const cyp = [];
  for (const [c, w] of roads.concat(paths)) {
    let side = 1;
    const isPath = w < 5;
    along(c, isPath ? 25 : 34, (x, y, ux, uy) => {
      const o = w / 2 + (isPromenade(c) ? 1.52 : 0.6);
      const X = x - uy * o * side;
      const Y = y + ux * o * side;
      side = -side;
      if (inCampus(X, Y) && !inBuilding(X, Y, 0.8) && Math.hypot(X + 64, Y + 125) > 10 && reserve(X, Y, 0.26)) {
        lamps.push([X, Y]);
        obstacles.push([X, Y, 0.11]);
      }
    });
    if (isPath && !isPromenade(c)) {
      along(c, 9, (x, y, ux, uy) => {
        for (const s of [1, -1]) {
          const o = w / 2 + 1.5;
          const X = x - uy * o * s;
          const Y = y + ux * o * s;
          if (rnd() < 0.45 && inCampus(X, Y) && !inBuilding(X, Y, 1.5) && reserve(X, Y, 0.56)) {
            cyp.push([X, Y, 2.4 + rnd() * 1.4]);
          }
        }
      });
    }
  }
  {
    const gate = GATES.find((g) => g.name === 'NSUT Main Gate');
    const [gx, gy] = P(gate.c);
    const [a, b] = gate.d;
    const kept = cyp
      .map(([x, y, h]) => [x, y, h, rnd() * 6])
      .filter(([x, y]) => {
        const alongV = (x - gx) * a + (y - gy) * b;
        const out = (y - gy) * a - (x - gx) * b;
        return Math.abs(alongV) > 16.8 || out < 0 || out > 14.5;
      });
    cyp.length = 0;
    for (const tree of kept) {
      obstacles.push([tree[0], tree[1], 0.3]);
      cyp.push(tree);
    }
  }

  const lampM = new THREE.MeshStandardMaterial({ color: '#1e3a2b', roughness: 0.5, metalness: 0.4 });
  if (lamps.length) {
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.1, 4.2, 8), lampM, lamps.length);
    const head = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.14, 0.55, 8), headM, lamps.length);
    const cap = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 0.25, 8), lampM, lamps.length);
    lamps.forEach(([x, y], i) => {
      o3.rotation.set(0, 0, 0);
      o3.scale.set(1, 1, 1);
      o3.position.set(x, 2.1, -y);
      o3.updateMatrix();
      post.setMatrixAt(i, o3.matrix);
      o3.position.set(x, 4.45, -y);
      o3.updateMatrix();
      head.setMatrixAt(i, o3.matrix);
      o3.position.set(x, 4.85, -y);
      o3.updateMatrix();
      cap.setMatrixAt(i, o3.matrix);
    });
    post.castShadow = true;
    S.add(spatialBatch(post, 385), spatialBatch(head, 380), spatialBatch(cap, 360));
  }

  const poolM = new THREE.MeshBasicMaterial({
    map: tex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,210,140,1)');
      gr.addColorStop(0.4, 'rgba(255,190,110,.45)');
      gr.addColorStop(1, 'rgba(255,170,90,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0,
    toneMapped: false,
  });
  let lampPools = null;
  if (lamps.length) {
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolM, lamps.length);
    lamps.forEach(([x, y], i) => {
      o3.position.set(x, 0.12, -y);
      o3.rotation.set(0, 0, 0);
      o3.scale.set(11, 1, 11);
      o3.updateMatrix();
      im.setMatrixAt(i, o3.matrix);
    });
    im.renderOrder = 2;
    lampPools = im;
    S.add(spatialBatch(im, 320));
  }

  if (cyp.length) {
    const im = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.44, 8, 6).scale(1, 1.13, 1),
      new THREE.MeshStandardMaterial({ map: leafTex, color: '#6f8f5a', roughness: 1 }),
      cyp.length
    );
    cyp.forEach(([x, y, h, angle], i) => {
      o3.rotation.set(0, angle, 0);
      o3.position.set(x, h / 2, -y);
      o3.scale.set(1, h, 1);
      o3.updateMatrix();
      im.setMatrixAt(i, o3.matrix);
    });
    im.castShadow = im.receiveShadow = true;
    S.add(spatialBatch(im, 480));
  }

  const hedges = [];
  {
    const W0 = GROUND.features.find((f) => f.properties.k === 'water');
    let fc = null;
    let fr = 0;
    if (W0) {
      const r = W0.geometry.coordinates[0].map(P);
      const [x0, x1, y0, y1] = bbox(r);
      fc = [(x0 + x1) / 2, (y0 + y1) / 2];
      fr = Math.sqrt(area(r) / Math.PI);
    }
    const benches = [];
    for (const [c, w] of paths) {
      along(c, 45, (x, y, ux, uy) => {
        const o = w / 2 + (isPromenade(c) ? 1.95 : 0.9);
        const X = x - uy * o;
        const Y = y + ux * o;
        if (rnd() < 0.5 && (!fc || Math.hypot(X - fc[0], Y - fc[1]) > fr + 13) && inCampus(X, Y) && !inBuilding(X, Y, 1)) {
          benches.push([X, Y, Math.atan2(-ux, uy)]);
        }
      });
      if (fc && !isPromenade(c)) {
        along(c, 3.2, (x, y, ux, uy) => {
          for (const s of [1, -1]) {
            const o = w / 2 + 0.45;
            const X = x - uy * o * s;
            const Y = y + ux * o * s;
            const d = Math.hypot(X - fc[0], Y - fc[1]);
            if (
              d < 80 &&
              Math.abs(Y - 0.29 * X + 106.7) > 5 &&
              d > fr + 11 &&
              reserve(X, Y, 0.32) &&
              !inBuilding(X, Y, 1) &&
              !lamps.some(([lx, ly]) => Math.hypot(lx - X, ly - Y) < 1.2)
            ) {
              obstacles.push([X, Y, 0.3, ux * 1.25, uy * 1.25]);
              hedges.push([X, 0.4, -Y, 3.1, 0.8, 0.6, Math.atan2(uy, ux)]);
            }
          }
        });
      }
    }
    const stone = new THREE.MeshStandardMaterial({ color: '#8a4b3a', roughness: 0.85 });
    const seat = [];
    const back = [];
    const leg = [];
    for (const [x, y, f] of benches) {
      if (!reserve(x, y, 0.78)) continue;
      const fx = Math.cos(f);
      const fy = Math.sin(f);
      const ry = Math.atan2(fy, fx) + Math.PI / 2;
      obstacles.push([x, y, 0.28, fy * 0.72, -fx * 0.72]);
      restSpots.push([x, y, Math.atan2(-fx, fy), 0.45 + 0.1 / 2]);
      seat.push([x, 0.45, -y, 1.9, 0.1, 0.5, ry]);
      back.push([x - fx * 0.24, 0.75, -(y - fy * 0.24), 1.9, 0.5, 0.08, ry]);
      for (const s of [-1, 1]) leg.push([x + fy * s * 0.75, 0.22, -(y - fx * s * 0.75), 0.12, 0.44, 0.45, ry]);
    }
    instBoxes(seat, stone);
    instBoxes(back, stone);
    instBoxes(leg, stone);
    instBoxes(hedges, new THREE.MeshStandardMaterial({ map: leafTex, color: '#7a9a5c', roughness: 1 }));
  }

  // Advance PRNG by walker sample budget so seeded colours match campus.html
  {
    const pathLines = paths
      .map(([c]) => {
        const p = c.map(P);
        const cum = [0];
        for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
        return { p, cum, promenade: isPromenade(c), L: cum[cum.length - 1] };
      })
      .filter((l) => l.L > 25 && l.p.some(([x, y]) => inCampus(x, y)));
    const wCount = Math.min(75, pathLines.length);
    for (let i = 0; i < wCount * 8; i++) rnd();
  }

  // Parked cars in OSM parking areas (~60% occupancy)
  let nCars = 0;
  {
    const cars = [];
    for (const f of GROUND.features) {
      if (f.properties.k !== 'parking' || f.geometry.type !== 'Polygon') continue;
      const r = f.geometry.coordinates.map((q) => q.map(P));
      const o = r[0];
      let bi = 0;
      let bl = 0;
      for (let i = 1; i < o.length; i++) {
        const L = Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]);
        if (L > bl) {
          bl = L;
          bi = i;
        }
      }
      const a = Math.atan2(o[bi][1] - o[bi - 1][1], o[bi][0] - o[bi - 1][0]);
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const xs = o.map((p) => p[0] * ux + p[1] * uy);
      const ys = o.map((p) => -p[0] * uy + p[1] * ux);
      for (let u = Math.min(...xs) + 3; u <= Math.max(...xs) - 3; u += 3.2) {
        for (let v = Math.min(...ys) + 4; v <= Math.max(...ys) - 4; v += 7.5) {
          const x = u * ux - v * uy;
          const y = u * uy + v * ux;
          if (inPoly(x, y, r) && !inBuilding(x, y, 2.5) && rnd() < 0.6) cars.push([x, y, a + Math.PI / 2]);
        }
      }
    }
    const CARC = ['#e5e7eb', '#d1d5db', '#9ca3af', '#4b5563', '#27272a', '#b91c1c', '#1d4ed8', '#c29b61', '#15803d', '#ffffff'];
    function parkedShell(paint) {
      const pos = [];
      const rgb = [];
      const colour = new THREE.Color();
      function tri(a, b, c, tint) {
        pos.push(...a, ...b, ...c);
        colour.setHex(tint);
        for (let i = 0; i < 3; i++) rgb.push(colour.r, colour.g, colour.b);
      }
      function band(bottom, top, tint, cap = true) {
        const ring = ([y, w, f, b, r]) => [
          [-w + r, y, f],
          [w - r, y, f],
          [w, y, f + r],
          [w, y, b - r],
          [w - r, y, b],
          [-w + r, y, b],
          [-w, y, b - r],
          [-w, y, f + r],
        ];
        const a = ring(bottom);
        const b = ring(top);
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          tri(a[i], b[i], a[j], tint);
          tri(a[j], b[i], b[j], tint);
        }
        if (cap) for (let i = 1; i < 7; i++) tri(b[0], b[i + 1], b[i], tint);
      }
      const unit = new THREE.BoxGeometry().toNonIndexed();
      const verts = unit.attributes.position;
      function detail(x, y, z, w, h, d, tint) {
        colour.setHex(tint);
        for (let i = 0; i < verts.count; i++) {
          pos.push(x + w * verts.getX(i), y + h * verts.getY(i), z + d * verts.getZ(i));
          rgb.push(colour.r, colour.g, colour.b);
        }
      }
      const sill = [0.94, 0.839, -1.26, 1.74, 0.135];
      const roof = [1.481, 0.684, -0.58, 1.29, 0.097];
      if (paint) {
        band([0.24, 0.671, -1.83, 1.83, 0.16], [0.664, 0.72, -1.86, 1.86, 0.11], 0xbabbbb, false);
        band([0.659, 0.875, -2.09, 2.09, 0.16], [0.858, 0.859, -2.045, 2.065, 0.18], 0xffffff);
        band([0.854, 0.855, -2.01, 2.05, 0.16], [0.944, 0.839, -1.25, 1.73, 0.136], 0xffffff);
        band(roof, [1.55, 0.631, -0.512, 1.21, 0.129], 0xffffff);
        for (const s of [-1, 1]) {
          detail(s * 0.777, 0.459, 0, 0.174, 0.407, 1.906, 0xececec);
          band(
            [0.248, 0.831, s * 1.89 - 0.145, s * 1.89 + 0.145, 0.137],
            [0.662, 0.87, s * 1.89 - 0.2, s * 1.89 + 0.2, 0.16],
            0xededed,
            false
          );
        }
      } else {
        const graphite = 0x202629;
        band(sill, roof, 0x223548, false);
        band([0.926, 0.853, -1.281, 1.776, 0.136], [0.974, 0.84, -1.24, 1.735, 0.131], graphite, false);
        detail(0, 0.543, -2.074, 0.76, 0.166, 0.051, graphite);
        detail(0, 0.537, 2.074, 0.439, 0.132, 0.05, graphite);
        detail(0, 0.74, -2.09, 0.708, 0.094, 0.024, graphite);
        detail(0, 0.742, -2.105, 0.082, 0.06, 0.008, 0xa8a5a1);
        for (const s of [-1, 1]) {
          detail(0, 0.399, 2.056 * s, 1.38, 0.081, 0.074, graphite);
          detail(0, 0.533, s * 2.101, 0.372, 0.086, 0.008, 0xe2e1d8);
          detail(s * 0.557, 0.741, -2.075, 0.342, 0.118, 0.049, 0x646c74);
          detail(s * 0.557, 0.753, -2.1, 0.313, 0.081, 0.009, 0xb2c4ce);
          detail(s * 0.689, 0.742, -2.108, 0.045, 0.071, 0.008, 0xd99a47);
          detail(s * 0.586, 0.779, 2.063, 0.333, 0.159, 0.057, 0xb92623);
          detail(s * 0.566, 0.75, 2.094, 0.208, 0.041, 0.009, 0xffab54);
          detail(s * 0.851, 1.024, -0.856, 0.16, 0.109, 0.158, graphite);
          for (const z of [-0.595, 0.742]) detail(s * 0.867, 0.79, z, 0.022, 0.031, 0.172, 0x9ea4a4);
          detail(s * 0.864, 0.457, 0.168, 0.009, 0.41, 0.009, graphite);
          detail(s * 0.866, 0.299, 0, 0.011, 0.039, 1.866, graphite);
          const x = s * 0.843;
          const x2 = s * 0.691;
          tri([x, 0.95, 0.11], [x2, 1.49, 0.11], [x, 0.95, 0.226], graphite);
          tri([x, 0.95, 0.226], [x2, 1.49, 0.11], [x2, 1.49, 0.226], graphite);
        }
        for (const s of [-1, 1]) detail(s * 0.345, 1.004, -1.187, 0.516, 0.018, 0.012, graphite);
      }
      unit.dispose();
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
      geo.computeVertexNormals();
      return geo;
    }
    if (cars.length) {
      const body = new THREE.InstancedMesh(
        parkedShell(true),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.43, metalness: 0.22 }),
        cars.length
      );
      const cab = new THREE.InstancedMesh(
        parkedShell(false),
        new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.34, metalness: 0.24 }),
        cars.length
      );
      cab.material.customProgramCacheKey = () => 'nsut-parked-glass';
      cab.material.onBeforeCompile = (s) => {
        s.uniforms.parkSky = { value: surface('sky') };
        s.uniforms.parkAngle = skyYaw;
        s.uniforms.parkDay = skyU.light;
        s.vertexShader =
          'varying float glassHeight;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nglassHeight = smoothstep(.94, 1.48, transformed.y);');
        s.fragmentShader =
          'uniform sampler2D parkSky; uniform float parkAngle, parkDay; varying float glassHeight;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `if (diffuseColor.b - diffuseColor.r > .034 && glassHeight > 0.) {
              vec3 dir = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
              vec2 skyUv = vec2(.5 - (atan(dir.z, dir.x) + parkAngle) / 6.283185, .5 + asin(clamp(dir.y, -1., 1.)) / 3.141593);
              vec3 skyColour = texture2D(parkSky, skyUv).rgb;
              outgoingLight = outgoingLight * (.34 + .42 * glassHeight) + skyColour * skyColour * parkDay * (.012 + .26 * glassHeight) * vec3(.72, .85, 1.);
            }
            #include <opaque_fragment>`
          );
      };
      const shade = tex(64, 128, (g) => {
        for (let i = 0; i < 10; i++) {
          g.fillStyle = 'rgba(17,17,18,.11)';
          g.fillRect(i, 2 * i, 64 - 2 * i, 128 - 4 * i);
        }
      });
      const contact = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(2.53, 5.4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
        cars.length
      );
      const tires = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.316, 0.316, 0.21, 14).rotateZ(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#222426', roughness: 0.91 }),
        cars.length * 4
      );
      const alloy = tex(128, 128, (g) => {
        g.translate(64, 64);
        function disc(r, c) {
          g.fillStyle = c;
          g.beginPath();
          g.arc(0, 0, r, 0, 2 * Math.PI);
          g.fill();
        }
        disc(64, '#52555a');
        disc(60, '#d4d3cb');
        disc(53, '#34373a');
        for (let i = 0; i < 8; i++) {
          g.rotate(Math.PI / 4);
          g.fillStyle = '#838990';
          g.fillRect(-10, 6, 19, 50);
          g.fillStyle = '#cbcaca';
          g.fillRect(-8, 6, 13, 50);
        }
        disc(20, '#6a7076');
        disc(15, '#afaead');
        disc(9, '#424647');
      });
      const hubs = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.178, 0.178, 0.22, 12).rotateZ(Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: alloy, metalness: 0.34, roughness: 0.52 }),
        cars.length * 4
      );
      tires.geometry.computeBoundingBox();
      const axleHeight = 0.045 - tires.geometry.boundingBox.min.y;
      let tireIndex = 0;
      cars.forEach(([x, y, a], i) => {
        for (const side of [-0.826, 0.826]) {
          for (const axle of [-1.34, 1.34]) {
            o3.rotation.set(0, a, 0);
            o3.scale.set(1, 1, 1);
            o3.position.set(x + side * Math.cos(a) + axle * Math.sin(a), axleHeight, -y - side * Math.sin(a) + axle * Math.cos(a));
            o3.updateMatrix();
            tires.setMatrixAt(tireIndex, o3.matrix);
            hubs.setMatrixAt(tireIndex++, o3.matrix);
          }
        }
        obstacles.push([x, y, 0.89, 1.26 * Math.sin(a), -1.26 * Math.cos(a)]);
        o3.position.set(x, 0, -y);
        o3.scale.y = 1 + 0.056 * Math.sin(i * 14.73);
        o3.rotation.y = a + (i % 3 ? 0 : Math.PI);
        o3.updateMatrix();
        body.setMatrixAt(i, o3.matrix);
        cab.setMatrixAt(i, o3.matrix);
        body.setColorAt(i, col.set(CARC[(rnd() * CARC.length) | 0]));
        o3.position.y = 0.049;
        o3.updateMatrix();
        contact.setMatrixAt(i, o3.matrix);
      });
      body.castShadow = cab.castShadow = true;
      body.receiveShadow = cab.receiveShadow = true;
      S.add(spatialBatch(body), spatialBatch(cab), spatialBatch(tires, 230), spatialBatch(hubs, 175), spatialBatch(contact, 165));
      nCars = cars.length;
    }
  }

  // Trees (Meta/WRI canopy) & shrubs & palms
  const pts = TREES_RAW.map((t) => ({ ...t, x: P(t.c)[0], y: P(t.c)[1] }));
  const trunkMat = new THREE.MeshStandardMaterial(mapped('bark', 1, 3, 0.72, '#b2a596'));
  {
    const roots = pts
      .map(({ x, y }) => [x, y, 0.68])
      .concat(cyp.map(([x, y]) => [x, y, 0.59]))
      .filter(([x, y]) => groundSurface(x, y) === 0.045);
    if (roots.length) {
      const soil = tex(128, 128, (g) => {
        const fill = g.createRadialGradient(64, 64, 7, 64, 64, 64);
        fill.addColorStop(0, '#302318');
        fill.addColorStop(0.7, '#735d3d');
        fill.addColorStop(0.88, '#685537');
        fill.addColorStop(0.9, '#b4ab94');
        fill.addColorStop(1, '#847c6a');
        g.fillStyle = fill;
        g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 760; i++) {
          const t = i * 2.4;
          const r = 56 * Math.sqrt(i / 760);
          g.fillStyle = i % 3 ? '#34261855' : '#a79d6855';
          g.fillRect(64 + r * Math.cos(t), 64 + r * Math.sin(t), 1 + (i % 3), 2);
        }
      });
      const beds = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: soil, roughness: 1 }), roots.length);
      roots.forEach(([x, y, r], i) => {
        o3.rotation.set(0, 0, 0);
        o3.position.set(x, 0.048, -y);
        o3.scale.set(r * (1 + 0.06 * (i % 4)), 1, r * (0.94 + 0.05 * (i % 3)));
        o3.updateMatrix();
        beds.setMatrixAt(i, o3.matrix);
      });
      beds.receiveShadow = true;
      S.add(spatialBatch(beds, 175));
    }
  }
  details.clearNorthGateSign(pts, GATES.find((g) => g.name === 'NSUT North Gate'));

  const blob = new THREE.SphereGeometry(1, mobile ? 6 : 10, mobile ? 4 : 7);
  {
    const p = blob.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + 0.13 * Math.sin(v.x * 5.1 + v.y * 3.3) + 0.1 * Math.sin(v.z * 6.7 - v.x * 2.9) + 0.08 * Math.sin(v.y * 9.1 + v.z * 4.2);
      p.setXYZ(i, v.x * n, v.y * n, v.z * n);
    }
    blob.computeVertexNormals();
  }
  const leafUV = blob.attributes.uv;
  for (let i = 0; i < leafUV.count; i++) leafUV.setXY(i, leafUV.getX(i) * 5, leafUV.getY(i) * 2.5);
  const crownMaterial = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 1 });
  crownMaterial.customProgramCacheKey = () => 'nsut-tree-crown';
  crownMaterial.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying float canopyLight;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncanopyLight = .43 + .58 * smoothstep(-1., .84, transformed.y);');
    s.fragmentShader =
      'varying float canopyLight;\n' +
      s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= canopyLight;');
  };
  const crown = new THREE.InstancedMesh(blob, crownMaterial, pts.length * 2);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.28, 1, 7), trunkMat, pts.length);
  const fashionEntrance = indoorLayouts.get(952148766);
  pts.forEach((t, i) => {
    const before = seed;
    const point = fashionEntrance?.local(t.x, t.y);
    const entranceTree = point && Math.abs(point[0]) < 8 && point[1] < 0 && point[1] > -11;
    const th = entranceTree ? Math.max(0, 3.97, t.h * 0.54) : Math.max(0, t.h * 0.36);
    const ch = Math.max(0, entranceTree ? 1.36 : 0, t.h - th);
    const r = t.r;
    for (let k = 0; k < 2; k++) {
      const ox = k ? (rnd() - 0.5) * r * 0.9 : 0;
      const oz = k ? (rnd() - 0.5) * r * 0.9 : 0;
      const s = k ? 0.7 : 1;
      o3.position.set(t.x + ox, th + ch * (k ? 0.62 : 0.48), -t.y + oz);
      o3.rotation.set(0, rnd() * 6, 0);
      o3.scale.set(r * s, ch * 0.55 * s, r * s);
      o3.updateMatrix();
      crown.setMatrixAt(i * 2 + k, o3.matrix);
      crown.setColorAt(i * 2 + k, col.setHSL(0.235 + rnd() * 0.076, 0.25 + rnd() * 0.21, 0.45 + rnd() * 0.235));
    }
    o3.position.set(t.x, th / 2 + 0.3, -t.y);
    o3.rotation.set(0, 0, 0);
    o3.scale.set(1, th + 0.6, 1);
    o3.updateMatrix();
    trunk.setMatrixAt(i, o3.matrix);
    obstacles.push([t.x, t.y, 0.28]);
    if (t.ref) seed = before;
  });
  trunk.receiveShadow = crown.receiveShadow = true;
  crown.castShadow = trunk.castShadow = !mobile;
  S.add(spatialBatch(crown, 148, new THREE.IcosahedronGeometry(1, 0)), spatialBatch(trunk, 445));

  // Crossed spray leaves, promenade palms & hedge shrubs
  {
    const spray = tex(512, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 85; i++) {
        const angle = rnd() * 2 * Math.PI;
        const radius = Math.sqrt(rnd()) * 199;
        const x = 256 + Math.sin(angle) * radius;
        const y = 254 + Math.cos(angle) * radius;
        const shade = 16 + Math.floor(rnd() * 19);
        for (let j = 0; j < 150; j++) {
          const t = rnd() * Math.PI * 2;
          const r = Math.sqrt(rnd()) * 45;
          g.fillStyle = `hsl(${74 + rnd() * 24}, ${26 + rnd() * 20}%, ${shade + rnd() * 12}%)`;
          g.beginPath();
          g.ellipse(x + Math.sin(t) * r, y + Math.cos(t) * r, 2 + rnd() * 5, 1.5 + rnd() * 2.4, t, 0, 7);
          g.fill();
        }
      }
    });
    const pathGarden = details.campusGarden(S, 610951, true);
    const clusters = [];
    const blooms = [];
    const pots = [];
    const lips = [];
    const soil = [];
    const shade = [];
    const limbs = [];
    const palmTrunks = [];
    const palmCollars = [];
    const palmCrowns = [];
    const foliage = new THREE.MeshStandardMaterial({ map: spray, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 1 });
    const petalTex = tex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 38; i++) {
        const ang = rnd() * 2 * Math.PI;
        const rad = Math.sqrt(rnd()) * 44;
        const x = 64 + Math.cos(ang) * rad;
        const y = 64 + Math.sin(ang) * rad;
        g.fillStyle = `rgba(255,252,250,${(0.76 + rnd() * 0.24).toFixed(2)})`;
        for (let p = 0; p < 5; p++) {
          const pa = p * 1.256 + rnd() * 0.25;
          g.beginPath();
          g.ellipse(x + Math.cos(pa) * 6, y + Math.sin(pa) * 6, 6.5, 4.2, pa, 0, 7);
          g.fill();
        }
        g.fillStyle = 'rgba(255,232,120,.9)';
        g.beginPath();
        g.arc(x, y, 2.8, 0, 7);
        g.fill();
      }
    });
    const bloomMat = new THREE.MeshStandardMaterial({ map: petalTex, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.88 });
    const bloomColors = [0xd94670, 0xc83545, 0xf0be35, 0xe86238, 0xf4ede0, 0xa84cb2];
    const potColors = [0x254b33, 0x9d563d];
    const lipColors = [0x2f5c3f, 0xbd7954];
    const cluster = (x, h, z, w, size, rotation, tilt = 0, color) => clusters.push([x, h, z, w, size, rotation, tilt, color]);
    const addBloom = (x, h, z, w, size, color) => {
      for (let j = 0; j < 2; j++) blooms.push([x, h, z, w, size, j * Math.PI * 0.5 + rnd() * 0.5, (rnd() - 0.5) * 0.45, color]);
    };
    function makePalmCrownGeo() {
      const fronds = [];
      for (let i = 0; i < 10; i++) fronds.push({ ang: i * ((Math.PI * 2) / 10) + (rnd() - 0.5) * 0.14, reach: 1.38 + rnd() * 0.22, lift: 0.52 + rnd() * 0.08, drop: 0.74 });
      for (let i = 0; i < 7; i++) fronds.push({ ang: (i + 0.5) * ((Math.PI * 2) / 7) + (rnd() - 0.5) * 0.16, reach: 0.96 + rnd() * 0.18, lift: 0.92 + rnd() * 0.1, drop: 0.46 });
      for (let i = 0; i < 4; i++) fronds.push({ ang: i * ((Math.PI * 2) / 4) + 0.3, reach: 0.54 + rnd() * 0.14, lift: 0.99, drop: 0.18 });
      return [details.archFronds(fronds, mobile ? 6 : 9), details.archFronds(fronds, 3)];
    }
    function addWalkwayPalm(x, y, height, crownScale = 1) {
      const z = -y;
      const shaftH = height - 0.75 * crownScale;
      palmTrunks.push([x, 0.081 + shaftH * 0.44, z, crownScale * 0.95, shaftH * 0.88, rnd() * 6, 0]);
      palmCollars.push([x, 0.081 + shaftH * 0.9, z, crownScale, 0.48 * crownScale, 0, 0]);
      palmCrowns.push([x, 0.081 + shaftH + 0.12 * crownScale, z, crownScale, crownScale, rnd() * 6, 0]);
      shade.push([x, 0.085, z, crownScale * 2.9, crownScale * 2.9, 0, -Math.PI / 2]);
      obstacles.push([x, y, 0.12]);
    }
    function plant(x, y, height, diameter, potIdx, bloomCol) {
      const z = -y;
      const pc = potColors[potIdx % 2];
      const lc = lipColors[potIdx % 2];
      pots.push([x, 0.255, z, 0.96, 0.96, rnd() * 6, 0, pc]);
      lips.push([x, 0.47, z, 0.96, 0.96, 0, 0, lc]);
      soil.push([x, 0.482, z, 0.96, 0.96, 0, 0]);
      shade.push([x, 0.087, z, 0.82, 0.82, 0, -Math.PI / 2]);
      const tiers = height > 1.2 ? 3 : height > 0.7 ? 2 : 1;
      for (let i = 0; i < tiers; i++) {
        const scale = (1 - i * 0.145) * (0.87 + rnd() * 0.19);
        const sx = x + (rnd() - 0.5) * 0.054;
        const sz = z + (rnd() - 0.5) * 0.054;
        const h = height * (0.284 + rnd() * 0.024);
        const width = diameter * scale * (height > 1 ? 0.395 : 0.455);
        for (let j = 0; j < 2; j++) cluster(sx, 0.465 + height * (0.21 + i * 0.24), sz, width, h, (i * 0.79 + j * 0.5) * Math.PI + rnd() * 0.25, (rnd() - 0.5) * 0.25);
        if (bloomCol && i === tiers - 1) addBloom(sx, 0.475 + height * (0.21 + i * 0.24), sz, width * 0.85, h * 0.82, bloomCol);
      }
    }
    let potSeq = 0;
    const nearBench = (px, py) => restSpots.some(([bx, by, a]) => Math.hypot(bx - Math.sin(a) * 0.88 - px, by + Math.cos(a) * 0.88 - py) < 1.25 || Math.hypot(bx - px, by - py) < 1.15);
    const pb = (-73.9 * Math.PI) / 180;
    const px0 = -64 - Math.sin(pb) * 8.6 - Math.cos(pb) * 3.04;
    const py0 = -125.32 + Math.cos(pb) * 8.6 - Math.sin(pb) * 3.04;
    const nearPlaque = (px, py) => Math.hypot(px - px0, py - py0) < 2.6 || Math.hypot(px + 58.2, py + 121.2) < 2.8;
    for (const [line] of paths) {
      if (!isPromenade(line)) continue;
      const other = paths.filter(([c]) => isPromenade(c)).flatMap(([c]) => (c === line ? [] : c.map(P)));
      along(line, 11.4, (x, y, ux, uy) => {
        for (const side of [-1, 1]) {
          const offset = side * 1.94;
          const px = x - uy * offset;
          const py = y + ux * offset;
          if (Math.hypot(px - 6.78, py + 104.85) < 10.6) continue;
          const clear = other.every((q, i) => !i || distanceToSection([px, py], other[i - 1], q) > 1.7);
          if (!clear || nearPlaque(px, py)) continue;
          if (!inBuilding(px, py, 0.8)) {
            if (rnd() < 0.72) addWalkwayPalm(px, py, 4.1 + rnd() * 1.4, 0.9 + rnd() * 0.25);
            const idx = potSeq++;
            const bx = px - ux * 1.3;
            const by = py - uy * 1.3;
            if (!nearBench(bx, by) && !nearPlaque(bx, by) && !inBuilding(bx, by, 0.5)) {
              plant(bx, by, 0.55 + rnd() * 0.48, 0.62 + rnd() * 0.26, idx, idx % 3 === 1 ? bloomColors[idx % bloomColors.length] : null);
            }
          }
        }
        for (const side of [-1, 1]) {
          const px = x - uy * side * 3.68;
          const py = y + ux * side * 3.68;
          const alongAdmin = adminAlong([px, py]);
          if (alongAdmin > 0 && alongAdmin < adminLength + 5.2 && Math.abs(adminAcross([px, py])) < 14) continue;
          if (Math.hypot(px - 6.78, py + 104.85) > 13 && !inBuilding(px, py, 1.4) && other.every((q, i) => !i || distanceToSection([px, py], other[i - 1], q) > 3.2)) {
            addWalkwayPalm(px, py, 6.2 + rnd() * 1.6, 1.15 + rnd() * 0.2);
          }
        }
      });
    }
    const fPts = paths.find(([line]) => isPromenade(line))?.[0].map(P);
    const fAngle = fPts ? Math.atan2(fPts.at(-1)[1] - fPts[0][1], fPts.at(-1)[0] - fPts[0][0]) : 0.27;
    if (fountainPoint) {
      const rRing = fountainPoint.geometry.coordinates[0].map(P);
      const [x0, x1, y0, y1] = bbox(rRing);
      const fcx = (x0 + x1) / 2;
      const fcy = (y0 + y1) / 2;
      const fr = Math.sqrt(area(rRing) / Math.PI);
      for (let bay = 0; bay < 4; bay++) {
        const h = fAngle + (bay * Math.PI) / 2 + Math.PI / 4;
        for (const [angOff, radOff, hMin, hSpan, dMin, dSpan, isPalm] of [
          [0, 5.95, 1.25, 0.45, 0.9, 0.25, false],
          [-0.24, 6.1, 0.95, 0.4, 0.85, 0.25, false],
          [0.24, 6.1, 1.05, 0.4, 0.85, 0.25, false],
          [0, 6.85, 4.3, 0.7, 0.95, 0.12, true],
        ]) {
          const a = h + angOff;
          const px = fcx + (fr + radOff) * Math.cos(a);
          const py = fcy + (fr + radOff) * Math.sin(a);
          if (inBuilding(px, py, 0.8)) continue;
          if (isPalm) addWalkwayPalm(px, py, hMin + rnd() * hSpan, 0.95);
          else {
            const idx = potSeq++;
            plant(px, py, hMin + rnd() * hSpan, dMin + rnd() * dSpan, idx, idx % 2 ? bloomColors[idx % bloomColors.length] : null);
          }
        }
      }
    }
    function addTree(x, y, h, r) {
      const z = -y;
      shade.push([x, 0.083, z, 2.4 * r, 2.4 * r, 0, -Math.PI / 2]);
      for (let i = 0; i < 5; i++) {
        const angle = i * 2.4 + rnd() * 0.45;
        const reach = r * (0.54 + rnd() * 0.48);
        const rise = h * (0.23 + rnd() * 0.16);
        const base = h * 0.23;
        const bx = reach * Math.cos(angle);
        const bz = reach * Math.sin(angle);
        const vec = new THREE.Vector3(bx, rise, bz);
        const limb = new THREE.Object3D();
        limb.position.set(x + bx / 2, base + rise / 2, z + bz / 2);
        limb.scale.set(Math.min(1, h / 9), vec.length(), Math.min(1, h / 9));
        limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.normalize());
        limb.updateMatrix();
        limbs.push(limb.matrix);
        for (let j = 0; j < 3; j++) cluster(x + bx, base + rise + h * 0.07, z + bz, r * 1.42, r * 1.24, angle + j * 1.04, j === 2 ? 1.1 : 0.2);
      }
    }
    for (const t of pts) if (Math.abs(t.x) < 150 && Math.abs(t.y + 100) < 95) addTree(t.x, t.y, t.h, t.r);
    for (const [x, y, h] of cyp) {
      if (Math.abs(x) > 175 || Math.abs(y + 100) > 125) continue;
      for (let layer = 0; layer < 3; layer++) {
        for (let j = 0; j < 3; j++) cluster(x, h * (0.24 + 0.265 * layer), -y, 1.34 - 0.32 * layer, h * 0.54, j * 1.04 + layer * 0.57, 0.08);
      }
    }
    for (const [x, h, z, w, , , angle] of hedges) {
      for (let j = 0; j < 6; j++) {
        const off = w * ((j + 0.5) / 6 - 0.5);
        pathGarden.bush(x + off * Math.cos(angle), h + 0.115 + 0.037 * Math.sin(j + x), z - off * Math.sin(angle), 0.45, 0.364, 0.443, [0x678e39, 0x789b43, 0x74903d][j % 3]);
      }
    }
    const tx0 = -55.1;
    const ty0 = -128.4;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.35, 4.8, 12), trunkMat);
    stem.position.set(tx0, 2.4, -ty0);
    stem.castShadow = true;
    S.add(stem);
    obstacles.push([tx0, ty0, 0.35]);
    addTree(tx0, ty0, 11, 5.25);
    for (let i = 0; i < 18; i++) cluster(tx0 + (rnd() - 0.5) * 8, 7 + rnd() * 2, -ty0 + (rnd() - 0.5) * 8, 4.5, 4.8, rnd() * Math.PI, rnd() * 1.45);
    for (const t of pts) {
      if (t.ref === 'design') {
        const before = seed;
        addTree(t.x, t.y, t.h, t.r);
        for (let i = 0; i < 29; i++) {
          const a = 2.4 * i;
          const d = t.r * (0.68 + 0.36 * rnd());
          cluster(t.x + d * Math.cos(a), t.h * (0.48 + 0.39 * rnd()), -t.y + d * Math.sin(a), 3.5, 4.3, rnd() * Math.PI, rnd() * 1.35, [0x8b994e, 0x607444, 0x819751][i % 3]);
        }
        seed = before;
      }
    }
    if (limbs.length) {
      const branches = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.052, 0.15, 1, 6), trunkMat, limbs.length);
      limbs.forEach((m, i) => branches.setMatrixAt(i, m));
      branches.castShadow = true;
      S.add(spatialBatch(branches, 213));
    }
    function instances(items, geometry, material, shadows, range = 214, far = null) {
      if (!items.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      const colored = items.some((it) => it[7] !== undefined);
      items.forEach(([x, h, z, width, height, angle, tilt, tint], i) => {
        o3.position.set(x, h, z);
        o3.scale.set(width, height, width);
        o3.rotation.set(tilt, angle, 0, 'YXZ');
        o3.updateMatrix();
        mesh.setMatrixAt(i, o3.matrix);
        if (colored) mesh.setColorAt(i, col.set(tint ?? 0xffffff));
      });
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      S.add(spatialBatch(mesh, range, far, far ? 11 : 28));
    }
    pathGarden.finish();
    instances(clusters, new THREE.PlaneGeometry(1, 1), foliage, true);
    instances(blooms, new THREE.PlaneGeometry(1, 1), bloomMat, true);
    const ringBark = tex(
      64,
      128,
      (g, w, h) => {
        g.fillStyle = '#867967';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 9) {
          g.fillStyle = 'rgba(78,66,52,.42)';
          g.fillRect(0, y, w, 3);
          g.fillStyle = 'rgba(165,152,135,.22)';
          g.fillRect(0, y + 3, w, 1.5);
        }
      },
      { rep: [1, 4] }
    );
    instances(palmTrunks, new THREE.CylinderGeometry(0.078, 0.125, 1, 9), new THREE.MeshStandardMaterial({ map: ringBark, roughness: 0.88 }), true);
    instances(palmCollars, new THREE.CylinderGeometry(0.092, 0.082, 1, 8), new THREE.MeshStandardMaterial({ color: '#4f7730', roughness: 0.76 }), true);
    const [crownClose, crownDistant] = makePalmCrownGeo();
    instances(
      palmCrowns,
      crownClose,
      new THREE.MeshStandardMaterial({ color: 0x86a55c, map: details.palmBladeMap(), alphaTest: 0.37, vertexColors: true, side: THREE.DoubleSide, roughness: 0.91 }),
      true,
      33,
      crownDistant
    );
    const clayware = details.gardenerClay();
    instances(pots, clayware.body, clayware.material, true, 16, new THREE.CylinderGeometry(0.28, 0.185, 0.43, 10, 1, true));
    instances(lips, clayware.rim, clayware.material, true, 16, new THREE.CylinderGeometry(0.303, 0.298, 0.07, 10, 1, true));
    const earth = new THREE.MeshStandardMaterial({ map: grit, color: '#735b4b', roughness: 1 });
    instances(soil, new THREE.CircleGeometry(0.27, 16).rotateX(-Math.PI / 2), earth, true);
    const soft = tex(128, 128, (g) => {
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(25,18,9,.91)');
      grad.addColorStop(0.33, 'rgba(25,18,9,.52)');
      grad.addColorStop(1, 'rgba(25,18,9,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    });
    instances(shade, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }), false);
  }

  // Reference Entrances, Hostels, Gates, Signage & Walkway Details
  let animateGateWater = () => {};
  details.addResidentialFrontages();
  {
    const insideAny = (x, y) => BLOCK.some(([b, r]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inPoly(x, y, r));
    const entryStone = new THREE.MeshStandardMaterial(mapped('stone', 1.5, 2, 0.35));
    entryStone.color.setRGB(2.35, 2.26, 2.06);
    const glassEntry = tex(512, 512, (g, w, h) => {
      const gradient = g.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, '#7494a6');
      gradient.addColorStop(0.47, '#384f50');
      gradient.addColorStop(0.58, '#233934');
      gradient.addColorStop(1, '#384343');
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
      for (const x of [-180, 52, 248]) {
        g.fillStyle = '#e9ffff13';
        g.beginPath();
        g.moveTo(x, 512);
        g.lineTo(x + 214, 0);
        g.lineTo(x + 289, 0);
        g.lineTo(x + 75, 512);
        g.fill();
      }
      g.fillStyle = '#242e2c';
      for (const x of [0, 248, 498]) g.fillRect(x, 0, 15, h);
      for (const y of [0, 91, 474]) g.fillRect(0, y, w, y === 474 ? 38 : 14);
      g.fillStyle = '#eaecdcb8';
      g.fillRect(0, 249, 512, 11);
      for (const x of [223, 278]) {
        g.fillStyle = '#111e23';
        g.fillRect(x - 2, 215, 15, 103);
        g.fillStyle = '#e0d4b5';
        g.fillRect(x, 217, 8, 97);
      }
    });
    const grille = tex(128, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#262626';
      g.fillRect(0, 0, w, 5);
      g.fillRect(0, h - 5, w, 5);
      g.fillRect(0, h / 2 - 2, w, 4);
      for (let x = 2; x < w; x += 9) g.fillRect(x, 0, 3, h);
    });
    const gateM = new THREE.MeshStandardMaterial({ map: grille, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 });
    const pilM = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.95 });
    const capM = new THREE.MeshStandardMaterial({ color: '#d8cfba', roughness: 0.9 });
    const doorM = new THREE.MeshStandardMaterial({ color: '#4a2f1f', roughness: 0.6 });
    const glassDoorM = new THREE.MeshStandardMaterial({ map: glassEntry, roughness: 0.26, metalness: 0.05 });
    const frameM = capM;
    const add = (geo, mat, x, y, z, ry) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      S.add(m);
      return m;
    };
    const sign = (n) => {
      const tx2 = tex(512, 96, (g, w, h) => {
        g.fillStyle = '#1d3557';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f4efe2';
        g.font = 'bold 44px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(n.toUpperCase(), w / 2, h / 2 + 2, w - 22);
      });
      return new THREE.MeshStandardMaterial({ map: tx2, roughness: 0.6 });
    };
    const gateFootprints = (g) => {
      const [x, y] = P(g.c);
      const [dx, dy] = g.d;
      const W = g.w;
      const ps = g.name ? 1.2 : 0.6;
      const nx = -dy;
      const ny = dx;
      const inn = nx * -x + ny * -y > 0 ? 1 : -1;
      if (g.name === 'NSUT North Gate') {
        const { angle } = details.northGatePose(g);
        const ax = Math.cos(angle);
        const ay = Math.sin(angle);
        return [...[-1, 1].map((side) => [x + (ax * side * (W + ps)) / 2, y + (ay * side * (W + ps)) / 2, ps * 0.52]), details.northGatePanel(g), [x + (ax * W) / 2 + ay * 0.83, y + (ay * W) / 2 - ax * 0.83, 0.065, ay * 0.83, -ax * 0.83]];
      }
      return [-1, 1].flatMap((side) => [
        [x + (dx * side * (W + ps)) / 2, y + (dy * side * (W + ps)) / 2, ps * 0.52],
        [x + dx * side * (W / 2 - 0.1) + (nx * inn * W) / 4, y + dy * side * (W / 2 - 0.1) + (ny * inn * W) / 4, 0.065, (nx * W) / 4, (ny * W) / 4],
      ]);
    };
    gateFootprintsRef = gateFootprints;
    for (const G of GATES) {
      const [x, y] = P(G.c);
      const [dx, dy] = G.d;
      const ry = Math.atan2(dy, dx);
      const W = G.w;
      if (G.t === 'gate' && G.name === 'NSUT North Gate') {
        details.addNorthGate(G);
        continue;
      }
      if (G.t === 'gate') {
        const big = !!G.name;
        const ph = big ? 5 : 2.6;
        const ps = big ? 1.2 : 0.6;
        for (const s of [-1, 1]) {
          add(new THREE.BoxGeometry(ps, ph, ps), pilM, x + dx * s * (W / 2 + ps / 2), ph / 2, -(y + dy * s * (W / 2 + ps / 2)), ry);
          add(new THREE.BoxGeometry(ps + 0.2, 0.2, ps + 0.2), capM, x + dx * s * (W / 2 + ps / 2), ph + 0.1, -(y + dy * s * (W / 2 + ps / 2)), ry);
        }
        const nx = -dy;
        const ny = dx;
        const inn = nx * -x + ny * -y > 0 ? 1 : -1;
        obstacles.push(...gateFootprints(G));
        for (const s of [-1, 1]) {
          const lx = x + dx * s * (W / 2 - 0.1) + (nx * inn * W) / 4;
          const ly = y + dy * s * (W / 2 - 0.1) + (ny * inn * W) / 4;
          add(new THREE.PlaneGeometry(W / 2, 2.1), gateM, lx, 1.1, -ly, ry + Math.PI / 2);
        }
        if (G.name === 'NSUT Main Gate') animateGateWater = details.addMainGate(G);
        else if (big) {
          add(new THREE.BoxGeometry(W + 2 * ps, 1.1, ps * 0.9), pilM, x, ph + 0.55, -y, ry);
          const sm = sign(G.name);
          for (const s of [-1, 1]) {
            const m = add(new THREE.PlaneGeometry(Math.min(W, 8), 1.02), sm, x + nx * s * (ps * 0.45 + 0.02), ph + 0.55, -(y + ny * s * (ps * 0.45 + 0.02)), ry + (s > 0 ? 0 : Math.PI));
            m.rotation.y = Math.atan2(nx * s, -ny * s);
          }
        }
        continue;
      }
      if (isAdminPassageGate(G)) continue;
      let nx = -dy;
      let ny = dx;
      if (insideAny(x + nx * 1.2, y + ny * 1.2)) {
        nx = -nx;
        ny = -ny;
      }
      if (insideAny(x + nx * 1.2, y + ny * 1.2)) continue;
      const library = Math.hypot(x - 101, y + 77) < 2;
      const academic = interiorEntrances.get(G)?.type === 'classroom' || [[-29, -138], [55, -115], [0, -82]].some(([px, py]) => Math.hypot(px - x, py - y) < 2);
      const reveal = library ? 0.44 : academic ? 1.04 : 0.09;
      const dw = G.main ? 2.6 : 1.5;
      const ox = x + nx * reveal;
      const oy = y + ny * reveal;
      const face = Math.atan2(nx, -ny);
      if (!interiorEntrances.has(G)) add(new THREE.BoxGeometry(dw + 0.5, 2.85, reveal + 0.08), frameM, x + (nx * reveal) / 2, 1.42, -(y + (ny * reveal) / 2), ry);
      if (library || academic || G.main) {
        const extent = library ? 8.6 : academic ? 4 : 2.8;
        const apron = add(new THREE.PlaneGeometry(library ? 5.4 : dw + 1.7, extent), entryStone, x + (nx * extent) / 2, 0.073, -(y + (ny * extent) / 2), ry);
        apron.rotation.set(-Math.PI / 2, ry, 0, 'YXZ');
        apron.castShadow = false;
      }
      if (!interiorEntrances.has(G)) add(new THREE.PlaneGeometry(dw, 2.5), G.main ? glassDoorM : doorM, ox + nx * 0.07, 1.36, -(oy + ny * 0.07), face);
      if ((library && interiorEntrances.has(G)) || details.hasReferencePortal(interiorEntrances.get(G)?.id)) continue;
      const cd = G.main ? 2.2 : 1.2;
      canopies.push([x, y, dx, dy, nx, ny, (dw + (G.main ? 2 : 1)) / 2, cd, 2.96]);
      add(new THREE.BoxGeometry(dw + (G.main ? 2 : 1), 0.18, cd), capM, x + (nx * cd) / 2, 3.05, -(y + (ny * cd) / 2), ry);
      if (G.main) for (const s of [-1, 1]) obstacles.push([x + nx * (cd - 0.25) + dx * s * (dw / 2 + 0.7), y + ny * (cd - 0.25) + dy * s * (dw / 2 + 0.7), 0.12]);
      if (G.main) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.12, 0.12, 3, 10), capM, x + nx * (cd - 0.25) + dx * s * (dw / 2 + 0.7), 1.5, -(y + ny * (cd - 0.25) + dy * s * (dw / 2 + 0.7)), 0);
      if (!interiorEntrances.has(G)) {
        add(new THREE.BoxGeometry(dw + 1, 0.18, 1.95), capM, x + nx * 0.975, 0.09, -(y + ny * 0.975), ry);
        doorAprons.push([x, y, dx, dy, nx, ny, (dw + 1) / 2]);
      }
    }
  }

  details.addReferenceEntrances();
  details.addDesignFrontage();
  details.addWalkwayDetails();

  // Campus Plaques
  {
    const trim = new THREE.MeshStandardMaterial({ color: '#213c40', metalness: 0.25, roughness: 0.62 });
    const frames = [];
    function plaque(x, y, z, angle, width, height, heading, caption) {
      const artwork = tex(1024, 320, (ctx, w, h) => {
        ctx.fillStyle = '#103c43';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ebb85c';
        ctx.fillRect(0, 0, 21, h);
        ctx.fillStyle = '#ffd685';
        ctx.font = '600 56px system-ui';
        ctx.fillText(heading, 62, 90, w - 118);
        ctx.fillStyle = '#fffef3';
        ctx.font = 'bold 118px system-ui';
        ctx.fillText(caption, 56, 242, w - 104);
      });
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshStandardMaterial({ map: artwork, roughness: 0.78, emissiveMap: artwork, emissive: 0xffffff, emissiveIntensity: 0.22 })
      );
      panel.rotation.y = angle;
      panel.position.set(x, y, z);
      panel.receiveShadow = true;
      S.add(panel);
      frames.push([x - 0.055 * Math.sin(angle), y, z - 0.055 * Math.cos(angle), width + 0.035, height + 0.035, 0.1, angle]);
    }
    const bearing = (-73.9 * Math.PI) / 180;
    const dx = -Math.sin(bearing);
    const dy = Math.cos(bearing);
    const x = -64 + dx * 8.6 - dy * 3.04;
    const y = -125.32 + dy * 8.6 + dx * 3.04;
    obstacles.push([x, y, 0.09, dy * 0.96, -dx * 0.96]);
    plaque(x, 1.71, -y, bearing, 1.97, 0.67, 'N S U T     /     DWARKA', 'Library     ↑');
    for (const side of [-1, 1]) frames.push([x + dx * 0.09 + dy * side * 0.78, 0.72, -y - dy * 0.09 + dx * side * 0.78, 0.063, 1.48, 0.063, bearing]);
    for (const [f] of campus) {
      const name = M[f.id]?.name ?? f.properties.name;
      if (!name || !(/^(Admin Block|Block [456]|Library Block|Connecting Block)$/.test(name) || /Hostel/.test(name))) continue;
      const outline = RINGS(f).map((r) => r.map(P));
      const door = GATES.filter((g) => g.t === 'door' && outline[0].slice(1).some((b, i) => distanceToSection(P(g.c), outline[0][i], b) < 0.65)).sort((a, b) => Number(b.main) - Number(a.main))[0];
      if (!door || isAdminPassageGate(door) || interiorEntrances.has(door)) continue;
      const [px, py] = P(door.c);
      const [pdx, pdy] = door.d;
      let nx = -pdy;
      let ny = pdx;
      if (inPoly(px + nx, py + ny, outline)) {
        nx = -nx;
        ny = -ny;
      }
      const offset = door.main ? 2.27 : 1.27;
      plaque(px + nx * offset, 3.32, -py - ny * offset, Math.atan2(nx, -ny), door.main ? 4.2 : 2.85, 0.82, 'N S U T   /   DWARKA', name);
    }
    instBoxes(frames, trim);
  }

  // Static ambient contact AO ground map baked cleanly from real footprints & trees
  {
    actualGroundContactTex = tex(
      mobile ? 768 : 1536,
      mobile ? 768 : 1536,
      (g, w, h) => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        const sx = w / (gx1 - gx0);
        const sy = h / (gy0 - gy1);
        g.setTransform(sx, 0, 0, -sy, -sx * gx0, sy * gy0);
        g.lineJoin = 'round';
        g.lineCap = 'round';
        for (const [, rings] of CAMP) {
          g.beginPath();
          for (const ring of rings) {
            g.moveTo(...ring[0]);
            for (let j = 1; j < ring.length; j++) g.lineTo(...ring[j]);
            g.closePath();
          }
          for (const [width, ink] of [
            [7, '#00000014'],
            [3.6, '#00000021'],
            [1.85, '#00000035'],
          ]) {
            g.strokeStyle = ink;
            g.lineWidth = width;
            g.stroke();
          }
        }
        g.beginPath();
        for (const [a, b] of lanes) {
          g.moveTo(...a);
          g.lineTo(...b);
        }
        g.strokeStyle = '#00000012';
        g.lineWidth = 4.1;
        g.stroke();
        const stamp = document.createElement('canvas');
        stamp.width = stamp.height = 48;
        const c = stamp.getContext('2d');
        const sh = c.createRadialGradient(24, 24, 0, 24, 24, 24);
        sh.addColorStop(0, '#000000a0');
        sh.addColorStop(0.3, '#00000058');
        sh.addColorStop(1, '#00000000');
        c.fillStyle = sh;
        c.fillRect(0, 0, 48, 48);
        for (const { x, y, r } of pts) {
          const size = Math.max(1.7, r * 1.33);
          g.drawImage(stamp, x - size, y - size, 2 * size, 2 * size);
        }
        for (const [x, y] of cyp) g.drawImage(stamp, x - 1.2, y - 1.2, 2.4, 2.4);
        for (const [x, y] of lamps) g.drawImage(stamp, x - 0.87, y - 0.87, 1.74, 1.74);
      },
      { srgb: false }
    );
    actualGroundContactTex.anisotropy = 1;
    actualGroundContactTex.wrapS = actualGroundContactTex.wrapT = THREE.ClampToEdgeWrapping;
    groundContactUniform.value = actualGroundContactTex;
  }

  // Campus Links (missing spur lanes & drop-off bays)
  {
    const asphalt = [];
    const walks = [];
    const edging = [];
    const finalPaving = CAMPUS_LINKS.flatMap(([, w, line]) => line.slice(1).map((p, i) => [line[i], p, w / 2]));
    for (const { center, r } of CAMPUS_BAYS) finalPaving.push([center, center, r]);
    for (const [a, b, half] of finalPaving) {
      const seg = [a, b, half, half >= 1.5 ? 0.06 : 0.081];
      lanes.push(seg);
      indexLane(seg);
    }
    for (const [, width, line] of CAMPUS_LINKS) {
      const drive = width >= 3;
      (drive ? asphalt : walks).push([line, width]);
    }
    for (const { center: [x, y], r, angle } of CAMPUS_BAYS) {
      const arc = (radius, start, end, n) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = angle + start + ((end - start) * i) / n;
          return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
        });
      asphalt.push([arc(r * 0.49, 0, Math.PI * 2, 36), r * 1.02]);
      const offset = Math.asin(Math.min(0.99, 2.16 / r));
      for (const sign of [-1, 1]) edging.push([arc(r - 0.11, sign * offset, sign * 2.31, 10), 0.19]);
    }
    drawRibbonLayer(asphalt, 0.06, roadM, 1, 1, true);
    drawRibbonLayer(walks, 0.081, paveM, 2, 2, true);
    const rim = new THREE.Mesh(ribbons(edging, 0.073, true), new THREE.MeshStandardMaterial({ color: 0xcdbea7, roughness: 0.93 }));
    rim.receiveShadow = true;
    S.add(rim);
  }

  // Roof colour matching from streamed Google Satellite imagery tiles
  function recolour() {
    try {
      const W = cv.width;
      const Hh = cv.height;
      const img = g2.getImageData(0, 0, W, Hh).data;
      const pix = ([lo, la]) => {
        const x = Math.floor((tx(lo) - X0) * 256);
        const y = Math.floor((ty(la) - Y0) * 256);
        if (x < 0 || y < 0 || x >= W || y >= Hh || !loadedTiles.has((x >> 8) + ',' + (y >> 8))) return null;
        const i = (y * W + x) * 4;
        return [img[i], img[i + 1], img[i + 2]];
      };
      const collect = (rings) =>
        medianRoofColour(roofSamplePoints(rings).map(pix))?.map((channel) => Math.min(1, (channel / 255) * 1.38));
      for (const [f, m] of campus) {
        const c = collect(RINGS(f));
        if (c) {
          if (m.userData.fixedFinish) continue;
          m.material[0].color.setRGB(...c).convertSRGBToLinear();
          if (NOTBRICK.test(f.properties.building)) {
            m.material[1].color.setRGB(c[0] * 0.4 + 0.6, c[1] * 0.4 + 0.6, c[2] * 0.4 + 0.6).convertSRGBToLinear();
            m.userData.c = m.material[1].color.clone();
          }
        }
        for (const roof of m.children) {
          if (roof.userData.roofRings) {
            const tint = collect(roof.userData.roofRings) || c;
            if (tint) roof.material[0].color.setRGB(...tint).convertSRGBToLinear();
          }
        }
      }
    } catch {
      // Ignore CORS taint if running under strict proxy tiles
    }
  }

  let activeLayer = 's';
  let tileGeneration = 0;
  function loadGoogleGroundTiles(layerType = 's') {
    activeLayer = layerType;
    mapModeUniform.value = layerType === 's' ? 0 : layerType === 'y' ? 1 : 2;
    const isStreetMap = layerType === 'm';
    lawnMeshes.forEach((m) => {
      m.visible = !isStreetMap;
    });
    const gen = ++tileGeneration;
    g2.clearRect(0, 0, cv.width, cv.height);
    loadedTiles.clear();
    let left = (X1 - X0 + 1) * (Y1 - Y0 + 1);
    let refreshTiles = false;
    for (let x = X0; x <= X1; x++) {
      for (let y = Y0; y <= Y1; y++) {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        const server = (x + y) & 3;
        im.onload = () => {
          if (gen !== tileGeneration) return;
          loadedTiles.add(`${x - X0},${y - Y0}`);
          g2.drawImage(im, (x - X0) * 256, (y - Y0) * 256);
          if (!refreshTiles) {
            refreshTiles = true;
            setTimeout(() => {
              if (gen === tileGeneration) satTex.needsUpdate = true;
              refreshTiles = false;
            }, 150);
          }
          if (--left <= 0) {
            satTex.needsUpdate = true;
            if (layerType === 's') recolour();
          }
        };
        im.onerror = () => {
          if (gen === tileGeneration && --left <= 0 && layerType === 's' && loadedTiles.size) {
            recolour();
          }
        };
        im.src = `https://mt${server}.google.com/vt/lyrs=${layerType}&x=${x}&y=${y}&z=${Z}`;
      }
    }
  }
  loadGoogleGroundTiles('s');

  // Sun, Sky & Night illumination curve
  const sm = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const mixRGB = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  function setTimeOfDay(tod) {
    const hour = tod === 'night' ? 21.0 : tod === 'sunset' ? 17.55 : 14.25;
    const eDeg = 38 * Math.sin((Math.PI * (hour - 6)) / 12);
    const e = (Math.max(eDeg, 1) * Math.PI) / 180;
    const az = ((90 + (hour - 6) * 15) * Math.PI) / 180;
    const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e));

    const day = sm(-5, 6, eDeg);
    const warm = sm(0, 20, eDeg);
    sunLight.intensity = 1.65 * day * (0.45 + 0.55 * warm) + (tod === 'night' ? 0.42 : 0);
    if (tod === 'night') {
      sunLight.color.setHex(0x8bb6f2);
      hemiLight.color.setHex(0x3a5278);
      hemiLight.groundColor.setHex(0x1f2a22);
      hemiLight.intensity = 0.48;
      renderer.toneMappingExposure = 0.96;
    } else {
      sunLight.color.setRGB(1, 0.6 + 0.38 * warm, 0.4 + 0.52 * warm);
      hemiLight.color.setHex(0xdbe8f5);
      hemiLight.groundColor.setHex(0x998975);
      hemiLight.intensity = 0.145 + 0.95 * day;
      renderer.toneMappingExposure = tod === 'sunset' ? 1.04 : 1.0;
    }

    const top = mixRGB([0.02, 0.03, 0.08], [0.29, 0.48, 0.7], day);
    const hor = mixRGB(mixRGB([0.06, 0.08, 0.13], [0.95, 0.68, 0.48], day), [0.8, 0.85, 0.89], warm);
    skyYaw.value = sky.rotation.y = az - Math.PI * 0.66;
    skyU.light.value = day * (0.25 + 0.75 * warm);
    skyU.top.value.setRGB(...top);
    skyU.hor.value.setRGB(...hor);
    if (scene.fog) scene.fog.color.setRGB(...hor).convertSRGBToLinear();

    const night = 1 - day;
    for (const m of winMats) m.emissiveIntensity = night * 1.5;
    headM.emissiveIntensity = night * 5;
    poolM.opacity = night * 0.55;
    if (lampPools) lampPools.visible = night > 0.001;
    details.entranceDusk.value = night;
    return sunDir;
  }

  // Per-frame spatial culling & environmental animations
  function updateVisibility(view) {
    const fogLimit = scene.fog?.far || 1750;
    const zoom = view.fov + view.aspect * 100;
    if (
      previousView.distanceToSquared(view.position) < 0.49 &&
      previousAngle.angleTo(view.quaternion) < 0.017 &&
      previousZoom === zoom
    ) {
      return;
    }
    previousView.copy(view.position);
    previousAngle.copy(view.quaternion);
    previousZoom = zoom;
    view.updateMatrixWorld();
    batchProjection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    batchFrustum.setFromProjectionMatrix(batchProjection);
    const shadowReach = renderer.shadowMap.enabled ? 110 : 0;
    const cap = Math.min(fogLimit, 880);

    // Note: chunk bounds are in campusGroup local coords, so transform camera into local coords for distance
    const camLocalPos = new THREE.Vector3(
      view.position.x - campusOffsetX,
      view.position.y,
      view.position.z - campusOffsetZ
    );
    const worldSphere = new THREE.Sphere();

    for (const { mesh, far, chunks, detailRange } of fixedInstances) {
      let dirty = false;
      const detail = detailRange * (mobile ? 0.72 : 1.15);
      for (const chunk of chunks) {
        const b = chunk.bounds;
        const d = b.center.distanceTo(camLocalPos) - b.radius;
        worldSphere.center.set(b.center.x + campusOffsetX, b.center.y, b.center.z + campusOffsetZ);
        worldSphere.radius = b.radius;
        const keepShadow = mesh.castShadow && d < shadowReach;
        const visible = d < cap && batchFrustum.intersectsSphere(worldSphere);
        const level = visible && d < detail ? 1 : (visible || keepShadow) && far ? 2 : keepShadow ? 1 : 0;
        if (level !== chunk.level) {
          chunk.level = level;
          dirty = true;
        }
      }
      if (!dirty) continue;
      mesh.count = 0;
      if (far) far.count = 0;
      for (const chunk of chunks) {
        if (!chunk.level) continue;
        const out = chunk.level === 1 ? mesh : far;
        out.instanceMatrix.array.set(chunk.packed, out.count * 16);
        if (chunk.tints) out.instanceColor.array.set(chunk.tints, out.count * 3);
        out.count += chunk.count;
      }
      for (const group of [mesh, far]) {
        if (group && group.count) {
          setAttrRange(group.instanceMatrix, group.count * 16);
          if (group.instanceColor) setAttrRange(group.instanceColor, group.count * 3);
        }
      }
    }
  }

  return {
    group: S,
    skyMesh: sky,
    buildingGroup: campusBuildingGroup,
    obstaclesLocal: obstacles,
    stats: {
      buildings: D.features.length,
      neighbours: CTX.features.length,
      trees: pts.length,
      lamps: lamps.length,
      cars: nCars,
    },
    setBuildingsVisible(visible) {
      for (const [, m] of campus) m.visible = visible;
    },
    getGroundHeightLocal(lx, ly, currentFoot = 0) {
      return approachSurface(lx, ly, currentFoot) || groundSurface(lx, ly);
    },
    setTimeOfDay,
    setMapType: loadGoogleGroundTiles,
    update(viewCamera, elapsedSec) {
      sky.position.copy(viewCamera.position);
      updateVisibility(viewCamera);
      advanceWater(elapsedSec);
      animateGateWater(elapsedSec);
      waveFlag(elapsedSec);
    },
  };
}
