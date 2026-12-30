import { latLngToMeters, metersToLatLng, distanceMeters, WORLD_BOUNDS_METERS } from './geoMath.js';
export { WORLD_BOUNDS_METERS };

// Real NSUT Dwarka Sector-3 Campus Dataset
// Traced pixel-for-pixel from z=18 & z=19 Google Maps satellite & hybrid imagery (28.6102° N, 77.0377° E)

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
      [28.6113, 77.0391], // Library Parking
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
      [28.6122, 77.0352], // Hostel 2-Wheeler Parking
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

export const BUILDINGS = rawBuildings.map((b) => {
  const pos = latLngToMeters(b.lat, b.lng);
  return {
    ...b,
    x: pos.x,
    y: pos.y,
    angle: (b.angleDeg * Math.PI) / 180,
  };
});

// Open Playable Zones & Stunt / Track Areas
export const ZONES = [
  {
    id: 'moksha_ground',
    name: 'Moksha Ground',
    type: 'dirt',
    ...latLngToMeters(28.61105, 77.03705),
    rx: 42,
    ry: 32,
    color: 'rgba(234, 179, 8, 0.14)',
    stroke: 'rgba(234, 179, 8, 0.45)',
  },
  {
    id: 'nescii_lawn',
    name: 'Nescii Lawn & Nescafe',
    type: 'grass',
    ...latLngToMeters(28.61015, 77.03615),
    rx: 32,
    ry: 24,
    color: 'rgba(34, 197, 94, 0.14)',
    stroke: 'rgba(34, 197, 94, 0.4)',
  },
  {
    id: 'central_fountain',
    name: 'Central Fountain Plaza',
    type: 'plaza',
    ...latLngToMeters(28.61013, 77.03784),
    rx: 16,
    ry: 16,
    color: 'rgba(56, 189, 248, 0.16)',
    stroke: 'rgba(56, 189, 248, 0.55)',
  },
  {
    id: 'cricket_field',
    name: 'NSUT Cricket Field',
    type: 'grass',
    ...latLngToMeters(28.61035, 77.04105),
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
  { id: 'ramp_moksha', label: 'MOKSHA STAGE RAMP', ...latLngToMeters(28.61105, 77.03705), angle: -0.35, w: 10, l: 16 },
  { id: 'ramp_cricket', label: 'CRICKET BOUNDARY JUMP', ...latLngToMeters(28.61035, 77.04105), angle: 1.57, w: 10, l: 16 },
];

// Verified working Google Street View coverage nodes across NSUT & perimeter roads
export const STREET_VIEW_NODES = [
  { id: 'sv_admin_campus', label: 'Academic Avenue / Admin Plaza', lat: 28.60985, lng: 77.03695, heading: 65 },
  { id: 'sv_main_gate', label: 'NSUT Main Gate (Azad Hind Fauj Marg)', lat: 28.60905, lng: 77.03428, heading: 70 },
  { id: 'sv_campus_entry', label: 'Main Campus Entry Road', lat: 28.60945, lng: 77.03555, heading: 70 },
  { id: 'sv_fountain', label: 'Central Fountain Plaza', lat: 28.61018, lng: 77.03758, heading: 90 },
  { id: 'sv_library', label: 'Central Library Walkway', lat: 28.61045, lng: 77.03915, heading: 240 },
  { id: 'sv_north_gate', label: 'North Hostel Gate (Mall Rd)', lat: 28.61310, lng: 77.03315, heading: 90 },
  { id: 'sv_mall_mid', label: 'Azad Hind Fauj Marg Mid', lat: 28.61050, lng: 77.03385, heading: 90 },
  { id: 'sv_bus_stop', label: 'NSUT Bus Stop (Mall Rd)', lat: 28.60870, lng: 77.03442, heading: 70 },
  { id: 'sv_track', label: '400m Running Track / Sports Ground', lat: 28.60872, lng: 77.04115, heading: 180 },
  { id: 'sv_dduc_rd', label: 'Sector-3 / DDUC Approach Rd', lat: 28.60630, lng: 77.03845, heading: 0 },
];

export const LANDMARKS = [
  {
    id: 'main_gate',
    name: 'NSUT Main Gate',
    tag: 'GATE',
    lat: 28.60928,
    lng: 77.03518,
    headingDeg: 70,
    desc: 'Azad Hind Fauj Marg entry. Watch out for Security ID checks!',
  },
  {
    id: 'admin_block',
    name: 'Administrative Block',
    tag: 'ADMIN',
    lat: 28.60988,
    lng: 77.03652,
    headingDeg: 100,
    desc: 'Main red-brick hub with VC office, SBI basement & Main Auditorium.',
  },
  {
    id: 'central_fountain',
    name: 'Central Fountain Plaza',
    tag: 'PLAZA',
    lat: 28.61014,
    lng: 77.03746,
    headingDeg: 90,
    desc: 'Heart of the academic blocks — prime spot for 360° donuts.',
  },
  {
    id: 'nescafe',
    name: 'Nescafe & Nescii Lawn',
    tag: 'CHILL',
    lat: 28.61022,
    lng: 77.03645,
    headingDeg: 285,
    desc: 'Ice tea, Maggi, and campus hangout central.',
  },
  {
    id: 'apj_complex',
    name: 'APJ Abdul Kalam Complex',
    tag: 'LECTURE',
    lat: 28.61175,
    lng: 77.03725,
    headingDeg: 0,
    desc: 'Massive lecture hall complex — race here before 9:00 AM attendance lock!',
  },
  {
    id: 'student_centre',
    name: 'NSUT Student Centre (SC)',
    tag: 'FOOD',
    lat: 28.61172,
    lng: 77.03642,
    headingDeg: 45,
    desc: 'Mini Zayca, canteen stalls, societies & fast snack pickups.',
  },
  {
    id: 'moksha_ground',
    name: 'Moksha Ground',
    tag: 'FEST',
    lat: 28.61105,
    lng: 77.03665,
    headingDeg: 90,
    desc: 'Home of Moksha cultural fest & Innovision stunt shows!',
  },
  {
    id: 'central_library',
    name: 'Central Library & Workshop',
    tag: 'BOOKS',
    lat: 28.61082,
    lng: 77.03915,
    headingDeg: 240,
    desc: 'AC study halls & Workshop repair bay (clears Security Wanted Stars!).',
  },
  {
    id: 'boys_hostels',
    name: 'Ramanujan & Boys Hostels',
    tag: 'HOSTEL',
    lat: 28.61265,
    lng: 77.03635,
    headingDeg: 315,
    desc: 'BH-1 through BH-4 Ramanujan — tight hostel alleys to shake security.',
  },
  {
    id: 'girls_hostels',
    name: 'Girls Hostels & Guest House',
    tag: 'SOUTH',
    lat: 28.60858,
    lng: 77.03892,
    headingDeg: 80,
    desc: 'Lush southern avenue leading from Guest House to Sports Complex.',
  },
  {
    id: 'cricket_field',
    name: 'NSUT Cricket Field',
    tag: 'SPORTS',
    lat: 28.61082,
    lng: 77.04085,
    headingDeg: 135,
    desc: 'Wide-open green pitch perfect for full-throttle drifts & jumps.',
  },
  {
    id: 'running_track',
    name: '400m Running Track',
    tag: 'RACE',
    lat: 28.60912,
    lng: 77.04032,
    headingDeg: 110,
    desc: '400m synthetic stadium track — beat the NSUT Campus Lap Record!',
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
