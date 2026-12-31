import { latLngToMeters, metersToLatLng, distanceMeters, WORLD_BOUNDS_METERS } from './geoMath.js';
import {
  CAMPUS_LAT0,
  CAMPUS_LON0,
  CTX,
  D,
  GROUND,
  META,
  PLACE_DATA,
  WALLS,
} from './nsutExactData.js';
export { WORLD_BOUNDS_METERS };

export const CAMPUS_ORIGIN_METERS = latLngToMeters(CAMPUS_LAT0, CAMPUS_LON0);

export function campusXYToWorld(cx, cy) {
  return {
    x: cx + CAMPUS_ORIGIN_METERS.x,
    y: -cy + CAMPUS_ORIGIN_METERS.y,
  };
}

export function worldToCampusXY(wx, wy) {
  return [wx - CAMPUS_ORIGIN_METERS.x, CAMPUS_ORIGIN_METERS.y - wy];
}

// Real NSUT Dwarka Sector-3 Campus Dataset (OSM + Exact 3D Campus Model)

const rawRoads = [
  // 1. Azad Hind Fauj Marg / Mall Rd (Western Highway)
  {
    id: 'azad_hind_fauj',
    name: 'Azad Hind Fauj Marg (Mall Rd)',
    width: 11,
    speedLimit: 70,
    isCampus: false,
    points: [
      [28.6152, 77.0329],
      [28.6138, 77.0333],
      [28.6131, 77.0335], // North Hostel Gate outside
      [28.6122, 77.0338],
      [28.6108, 77.0341],
      [28.6091, 77.0346], // NSUT Main Gate outside
      [28.6078, 77.0350],
      [28.6062, 77.0356],
    ],
  },
  // 2. Main Gate Connector
  {
    id: 'main_gate_entry',
    name: 'NSUT Main Gate Entry',
    width: 9,
    speedLimit: 35,
    isCampus: true,
    points: [
      [28.6091, 77.0346],
      [28.6093, 77.0352],
    ],
  },
  // 3. North Gate Connector (Hostel Gate)
  {
    id: 'north_gate_entry',
    name: 'NSUT North Hostel Gate',
    width: 8,
    speedLimit: 35,
    isCampus: true,
    points: [
      [28.6131, 77.0335],
      [28.6131, 77.0343],
    ],
  },
  // 4. NSIT Main Campus Spine Rd (North-South inside west wall)
  {
    id: 'campus_west_spine',
    name: 'NSUT Main Campus Spine Rd',
    width: 8,
    speedLimit: 45,
    isCampus: true,
    points: [
      [28.6131, 77.0343],
      [28.6122, 77.0344],
      [28.6114, 77.0347],
      [28.6103, 77.0350],
      [28.6093, 77.0352],
      [28.6085, 77.0355],
      [28.6077, 77.0357],
    ],
  },
  // 5. Road to Academic Campus -> Admin -> Fountain -> East Parking
  {
    id: 'academic_main_rd',
    name: 'Academic Avenue & Admin Plaza',
    width: 8.5,
    speedLimit: 40,
    isCampus: true,
    points: [
      [28.6093, 77.0352],
      [28.6096, 77.0361],
      [28.60995, 77.03655],
      [28.61015, 77.03705], // Nescafe / Director Office plaza
      [28.61013, 77.03784], // Central Fountain
      [28.61062, 77.03915], // East Parking Lot
      [28.6108, 77.0398], // Sports Approach
    ],
  },
  // 6. Central Campus North-South Link (Nescafe -> Moksha -> Student Centre -> APJ)
  {
    id: 'moksha_axis',
    name: 'Moksha Ground & Student Centre Rd',
    width: 7.5,
    speedLimit: 35,
    isCampus: true,
    points: [
      [28.61015, 77.03655],
      [28.6106, 77.0365],
      [28.6112, 77.0365],
      [28.6117, 77.0365], // Student Centre corner
      [28.6120, 77.0363], // BH2 Junction
    ],
  },
  // 7. APJ Complex & Medical Centre Loop -> Workshop/Library Path -> East Parking
  {
    id: 'apj_library_loop',
    name: 'APJ Complex & Library Path',
    width: 7.5,
    speedLimit: 40,
    isCampus: true,
    points: [
      [28.6117, 77.0365],
      [28.61175, 77.0375], // Front of APJ Abdul Kalam Complex
      [28.6118, 77.0386], // Medical Centre
      [28.61112, 77.03922], // Library Parking
      [28.61062, 77.03915], // Connects back to Academic Avenue
    ],
  },
  // 8. Hostel West Access & 2-Wheeler Parking
  {
    id: 'hostel_entry_rd',
    name: 'Hostel 2-Wheeler & BH-1 Rd',
    width: 7,
    speedLimit: 35,
    isCampus: true,
    points: [
      [28.6122, 77.0344],
      [28.61202, 77.03542], // Hostel 2-Wheeler Parking
      [28.6120, 77.0363], // Connects to Moksha Axis
    ],
  },
  // 9. Boys Hostel Ring (BH-4 Ramanujan, BH-3, BH-2)
  {
    id: 'hostel_ring',
    name: 'Boys Hostel Ring (BH-1 to BH-4)',
    width: 6.5,
    speedLimit: 35,
    isCampus: true,
    points: [
      [28.6131, 77.0343],
      [28.6134, 77.0353], // Ramanujan / BH-4
      [28.6132, 77.0363], // BH-3 Rd
      [28.6125, 77.0364], // BH-2 Rd
      [28.6120, 77.0363],
    ],
  },
  // 10. Staff Quarters & North Residential Rd
  {
    id: 'staff_quarters_rd',
    name: 'Staff Quarters Lane',
    width: 6.5,
    speedLimit: 35,
    isCampus: true,
    points: [
      [28.6132, 77.0363],
      [28.6133, 77.0376],
      [28.6133, 77.0389],
    ],
  },
  // 11. South Campus & Guest House Rd (NSIT Main Rd South)
  {
    id: 'south_campus_rd',
    name: 'Guest House & Girls Hostel Rd',
    width: 8,
    speedLimit: 45,
    isCampus: true,
    points: [
      [28.6085, 77.0355],
      [28.6083, 77.0369],
      [28.6084, 77.0380], // Guest House
      [28.6087, 77.0391], // Training & Placement / Girls Hostels
      [28.6091, 77.0402], // Sports Complex South Gate
      [28.6099, 77.0401], // Basketball / Tennis Courts
      [28.6108, 77.0398], // Connects to Academic Avenue
    ],
  },
  // 12. NSIT Grounds Rd & Running Track Perimeter
  {
    id: 'sports_complex_rd',
    name: 'NSUT Grounds & Cricket Rd',
    width: 7.5,
    speedLimit: 45,
    isCampus: true,
    points: [
      [28.6108, 77.0398],
      [28.6109, 77.0410], // North of Cricket Field
      [28.6109, 77.0422], // East Gate / Vardhman Market Rd
    ],
  },
  // 13. Running Track & SBI Southern Loop
  {
    id: 'track_south_loop',
    name: 'Running Track & SBI Loop',
    width: 7,
    speedLimit: 45,
    isCampus: true,
    points: [
      [28.6091, 77.0402],
      [28.6081, 77.0403],
      [28.6078, 77.0412],
      [28.6081, 77.0420],
      [28.6094, 77.0421],
    ],
  },
  // 14. Vardhman Market Dwarkadhish Rd (Eastern Perimeter)
  {
    id: 'vardhman_rd',
    name: 'Vardhman Market Dwarkadhish Rd',
    width: 9,
    speedLimit: 60,
    isCampus: false,
    points: [
      [28.6125, 77.0425],
      [28.6109, 77.0422],
      [28.6094, 77.0421],
      [28.6075, 77.0419],
      [28.6063, 77.0414],
    ],
  },
  // 15. Southern Sector-3 / DDUC Perimeter Rd
  {
    id: 'sector3_rd',
    name: 'Dwarka Sector-3 / DDUC Rd',
    width: 10,
    speedLimit: 65,
    isCampus: false,
    points: [
      [28.6062, 77.0356],
      [28.6064, 77.0385],
      [28.6063, 77.0414],
    ],
  },
];

export const ROADS = rawRoads.map((r) => ({
  ...r,
  pts: r.points.map(([lat, lng]) => latLngToMeters(lat, lng)),
}));

export const ROAD_GRAPH = (() => {
  const nodes = [];
  const MERGE_DIST = 10;

  function getOrCreateNode(pt, isCampus) {
    for (let i = 0; i < nodes.length; i++) {
      if (distanceMeters(nodes[i].x, nodes[i].y, pt.x, pt.y) < MERGE_DIST) {
        if (isCampus) nodes[i].isCampus = true;
        return i;
      }
    }
    const idx = nodes.length;
    nodes.push({ id: idx, x: pt.x, y: pt.y, isCampus, neighbors: [] });
    return idx;
  }

  for (const road of ROADS) {
    let prev = null;
    for (const pt of road.pts) {
      const idx = getOrCreateNode(pt, road.isCampus);
      if (prev !== null && prev !== idx) {
        if (!nodes[prev].neighbors.includes(idx)) nodes[prev].neighbors.push(idx);
        if (!nodes[idx].neighbors.includes(prev)) nodes[idx].neighbors.push(prev);
      }
      prev = idx;
    }
  }
  return nodes;
})();

// Exact 3D NSUT Campus Building Footprints traced from z=19 satellite image (nsut_z19_core.jpg)
const rawBuildings = [
  {
    id: 'admin_block',
    name: 'Administrative Block',
    style: 'brick_portico',
    lat: 28.60962,
    lng: 77.03728,
    w: 36,
    h: 18,
    angleDeg: -22,
    height: 16,
    roofColor: '#7c2d23',
    wallColor: '#9b3f2f',
    label: 'ADMIN BLOCK',
  },
  {
    id: 'directors_wing',
    name: 'Director & DSW Office',
    style: 'brick',
    lat: 28.60992,
    lng: 77.03692,
    w: 22,
    h: 16,
    angleDeg: -22,
    height: 13,
    roofColor: '#7c3227',
    wallColor: '#984132',
    label: 'DIRECTOR OFFICE',
  },
  {
    id: 'connecting_block',
    name: 'Connecting Block',
    style: 'brick',
    lat: 28.60972,
    lng: 77.03774,
    w: 28,
    h: 13,
    angleDeg: -22,
    height: 12,
    roofColor: '#823b2c',
    wallColor: '#9b4a39',
    label: 'CONNECTING BLOCK',
  },
  {
    id: 'ece_block',
    name: 'Block 4 (ECE & BT)',
    style: 'brick',
    lat: 28.60934,
    lng: 77.03766,
    w: 34,
    h: 16,
    angleDeg: -24,
    height: 16,
    roofColor: '#7e3326',
    wallColor: '#9a4435',
    label: 'BLOCK 4 • ECE/BT',
  },
  {
    id: 'coe_block',
    name: 'Block 5 (COE & IT)',
    style: 'brick',
    lat: 28.60966,
    lng: 77.03838,
    w: 30,
    h: 24,
    angleDeg: -20,
    height: 17,
    roofColor: '#833c2e',
    wallColor: '#a04b39',
    label: 'BLOCK 5 • COE/IT',
  },
  {
    id: 'ice_block',
    name: 'Block 6 (ICE / Mech / Humanities)',
    style: 'brick',
    lat: 28.61058,
    lng: 77.03778,
    w: 52,
    h: 28,
    angleDeg: -16,
    height: 17,
    roofColor: '#7a352a',
    wallColor: '#944335',
    label: 'BLOCK 6 • ICE / MECH',
  },
  {
    id: 'central_library',
    name: 'Central Library NSUT',
    style: 'modern_curved',
    lat: 28.61038,
    lng: 77.03892,
    w: 34,
    h: 28,
    angleDeg: 18,
    height: 15,
    roofColor: '#5c6672',
    wallColor: '#8b7362',
    label: 'CENTRAL LIBRARY',
  },
  {
    id: 'fashion_workshop',
    name: 'Workshop & Fashion Tech',
    style: 'industrial',
    lat: 28.61148,
    lng: 77.03895,
    w: 22,
    h: 28,
    angleDeg: 16,
    height: 10,
    roofColor: '#475569',
    wallColor: '#64748b',
    label: 'WORKSHOP',
  },
  {
    id: 'apj_complex',
    name: 'Dr. APJ Abdul Kalam Complex',
    style: 'modern_glass',
    lat: 28.61212,
    lng: 77.03704,
    w: 56,
    h: 32,
    angleDeg: -10,
    height: 21,
    roofColor: '#64748b',
    wallColor: '#475569',
    label: 'APJ COMPLEX',
  },
  {
    id: 'smart_block',
    name: 'NSUT Smart Block',
    style: 'modern_glass',
    lat: 28.61202,
    lng: 77.03776,
    w: 24,
    h: 18,
    angleDeg: -10,
    height: 15,
    roofColor: '#526071',
    wallColor: '#3e4c5e',
    label: 'SMART BLOCK',
  },
  {
    id: 'student_centre',
    name: 'NSUT Student Centre',
    style: 'brick',
    lat: 28.61168,
    lng: 77.03668,
    w: 22,
    h: 18,
    angleDeg: -8,
    height: 11,
    roofColor: '#885334',
    wallColor: '#a36442',
    label: 'STUDENT CENTRE',
  },
  {
    id: 'medical_centre',
    name: 'NSUT Medical Centre',
    style: 'brick',
    lat: 28.61192,
    lng: 77.03835,
    w: 20,
    h: 14,
    angleDeg: -8,
    height: 9,
    roofColor: '#8d3636',
    wallColor: '#a94848',
    label: 'MEDICAL CENTRE',
  },
  {
    id: 'bh4_ramanujan',
    name: 'Ramanujan Hostel (BH-4)',
    style: 'hostel',
    lat: 28.61302,
    lng: 77.03475,
    w: 32,
    h: 26,
    angleDeg: -10,
    height: 18,
    roofColor: '#7a4b36',
    wallColor: '#9c6248',
    label: 'RAMANUJAN (BH-4)',
  },
  {
    id: 'bh3_hostel',
    name: 'Boys Hostel BH-3',
    style: 'hostel',
    lat: 28.61315,
    lng: 77.03578,
    w: 34,
    h: 26,
    angleDeg: -8,
    height: 18,
    roofColor: '#784935',
    wallColor: '#965d44',
    label: 'BOYS HOSTEL BH-3',
  },
  {
    id: 'bh2_hostel',
    name: 'Boys Hostel BH-2',
    style: 'hostel',
    lat: 28.61262,
    lng: 77.03582,
    w: 32,
    h: 22,
    angleDeg: -8,
    height: 17,
    roofColor: '#784935',
    wallColor: '#965d44',
    label: 'BOYS HOSTEL BH-2',
  },
  {
    id: 'bh1_hostel',
    name: 'Boys Hostel BH-1',
    style: 'hostel',
    lat: 28.61225,
    lng: 77.03568,
    w: 28,
    h: 18,
    angleDeg: -8,
    height: 17,
    roofColor: '#784935',
    wallColor: '#965d44',
    label: 'BOYS HOSTEL BH-1',
  },
  {
    id: 'guest_house',
    name: 'NSUT Guest House',
    style: 'brick',
    lat: 28.60812,
    lng: 77.03818,
    w: 30,
    h: 18,
    angleDeg: -10,
    height: 12,
    roofColor: '#823929',
    wallColor: '#9c4b39',
    label: 'GUEST HOUSE',
  },
  {
    id: 'tnp_building',
    name: 'Training & Placement / Girls Hostel',
    style: 'hostel',
    lat: 28.60878,
    lng: 77.03945,
    w: 32,
    h: 24,
    angleDeg: -12,
    height: 17,
    roofColor: '#6f5146',
    wallColor: '#8f695b',
    label: 'T&P / GIRLS HOSTEL',
  },
  {
    id: 'staff_quarters',
    name: 'Faculty & Staff Quarters',
    style: 'hostel',
    lat: 28.61388,
    lng: 77.03835,
    w: 44,
    h: 28,
    angleDeg: -8,
    height: 15,
    roofColor: '#5c544a',
    wallColor: '#7a7064',
    label: 'STAFF QUARTERS',
  },
  {
    id: 'sbi_complex',
    name: 'SBI & Shopping Complex',
    style: 'modern_glass',
    lat: 28.60868,
    lng: 77.04178,
    w: 18,
    h: 16,
    angleDeg: -5,
    height: 10,
    roofColor: '#3a5469',
    wallColor: '#4c6d87',
    label: 'SBI / SHOPS',
  },
];

const RINGS_LL = (f) =>
  f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates[0];

const FOOTPRINTS_LL = (f) =>
  f.id === PLACE_DATA.admin.id
    ? PLACE_DATA.wings.map((g) => g.coordinates)
    : [RINGS_LL(f)];

function projectRingWorld(ring) {
  return ring.map(([lo, la]) => {
    const m = latLngToMeters(la, lo);
    return [m.x, m.y];
  });
}

function ringBBox(rings) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const r of rings) {
    for (const [x, y] of r) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return [minX, maxX, minY, maxY];
}

function inPoly2D(x, y, rings) {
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

export const BUILDINGS = D.features.flatMap((f) => {
  const m = META[String(f.id)] || {};
  const name = m.name || f.properties?.name || '';
  const height = m.height || +f.properties?.height || (+f.properties?.['building:levels'] || 3) * 3.2;
  const footprints = FOOTPRINTS_LL(f);
  return footprints.map((poly, idx) => {
    const worldRings = poly.map(projectRingWorld);
    const [minX, maxX, minY, maxY] = ringBBox(worldRings);
    return {
      id: footprints.length > 1 ? `${f.id}_${idx}` : String(f.id),
      osmId: f.id,
      name,
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
      w: Math.max(2, maxX - minX),
      h: Math.max(2, maxY - minY),
      angle: 0,
      height,
      floors: m.floors || Math.max(1, Math.round(height / 3.2)),
      worldRings,
      color: '#a34c3b',
      accent: '#ddd2bf',
    };
  });
});

export const OSM_ROADS = GROUND.features
  .filter((f) => f.geometry.type === 'LineString' && f.properties.k === 'road')
  .map((f) => ({
    name: f.properties.name || '',
    width: f.properties.w || 5,
    pts: f.geometry.coordinates.map(([lo, la]) => latLngToMeters(la, lo)),
  }));

export const OSM_PATHS = GROUND.features
  .filter((f) => f.geometry.type === 'LineString' && f.properties.k === 'path')
  .map((f) => ({
    width: 2.4,
    pts: f.geometry.coordinates.map(([lo, la]) => latLngToMeters(la, lo)),
  }));

export const OSM_PITCHES = GROUND.features
  .filter((f) => f.geometry.type === 'Polygon' && ['pitch', 'track', 'water', 'grass'].includes(f.properties.k))
  .map((f) => ({
    k: f.properties.k,
    sport: f.properties.sport || '',
    worldRings: f.geometry.coordinates.map(projectRingWorld),
  }));

// Spatial grid for exact OSM building, boundary wall, fountain basin & neighbour colliders (16m cells)
const COLLIDER_ENTRIES = [
  ...GROUND.features
    .filter((f) => f.properties.k === 'water' && f.geometry.type === 'Polygon')
    .map((f) => ({
      rings: f.geometry.coordinates.map(projectRingWorld),
      kind: 'water',
    })),
  ...D.features.flatMap((f) =>
    FOOTPRINTS_LL(f).map((poly) => ({
      rings: poly.map(projectRingWorld),
      kind: 'building',
    }))
  ),
  ...WALLS.features.map((f) => ({
    rings: f.geometry.coordinates.map(projectRingWorld),
    kind: 'wall',
  })),
  ...CTX.features.map((f) => ({
    rings: RINGS_LL(f).map(projectRingWorld),
    kind: 'context',
  })),
].map((entry) => ({ ...entry, bbox: ringBBox(entry.rings) }));

const COLLIDER_GRID = new Map();
for (const entry of COLLIDER_ENTRIES) {
  const [x0, x1, y0, y1] = entry.bbox;
  for (let gx = Math.floor((x0 - 4) / 16); gx <= Math.floor((x1 + 4) / 16); gx++) {
    for (let gy = Math.floor((y0 - 4) / 16); gy <= Math.floor((y1 + 4) / 16); gy++) {
      const key = `${gx},${gy}`;
      if (!COLLIDER_GRID.has(key)) COLLIDER_GRID.set(key, []);
      COLLIDER_GRID.get(key).push(entry);
    }
  }
}

const OBSTACLE_GRID = new Map();
let groundHeightHook = null;

export function registerCampusRuntime({ obstaclesLocal = [], getGroundHeightLocal = null } = {}) {
  OBSTACLE_GRID.clear();
  for (const obs of obstaclesLocal) {
    const [cx, cy, r = 0.25, dx = 0, dy = 0] = obs;
    const wCenter = campusXYToWorld(cx, cy);
    // Note: worldY = -cy + originY -> dy in world flips sign!
    const wdx = dx;
    const wdy = -dy;
    const item = { x: wCenter.x, y: wCenter.y, r, dx: wdx, dy: wdy };
    const span = Math.max(Math.abs(wdx), Math.abs(wdy)) + r + 1;
    for (let gx = Math.floor((item.x - span) / 16); gx <= Math.floor((item.x + span) / 16); gx++) {
      for (let gy = Math.floor((item.y - span) / 16); gy <= Math.floor((item.y + span) / 16); gy++) {
        const key = `${gx},${gy}`;
        if (!OBSTACLE_GRID.has(key)) OBSTACLE_GRID.set(key, []);
        OBSTACLE_GRID.get(key).push(item);
      }
    }
  }
  groundHeightHook = getGroundHeightLocal;
}

export function getCampusGroundHeight(wx, wy, currentFoot = 0) {
  if (!groundHeightHook) return 0.08;
  const [cx, cy] = worldToCampusXY(wx, wy);
  return groundHeightHook(cx, cy, currentFoot);
}

export function resolveExactCollisions(entity, radius, onCollide) {
  const gx = Math.floor(entity.x / 16);
  const gy = Math.floor(entity.y / 16);
  const tested = new Set();

  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      const list = COLLIDER_GRID.get(`${gx + ox},${gy + oy}`);
      if (!list) continue;
      for (const entry of list) {
        if (tested.has(entry)) continue;
        tested.add(entry);
        const [bx0, bx1, by0, by1] = entry.bbox;
        if (
          entity.x < bx0 - radius ||
          entity.x > bx1 + radius ||
          entity.y < by0 - radius ||
          entity.y > by1 + radius
        ) {
          continue;
        }

        const inside = inPoly2D(entity.x, entity.y, entry.rings);
        let bestDistSq = Infinity;
        let bestCx = entity.x;
        let bestCy = entity.y;

        for (const ring of entry.rings) {
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1];
            const b = ring[i];
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const lenSq = dx * dx + dy * dy;
            const t = lenSq > 0 ? Math.max(0, Math.min(1, ((entity.x - a[0]) * dx + (entity.y - a[1]) * dy) / lenSq)) : 0;
            const cx = a[0] + t * dx;
            const cy = a[1] + t * dy;
            const dSq = (entity.x - cx) ** 2 + (entity.y - cy) ** 2;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestCx = cx;
              bestCy = cy;
            }
          }
        }

        const dist = Math.sqrt(bestDistSq);
        if (inside || dist < radius) {
          let nx = 0;
          let ny = 0;
          let overlap = 0;
          if (dist < 0.0005) {
            const midX = (bx0 + bx1) / 2;
            const midY = (by0 + by1) / 2;
            const vx = entity.x - midX;
            const vy = entity.y - midY;
            const vl = Math.hypot(vx, vy) || 1;
            nx = vx / vl;
            ny = vy / vl;
            overlap = radius;
          } else if (inside) {
            nx = (bestCx - entity.x) / dist;
            ny = (bestCy - entity.y) / dist;
            overlap = Math.min(2.5, dist + radius);
          } else {
            nx = (entity.x - bestCx) / dist;
            ny = (entity.y - bestCy) / dist;
            overlap = radius - dist;
          }

          entity.x += nx * overlap;
          entity.y += ny * overlap;

          const vn = entity.vx * nx + entity.vy * ny;
          if (vn < 0) {
            const impactSpeed = -vn;
            entity.vx -= 1.32 * vn * nx;
            entity.vy -= 1.32 * vn * ny;
            entity.vx *= 0.86;
            entity.vy *= 0.86;
            if (impactSpeed > 4.5 && onCollide) onCollide(entity, impactSpeed);
          }
        }
      }
    }
  }

  // Static obstacles (gate piers, pillars, fountain benches, lamp posts, planters)
  const testedObs = new Set();
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      const obsList = OBSTACLE_GRID.get(`${gx + ox},${gy + oy}`);
      if (!obsList) continue;
      for (const o of obsList) {
        if (testedObs.has(o)) continue;
        testedObs.add(o);
        const effR = o.r + radius * (o.r <= 0.14 ? 0.58 : 0.82);
        const ax = o.x - o.dx;
        const ay = o.y - o.dy;
        const bx = o.x + o.dx;
        const by = o.y + o.dy;
        const sdx = bx - ax;
        const sdy = by - ay;
        const lenSq = sdx * sdx + sdy * sdy;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((entity.x - ax) * sdx + (entity.y - ay) * sdy) / lenSq)) : 0;
        const cx = ax + t * sdx;
        const cy = ay + t * sdy;
        const dx = entity.x - cx;
        const dy = entity.y - cy;
        const distSq = dx * dx + dy * dy;
        if (distSq < effR * effR) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = effR - dist;
          entity.x += nx * overlap;
          entity.y += ny * overlap;
          const vn = entity.vx * nx + entity.vy * ny;
          if (vn < 0) {
            entity.vx -= 1.2 * vn * nx;
            entity.vy -= 1.2 * vn * ny;
            entity.vx *= 0.9;
            entity.vy *= 0.9;
          }
        }
      }
    }
  }
}

// Open Playable Zones & Stunt / Track Areas
export const ZONES = [
  {
    id: 'moksha_ground',
    name: 'Moksha Ground',
    type: 'dirt',
    ...latLngToMeters(28.61105, 77.03685),
    rx: 40,
    ry: 30,
    color: 'rgba(234, 179, 8, 0.14)',
    stroke: 'rgba(234, 179, 8, 0.45)',
  },
  {
    id: 'nescii_lawn',
    name: 'Nescii Lawn & Nescafe',
    type: 'grass',
    ...latLngToMeters(28.61013, 77.03645),
    rx: 28,
    ry: 22,
    color: 'rgba(34, 197, 94, 0.14)',
    stroke: 'rgba(34, 197, 94, 0.4)',
  },
  {
    id: 'central_fountain',
    name: 'Central Fountain Plaza',
    type: 'plaza',
    ...latLngToMeters(28.61006, 77.03797),
    rx: 15,
    ry: 15,
    color: 'rgba(56, 189, 248, 0.16)',
    stroke: 'rgba(56, 189, 248, 0.55)',
  },
  {
    id: 'cricket_field',
    name: 'NSUT Cricket Field',
    type: 'grass',
    ...latLngToMeters(28.61045, 77.04085),
    rx: 56,
    ry: 52,
    color: 'rgba(16, 185, 129, 0.12)',
    stroke: 'rgba(16, 185, 129, 0.35)',
  },
  {
    id: 'running_track',
    name: '400m Running Track & Stadium',
    type: 'track',
    ...latLngToMeters(28.60872, 77.04115),
    rx: 42,
    ry: 68,
    color: 'rgba(239, 68, 68, 0.12)',
    stroke: 'rgba(248, 113, 113, 0.48)',
  },
];

export const STUNT_RAMPS = [
  { id: 'ramp_moksha', label: 'MOKSHA STAGE RAMP', ...latLngToMeters(28.61105, 77.03685), angle: -0.35, w: 10, l: 16 },
  { id: 'ramp_cricket', label: 'CRICKET BOUNDARY JUMP', ...latLngToMeters(28.61045, 77.04085), angle: 1.57, w: 10, l: 16 },
];

// Verified working eye-level Google Street View coverage nodes across NSUT & perimeter roads
export const STREET_VIEW_NODES = [
  { id: 'sv_admin_campus', label: 'Academic Avenue / Admin Block', lat: 28.60973, lng: 77.03670, heading: 65 },
  { id: 'sv_bus_stop', label: 'NSUT Main Gate / Azad Hind Fauj Marg', lat: 28.60848, lng: 77.03525, heading: 73 },
  { id: 'sv_north_gate', label: 'North Gate (Mall Rd)', lat: 28.61317, lng: 77.03363, heading: 90 },
  { id: 'sv_library', label: 'Central Library Plaza', lat: 28.61029, lng: 77.03892, heading: 240 },
  { id: 'sv_track', label: '400m Running Track & Sports Complex', lat: 28.60872, lng: 77.04115, heading: 180 },
  { id: 'sv_mall_mid', label: 'Azad Hind Fauj Marg Mid', lat: 28.61050, lng: 77.03385, heading: 90 },
  { id: 'sv_dduc_rd', label: 'Sector-3 / DDUC Approach Rd', lat: 28.60630, lng: 77.03845, heading: 0 },
];

export const LANDMARKS = [
  {
    id: 'main_gate',
    name: 'NSUT Main Gate',
    tag: 'GATE',
    lat: 28.608484,
    lng: 77.035251,
    headingDeg: 73,
    desc: 'Azad Hind Fauj Marg curved water-wall entrance & Guard House!',
  },
  {
    id: 'admin_block',
    name: 'Administrative Block',
    tag: 'ADMIN',
    lat: 28.60973,
    lng: 77.03670,
    headingDeg: 73,
    desc: 'Iconic brick portico & public walkway passage under the Administration Block!',
  },
  {
    id: 'central_fountain',
    name: 'Central Fountain Plaza',
    tag: 'PLAZA',
    lat: 28.610042,
    lng: 77.037905,
    headingDeg: 73,
    desc: 'Heart of the Admin–Library promenade surrounded by sandstone benches.',
  },
  {
    id: 'nescafe',
    name: 'Nescafe & Nescii Lawn',
    tag: 'CHILL',
    lat: 28.610127,
    lng: 77.036528,
    headingDeg: 106,
    desc: 'Freestanding wooden Nescafé kiosk beside the Admin Block & lawn.',
  },
  {
    id: 'apj_complex',
    name: 'APJ Abdul Kalam Complex',
    tag: 'LECTURE',
    lat: 28.61170,
    lng: 77.03744,
    headingDeg: 345,
    desc: 'Stepped lecture hall complex — race here before 9:00 AM attendance lock!',
  },
  {
    id: 'student_centre',
    name: "Students' Centre & Mother Dairy",
    tag: 'FOOD',
    lat: 28.61148,
    lng: 77.03690,
    headingDeg: 20,
    desc: 'Outdoor food court, student stalls, and Mother Dairy / Safal booth.',
  },
  {
    id: 'moksha_ground',
    name: 'Moksha Ground',
    tag: 'FEST',
    lat: 28.61105,
    lng: 77.03685,
    headingDeg: 73,
    desc: 'Home of Moksha cultural fest & Innovision stunt shows!',
  },
  {
    id: 'central_library',
    name: 'Central Library & SAC',
    tag: 'BOOKS',
    lat: 28.61029,
    lng: 77.03892,
    headingDeg: 73,
    desc: 'Split double-flight staircases to Central Library & Student Activity Centre.',
  },
  {
    id: 'boys_hostels',
    name: 'Ramanujan & Boys Hostels',
    tag: 'HOSTEL',
    lat: 28.61280,
    lng: 77.03510,
    headingDeg: 315,
    desc: 'Ramanujan, Aryabhata, Bhaskara & Raman Hostels in the north sector.',
  },
  {
    id: 'girls_hostels',
    name: 'Alaknanda & South Hostels',
    tag: 'SOUTH',
    lat: 28.60825,
    lng: 77.03940,
    headingDeg: 140,
    desc: 'Southern promenade connecting Training & Placement to Alaknanda Hostel.',
  },
  {
    id: 'cricket_field',
    name: 'NSUT Cricket Field',
    tag: 'SPORTS',
    lat: 28.61045,
    lng: 77.04085,
    headingDeg: 90,
    desc: 'Wide-open green sports field perfect for full-throttle drifts & jumps.',
  },
  {
    id: 'running_track',
    name: '400m Running Track & Pavilion',
    tag: 'RACE',
    lat: 28.60872,
    lng: 77.04100,
    headingDeg: 110,
    desc: '8-lane 400m synthetic athletics track & tiered brick Grandstand!',
  },
  {
    id: 'design_dept',
    name: 'Department of Design',
    tag: 'DESIGN',
    lat: 28.61392,
    lng: 77.03382,
    headingDeg: 340,
    desc: 'Lattice screen facade & terracotta ramp near North Gate.',
  },
  {
    id: 'north_gate',
    name: 'NSUT North Gate',
    tag: 'GATE',
    lat: 28.61317,
    lng: 77.03363,
    headingDeg: 75,
    desc: 'Sandstone piers & gatehouse leading toward Department of Design.',
  },
].map((l) => ({
  ...l,
  ...latLngToMeters(l.lat, l.lng),
}));

export function getNearestRoadInfo(x, y) {
  let bestDist = Infinity;
  let bestRoad = ROADS[0];
  let bestPt = { x, y };

  for (const road of ROADS) {
    for (let i = 0; i < road.pts.length - 1; i++) {
      const a = road.pts[i];
      const b = road.pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      let t = lenSq > 0 ? ((x - a.x) * dx + (y - a.y) * dy) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + t * dx;
      const py = a.y + t * dy;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        bestRoad = road;
        bestPt = { x: px, y: py };
      }
    }
  }
  return { road: bestRoad, distance: bestDist, snapPoint: bestPt };
}

export function getZoneAt(x, y) {
  for (const z of ZONES) {
    const nx = (x - z.x) / z.rx;
    const ny = (y - z.y) / z.ry;
    if (nx * nx + ny * ny <= 1.0) return z;
  }
  return null;
}

export function getNearestStreetViewNode(lat, lng) {
  let best = STREET_VIEW_NODES[0];
  let bestD = Infinity;
  for (const n of STREET_VIEW_NODES) {
    const d = Math.hypot(n.lat - lat, n.lng - lng);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return { node: best, approxMeters: bestD * 105000 };
}

export function getSurfaceAt(x, y) {
  const { road, distance } = getNearestRoadInfo(x, y);
  if (distance <= road.width * 0.65) {
    return { type: 'asphalt', label: road.name, grip: 1.0, drag: 1.0 };
  }
  const zone = getZoneAt(x, y);
  if (zone) {
    if (zone.type === 'track') return { type: 'track', label: zone.name, grip: 1.05, drag: 1.0 };
    if (zone.type === 'plaza') return { type: 'plaza', label: zone.name, grip: 0.96, drag: 1.02 };
    if (zone.type === 'dirt') return { type: 'dirt', label: zone.name, grip: 0.78, drag: 1.15 };
    return { type: 'grass', label: zone.name, grip: 0.72, drag: 1.22 };
  }
  return { type: 'campus_turf', label: 'NSUT Campus Grounds', grip: 0.75, drag: 1.18 };
}

export function worldToLatLng(x, y) {
  return metersToLatLng(x, y);
}

