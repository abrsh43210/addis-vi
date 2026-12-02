import { PLAYABLE_BOUND } from './cityLayout';

export interface GeoPoint {
  lat: number;
  lng: number;
}

/**
 * Real-world Meskel Square center in Addis Ababa, Ethiopia.
 * 3D world origin (x = 0, z = 0) aligns directly with this anchor.
 */
export const MESKEL_SQUARE_LATLNG: GeoPoint = {
  lat: 9.0108,
  lng: 38.7612,
};

/**
 * 1 game world unit represents 24 meters across Addis Ababa so the
 * playable city (~244 units across) spans ~5.8 km (Merkato <-> Bole, Piazza <-> Meskel).
 */
export const GEO_METERS_PER_WORLD_UNIT = 24;

const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LNG = 109200; // cos(9.01 deg) * 111,320m

export function worldToLatLng(x: number, z: number): GeoPoint {
  const eastMeters = x * GEO_METERS_PER_WORLD_UNIT;
  const northMeters = -z * GEO_METERS_PER_WORLD_UNIT;
  return {
    lat: MESKEL_SQUARE_LATLNG.lat + northMeters / METERS_PER_DEG_LAT,
    lng: MESKEL_SQUARE_LATLNG.lng + eastMeters / METERS_PER_DEG_LNG,
  };
}

export function latLngToWorld(
  lat: number,
  lng: number,
  clampBound = PLAYABLE_BOUND - 6,
): { x: number; z: number; clamped: boolean } {
  const northMeters = (lat - MESKEL_SQUARE_LATLNG.lat) * METERS_PER_DEG_LAT;
  const eastMeters = (lng - MESKEL_SQUARE_LATLNG.lng) * METERS_PER_DEG_LNG;
  const rawX = eastMeters / GEO_METERS_PER_WORLD_UNIT;
  const rawZ = -northMeters / GEO_METERS_PER_WORLD_UNIT;

  const x = Math.max(-clampBound, Math.min(clampBound, rawX));
  const z = Math.max(-clampBound, Math.min(clampBound, rawZ));
  const clamped = Math.abs(x - rawX) > 0.01 || Math.abs(z - rawZ) > 0.01;
  return { x, z, clamped };
}

export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function projectPolylineToWorld(
  path: GeoPoint[],
  maxSamples = 18,
): Array<{ x: number; z: number }> {
  if (path.length === 0) return [];
  if (path.length === 1) {
    const p = latLngToWorld(path[0].lat, path[0].lng);
    return [{ x: p.x, z: p.z }];
  }

  const out: Array<{ x: number; z: number }> = [];
  const step = Math.max(1, Math.floor((path.length - 1) / Math.max(1, maxSamples - 1)));
  for (let i = 0; i < path.length; i += step) {
    const pt = latLngToWorld(path[i].lat, path[i].lng);
    out.push({ x: Number(pt.x.toFixed(2)), z: Number(pt.z.toFixed(2)) });
  }
  const last = path[path.length - 1];
  const lastWorld = latLngToWorld(last.lat, last.lng);
  const tail = out[out.length - 1];
  if (!tail || Math.hypot(tail.x - lastWorld.x, tail.z - lastWorld.z) > 0.5) {
    out.push({ x: Number(lastWorld.x.toFixed(2)), z: Number(lastWorld.z.toFixed(2)) });
  }
  return out;
}

export function calculateRealDataHustleFare(
  distanceMeters: number,
  durationMillis: number,
): { rewardEtb: number; timeLimitSec: number } {
  const safeDist = Math.max(200, distanceMeters);
  const safeDurationSec = Math.max(20, Math.round(durationMillis / 1000));
  // Addis real-data dispatch fare: base ETB 450 + ETB 450 per km + congestion premium
  const km = safeDist / 1000;
  const congestionFactor = Math.min(1.5, Math.max(1.0, safeDurationSec / Math.max(45, km * 95)));
  const rewardEtb = Math.round((450 + km * 480 * congestionFactor) / 50) * 50;
  // Game time limit scaled comfortably for fast arcade driving across the scaled city
  const timeLimitSec = Math.max(35, Math.min(140, Math.round(28 + (safeDist / GEO_METERS_PER_WORLD_UNIT) * 0.45)));
  return { rewardEtb, timeLimitSec };
}

export function formatLatLngShort(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${ns} ${Math.abs(lng).toFixed(4)}°${ew}`;
}
