// Exact Web Mercator & local metric coordinate system centered on NSUT Dwarka Main Campus
// Origin: Central Fountain / Academic Plaza (28.6102° N, 77.0377° E)
// Using Web Mercator pixel delta * metersPerTilePixel(REF_Z) guarantees 0.0m drift against Google Maps tiles!

export const ORIGIN_LAT = 28.6102;
export const ORIGIN_LNG = 77.0377;

const EARTH_RADIUS = 6378137;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const COS_ORIGIN = Math.cos(ORIGIN_LAT * DEG2RAD);
const REF_Z = 20;

export const WORLD_BOUNDS_LATLNG = {
  north: 28.6152,
  south: 28.6062,
  west: 77.0322,
  east: 77.0432,
};

export function latLngToWorldPx(lat, lng, z) {
  const scale = 256 * Math.pow(2, z);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin(lat * DEG2RAD);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPxToLatLng(px, py, z) {
  const scale = 256 * Math.pow(2, z);
  const lng = (px / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * py) / scale;
  const lat = RAD2DEG * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

export function metersPerTilePixel(z) {
  return (2 * Math.PI * EARTH_RADIUS * COS_ORIGIN) / (256 * Math.pow(2, z));
}

const ORIGIN_PX_REF = latLngToWorldPx(ORIGIN_LAT, ORIGIN_LNG, REF_Z);
const MPP_REF = metersPerTilePixel(REF_Z);

export function latLngToMeters(lat, lng) {
  const px = latLngToWorldPx(lat, lng, REF_Z);
  return {
    x: (px.x - ORIGIN_PX_REF.x) * MPP_REF,
    y: (px.y - ORIGIN_PX_REF.y) * MPP_REF,
  };
}

export function metersToLatLng(x, y) {
  const px = ORIGIN_PX_REF.x + x / MPP_REF;
  const py = ORIGIN_PX_REF.y + y / MPP_REF;
  return worldPxToLatLng(px, py, REF_Z);
}

export const WORLD_BOUNDS_METERS = (() => {
  const nw = latLngToMeters(WORLD_BOUNDS_LATLNG.north, WORLD_BOUNDS_LATLNG.west);
  const se = latLngToMeters(WORLD_BOUNDS_LATLNG.south, WORLD_BOUNDS_LATLNG.east);
  return { minX: nw.x, maxX: se.x, minY: nw.y, maxY: se.y };
})();

// Game angle (rad, 0 = East, +PI/2 = South) <-> Compass degrees (0 = North, 90 = East)
export function gameAngleToCompassDeg(rad) {
  let deg = rad * RAD2DEG + 90;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

export function compassDegToGameAngle(deg) {
  return (deg - 90) * DEG2RAD;
}

export function distanceMeters(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
