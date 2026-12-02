export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'victory' | 'busted' | null;

export type DistrictId = 'meskel' | 'bole' | 'piazza' | 'entoto';

export type VehicleKind =
  | 'abay_coupe'
  | 'lada_taxi'
  | 'bajaj'
  | 'minibus'
  | 'electric_suv'
  | 'police_cruiser'
  | 'enforcer_suv';

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  turnRate: number;
  driftGrip: number;
  radius: number;
  hullMax: number;
  mass: number;
}

export interface VehicleState {
  id: string;
  kind: VehicleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  speed: number;
  steerAngle: number;
  hull: number;
  hullMax: number;
  nitro: number;
  airborne: boolean;
  airTime: number;
  isCivilian: boolean;
  isPolice: boolean;
  wrecked: boolean;
  hitFlash: number;
  laneAxis?: 'x' | 'z';
  laneDir?: 1 | -1;
  laneCoord?: number;
}

export interface PlayerFootState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  grounded: boolean;
  walkCycle: number;
  attackCooldown: number;
  attackTimer: number;
}

export interface BuildingBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  district: DistrictId;
  style: 'bole_tower' | 'piazza_heritage' | 'meskel_stand' | 'market_block';
  colorHex: number;
}

export interface RampBox {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  angle: number; // Direction the ramp launches toward (+Z local)
}

export interface PickupItem {
  id: string;
  type: 'cash' | 'coffee' | 'vault' | 'spice';
  x: number;
  z: number;
  value: number;
  collected: boolean;
  respawnTimer: number;
  missionIndex?: number;
}

export type PoliceArchetype = 'cruiser' | 'enforcer' | 'drone';

export interface PoliceUnitState {
  id: string;
  archetype: PoliceArchetype;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  windupTimer: number;
  cooldownTimer: number;
  telegraphX: number;
  telegraphZ: number;
  telegraphActive: boolean;
  koTimer: number;
  orbitPhase: number;
}

export type MissionPillar = 'traffic' | 'light_rail' | 'minibus' | 'marketplace' | 'pursuit';

export interface ContractMission {
  index: number;
  actLabel: string;
  pillar: MissionPillar;
  pillarLabel: string;
  title: string;
  district: string;
  description: string;
  localTip: string;
  reward: number;
  timeLimit: number;
  checkpoints: Array<{ x: number; z: number; label: string }>;
  requiredCollectibles?: number;
  requiredMinibusStops?: number;
  requiredTakedowns?: number;
}

export interface MinibusStop {
  id: string;
  label: string;
  x: number;
  z: number;
  fareBase: number;
}

export interface GarageZone {
  id: string;
  label: string;
  x: number;
  z: number;
  cost: number;
}

export type HustlePhase = 'idle' | 'delivering' | 'maps_route';

export interface MapsSyncedRoute {
  placeId: string;
  label: string;
  address: string;
  targetX: number;
  targetZ: number;
  lat: number;
  lng: number;
  realDistanceMeters: number;
  realDurationMillis: number;
  rewardEtb: number;
  waypoints: Array<{ x: number; z: number }>;
}

export interface HustleZone {
  id: string;
  label: string;
  district: DistrictId;
  x: number;
  z: number;
  reward: number;
  timeLimit: number;
  cooldownTimer: number;
}

export interface HustleHudState {
  active: boolean;
  eligibleVehicle: boolean;
  phase: HustlePhase;
  targetLabel: string;
  distanceMeters: number;
  arrowDeg: number;
  timeLeft: number | null;
  reward: number;
  hustlesCompleted: number;
  passengerName: string | null;
  isMapsSynced?: boolean;
  realDistanceMeters?: number | null;
  realDurationMinutes?: number | null;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind:
    | 'police'
    | 'mission'
    | 'pickup'
    | 'vehicle'
    | 'hustle_pickup'
    | 'hustle_dropoff'
    | 'maps_target'
    | 'minibus_stop'
    | 'light_rail'
    | 'garage';
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  districtName: string;
  hp: number;
  maxHp: number;
  vehicleHull: number;
  vehicleHullMax: number;
  inVehicle: boolean;
  vehicleName: string;
  speedKmh: number;
  nitro: number;
  cash: number;
  stuntScore: number;
  wantedStars: number;
  wantedHeat: number;
  camouflageActive: boolean;
  reputationPoints: number;
  reputationTitle: string;
  missionIndex: number;
  missionTag: string;
  missionTitle: string;
  missionObjective: string;
  missionTimer: number | null;
  missionProgress: number;
  missionTotal: number;
  contractsCompleted: number;
  totalContracts: number;
  peakStars: number;
  nearbyVehiclePrompt: string | null;
  bannerText: string | null;
  radioName: string;
  radioEnabled: boolean;
  muted: boolean;
  playerX: number;
  playerZ: number;
  playerAngle: number;
  gpsLat: number;
  gpsLng: number;
  blips: MinimapBlip[];
  mapsRoutePath: Array<{ x: number; z: number }>;
  damageFlash: number;
  lightRailX: number;
  weyalaActive: boolean;
  weyalaPassengers: number;
  weyalaStopsDone: number;
  weyalaNextStop: string;
  weyalaDistance: number;
  weyalaArrowDeg: number;
  hustle: HustleHudState;
}
