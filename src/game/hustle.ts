import { forwardFromAngle } from './physics';
import { HustlePhase, HustleZone, MapsSyncedRoute, MinibusStop, VehicleKind } from './types';

export const MERKATO_DROPOFF = {
  x: -72,
  z: 0,
  label: 'Merkato Market Hub',
  radius: 6.0,
};

export const MINIBUS_STOPS: MinibusStop[] = [
  { id: 'stop_bole', label: 'Bole Medhanialem Stop', x: 48, z: -4.8, fareBase: 650 },
  { id: 'stop_meskel', label: 'Meskel Rail Transit', x: 4, z: -34.8, fareBase: 750 },
  { id: 'stop_piazza', label: 'Piazza Heritage Line', x: -42, z: 4.8, fareBase: 850 },
  { id: 'stop_merkato', label: 'Merkato Terminal', x: -72, z: 4.8, fareBase: 950 },
];

export const HUSTLE_PASSENGER_NAMES = [
  'Dawit (Coffee Trader)',
  'Selam (Bole Stylist)',
  'Abebe (AAU Student)',
  'Hanna (Merkato Merchant)',
];

export function createHustleZones(): HustleZone[] {
  return [
    {
      id: 'hustle_meskel_curb',
      label: 'Meskel Square Curb',
      district: 'meskel',
      x: 14,
      z: 5.4,
      reward: 1400,
      timeLimit: 42,
      cooldownTimer: 0,
    },
    {
      id: 'hustle_meskel_north',
      label: 'Meskel Amphitheater',
      district: 'meskel',
      x: -16,
      z: -13,
      reward: 1250,
      timeLimit: 38,
      cooldownTimer: 0,
    },
    {
      id: 'hustle_bole_med',
      label: 'Bole Medhanialem',
      district: 'bole',
      x: 46,
      z: 5.4,
      reward: 1750,
      timeLimit: 48,
      cooldownTimer: 0,
    },
    {
      id: 'hustle_bole_sky',
      label: 'Bole Skylight',
      district: 'bole',
      x: 74,
      z: -5.4,
      reward: 2100,
      timeLimit: 55,
      cooldownTimer: 0,
    },
  ];
}

export function isHustleVehicle(kind: VehicleKind | null | undefined): boolean {
  return kind === 'lada_taxi' || kind === 'bajaj';
}

export function isTransitCamoVehicle(kind: VehicleKind | null | undefined): boolean {
  return kind === 'lada_taxi' || kind === 'bajaj' || kind === 'minibus';
}

export function evaluateGhostRideSwap(
  prevKind: VehicleKind | null | undefined,
  nextKind: VehicleKind | null | undefined,
  currentHeat: number,
): { triggered: boolean; heatDrop: number } {
  if (currentHeat < 10) return { triggered: false, heatDrop: 0 };
  if (!isTransitCamoVehicle(nextKind)) return { triggered: false, heatDrop: 0 };
  if (prevKind && isTransitCamoVehicle(prevKind)) return { triggered: false, heatDrop: 0 };
  const reduction = nextKind === 'minibus' ? 32 : 22;
  return { triggered: true, heatDrop: Math.min(currentHeat, reduction) };
}

export function getReputationRank(points: number): string {
  if (points >= 1200) return 'Addis Street Boss';
  if (points >= 750) return 'Merkato Broker';
  if (points >= 400) return 'Weyala Captain';
  if (points >= 150) return 'Bole Runner';
  return 'Meskel Rookie';
}

/**
 * Returns bearing in degrees relative to player/camera forward heading:
 * 0 = straight ahead, +90 = right, -90 = left, +/-180 = behind.
 */
export function computeDirectionalBearingDeg(
  px: number,
  pz: number,
  playerAngle: number,
  tx: number,
  tz: number,
): number {
  const dx = tx - px;
  const dz = tz - pz;
  if (Math.hypot(dx, dz) < 0.05) return 0;

  const { fx, fz } = forwardFromAngle(playerAngle);
  const rx = Math.cos(playerAngle);
  const rz = -Math.sin(playerAngle);

  const dotFwd = dx * fx + dz * fz;
  const dotRight = dx * rx + dz * rz;
  return (Math.atan2(dotRight, dotFwd) * 180) / Math.PI;
}

export function findNearestAvailableHustleZone(
  px: number,
  pz: number,
  zones: HustleZone[],
): HustleZone | null {
  let best: HustleZone | null = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.cooldownTimer > 0) continue;
    const dSq = (z.x - px) ** 2 + (z.z - pz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = z;
    }
  }
  return best;
}

export interface WeyalaRouteState {
  stopIndex: number;
  passengers: number;
  stopsCompleted: number;
  cooldownTimer: number;
}

export interface WeyalaStepEvent {
  boarded?: {
    stop: MinibusStop;
    boardedCount: number;
    fareEarned: number;
    nextStop: MinibusStop;
  };
}

export function stepWeyalaSimulation(
  state: WeyalaRouteState,
  px: number,
  pz: number,
  vehicleKind: VehicleKind | null,
  dt: number,
): WeyalaStepEvent {
  if (state.cooldownTimer > 0) {
    state.cooldownTimer = Math.max(0, state.cooldownTimer - dt);
  }
  if (vehicleKind !== 'minibus' || state.cooldownTimer > 0) {
    return {};
  }

  const currentStop = MINIBUS_STOPS[state.stopIndex % MINIBUS_STOPS.length];
  const dist = Math.hypot(px - currentStop.x, pz - currentStop.z);
  if (dist <= 5.4) {
    const boardedCount = 2 + (state.stopsCompleted % 3);
    const fareEarned = currentStop.fareBase + boardedCount * 90;
    state.passengers = Math.min(14, (state.passengers % 11) + boardedCount);
    state.stopsCompleted += 1;
    state.stopIndex = (state.stopIndex + 1) % MINIBUS_STOPS.length;
    state.cooldownTimer = 1.6;
    const nextStop = MINIBUS_STOPS[state.stopIndex];
    return {
      boarded: {
        stop: currentStop,
        boardedCount,
        fareEarned,
        nextStop,
      },
    };
  }
  return {};
}

export interface HustleSimulationState {
  phase: HustlePhase;
  timeLeft: number;
  activeReward: number;
  activeOriginLabel: string;
  passengerName: string | null;
  hustlesCompleted: number;
  hintCooldown: number;
  syncedRoute?: MapsSyncedRoute | null;
}

export interface HustleStepEvent {
  pickedUp?: { zone: HustleZone; passengerName: string; reward: number; timeLimit: number };
  delivered?: { totalReward: number; bonus: number; passengerName: string | null; label?: string };
  timedOut?: boolean;
  needsTaxiHint?: boolean;
}

export function stepHustleSimulation(
  state: HustleSimulationState,
  zones: HustleZone[],
  px: number,
  pz: number,
  vehicleKind: VehicleKind | null,
  dt: number,
): HustleStepEvent {
  const out: HustleStepEvent = {};

  if (state.hintCooldown > 0) {
    state.hintCooldown = Math.max(0, state.hintCooldown - dt);
  }

  for (let i = 0; i < zones.length; i++) {
    if (zones[i].cooldownTimer > 0) {
      zones[i].cooldownTimer = Math.max(0, zones[i].cooldownTimer - dt);
    }
  }

  const eligible = isHustleVehicle(vehicleKind);

  if (state.phase === 'maps_route' && state.syncedRoute) {
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    const target = state.syncedRoute;
    const dist = Math.hypot(px - target.targetX, pz - target.targetZ);
    if (dist <= 6.5) {
      const timeBonus = Math.round(state.timeLeft * 20);
      const cabBonus = eligible ? Math.round(state.activeReward * 0.25) : 0;
      const totalReward = state.activeReward + timeBonus + cabBonus;
      const label = target.label;
      state.phase = 'idle';
      state.timeLeft = 0;
      state.activeReward = 0;
      state.passengerName = null;
      state.syncedRoute = null;
      state.hustlesCompleted += 1;
      out.delivered = { totalReward, bonus: timeBonus + cabBonus, passengerName: null, label };
      return out;
    }

    if (state.timeLeft <= 0) {
      state.phase = 'idle';
      state.timeLeft = 0;
      state.activeReward = 0;
      state.passengerName = null;
      state.syncedRoute = null;
      out.timedOut = true;
    }
    return out;
  }

  if (state.phase === 'idle') {
    for (let i = 0; i < zones.length; i++) {
      const zone = zones[i];
      if (zone.cooldownTimer > 0) continue;
      const dist = Math.hypot(px - zone.x, pz - zone.z);
      if (dist <= 4.8) {
        if (eligible) {
          const pax =
            HUSTLE_PASSENGER_NAMES[state.hustlesCompleted % HUSTLE_PASSENGER_NAMES.length];
          state.phase = 'delivering';
          state.timeLeft = zone.timeLimit;
          state.activeReward = zone.reward;
          state.activeOriginLabel = zone.label;
          state.passengerName = pax;
          zone.cooldownTimer = 18;
          out.pickedUp = {
            zone,
            passengerName: pax,
            reward: zone.reward,
            timeLimit: zone.timeLimit,
          };
          return out;
        } else if (state.hintCooldown <= 0) {
          state.hintCooldown = 4.0;
          out.needsTaxiHint = true;
          return out;
        }
      }
    }
    return out;
  }

  // Delivering to Merkato
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  const distToMerkato = Math.hypot(px - MERKATO_DROPOFF.x, pz - MERKATO_DROPOFF.z);
  if (distToMerkato <= MERKATO_DROPOFF.radius && eligible) {
    const bonus = Math.round(state.timeLeft * 25);
    const totalReward = state.activeReward + bonus;
    const pax = state.passengerName;
    state.phase = 'idle';
    state.timeLeft = 0;
    state.activeReward = 0;
    state.passengerName = null;
    state.hustlesCompleted += 1;
    out.delivered = { totalReward, bonus, passengerName: pax };
    return out;
  }

  if (state.timeLeft <= 0) {
    state.phase = 'idle';
    state.timeLeft = 0;
    state.activeReward = 0;
    state.passengerName = null;
    out.timedOut = true;
  }

  return out;
}
