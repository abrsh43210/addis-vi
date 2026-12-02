import {
  BuildingBox,
  ContractMission,
  DistrictId,
  GarageZone,
  PickupItem,
  RampBox,
  VehicleKind,
  VehicleSpec,
} from './types';

export const WORLD_HALF_SIZE = 132;
export const PLAYABLE_BOUND = 122;

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  abay_coupe: {
    kind: 'abay_coupe',
    name: 'Abay GT Coupe',
    maxSpeed: 38,
    reverseSpeed: 14,
    accel: 30,
    turnRate: 2.75,
    driftGrip: 4.5,
    radius: 1.55,
    hullMax: 120,
    mass: 1.3,
  },
  lada_taxi: {
    kind: 'lada_taxi',
    name: 'Addis Blue Taxi',
    maxSpeed: 31,
    reverseSpeed: 12,
    accel: 23,
    turnRate: 2.6,
    driftGrip: 4.0,
    radius: 1.5,
    hullMax: 100,
    mass: 1.15,
  },
  bajaj: {
    kind: 'bajaj',
    name: 'Bole Bajaj 3W',
    maxSpeed: 27,
    reverseSpeed: 10,
    accel: 26,
    turnRate: 3.3,
    driftGrip: 5.5,
    radius: 1.15,
    hullMax: 75,
    mass: 0.75,
  },
  minibus: {
    kind: 'minibus',
    name: 'Addis White Minibus',
    maxSpeed: 28,
    reverseSpeed: 11,
    accel: 19,
    turnRate: 2.2,
    driftGrip: 3.9,
    radius: 1.75,
    hullMax: 140,
    mass: 1.7,
  },
  electric_suv: {
    kind: 'electric_suv',
    name: 'Bole Electric SUV',
    maxSpeed: 35,
    reverseSpeed: 14,
    accel: 31,
    turnRate: 2.55,
    driftGrip: 4.9,
    radius: 1.65,
    hullMax: 135,
    mass: 1.55,
  },
  police_cruiser: {
    kind: 'police_cruiser',
    name: 'Federal Interceptor',
    maxSpeed: 36,
    reverseSpeed: 14,
    accel: 28,
    turnRate: 2.7,
    driftGrip: 4.8,
    radius: 1.6,
    hullMax: 130,
    mass: 1.45,
  },
  enforcer_suv: {
    kind: 'enforcer_suv',
    name: 'Addis Enforcer SUV',
    maxSpeed: 30,
    reverseSpeed: 12,
    accel: 21,
    turnRate: 2.15,
    driftGrip: 3.8,
    radius: 1.85,
    hullMax: 180,
    mass: 2.1,
  },
};

export function getDistrictAt(x: number, z: number): { id: DistrictId; name: string } {
  if (z < -68) {
    return { id: 'entoto', name: 'Entoto Ridge' };
  }
  if (x > 34) {
    return { id: 'bole', name: 'Bole Avenue' };
  }
  if (x <= -64 && Math.abs(z) <= 22) {
    return { id: 'piazza', name: 'Merkato Market' };
  }
  if (x < -34) {
    return { id: 'piazza', name: 'Piazza Heritage' };
  }
  return { id: 'meskel', name: 'Meskel Square' };
}

// Road centerlines along X and Z: wide 14m boulevards at -80, -40, 0, +40, +80
export const ROAD_COORDS = [-80, -40, 0, 40, 80];

export function createCityBuildings(): BuildingBox[] {
  const buildings: BuildingBox[] = [];

  // City blocks sit between roads:
  // Grid intervals: [-112..-88], [-72..-48], [-32..-8], [8..32], [48..72], [88..112]
  // Note: Center Meskel Square plaza occupies [-28..28, -28..28], kept open with stepped amphitheater stands on North/South edges!
  const slots: Array<{
    cx: number;
    cz: number;
    w: number;
    d: number;
    h: number;
    district: DistrictId;
    style: BuildingBox['style'];
    color: number;
  }> = [
    // Meskel Square Stepped Stands (South & North edges, leaving wide central plaza & avenues open)
    { cx: -22, cz: -23, w: 11, d: 8, h: 6, district: 'meskel', style: 'meskel_stand', color: 0xc2956e },
    { cx: 22, cz: -23, w: 11, d: 8, h: 6, district: 'meskel', style: 'meskel_stand', color: 0xc2956e },
    // Bole Avenue Modern Glass & Terracotta Towers (East side: x > 40)
    { cx: 60, cz: -60, w: 18, d: 18, h: 28, district: 'bole', style: 'bole_tower', color: 0x3b6e8c },
    { cx: 60, cz: -20, w: 20, d: 18, h: 36, district: 'bole', style: 'bole_tower', color: 0x2c5773 },
    { cx: 60, cz: 20, w: 18, d: 20, h: 24, district: 'bole', style: 'bole_tower', color: 0x4b7f8e },
    { cx: 60, cz: 60, w: 20, d: 18, h: 30, district: 'bole', style: 'bole_tower', color: 0x355c7d },
    { cx: 100, cz: -60, w: 18, d: 18, h: 32, district: 'bole', style: 'bole_tower', color: 0x456b80 },
    { cx: 100, cz: -20, w: 18, d: 18, h: 42, district: 'bole', style: 'bole_tower', color: 0x274c66 },
    { cx: 100, cz: 20, w: 18, d: 18, h: 26, district: 'bole', style: 'bole_tower', color: 0x3d7080 },
    { cx: 100, cz: 60, w: 18, d: 18, h: 22, district: 'bole', style: 'bole_tower', color: 0x567b87 },

    // Piazza & Churchill Road Heritage Blocks (West side: x < -40)
    { cx: -60, cz: -60, w: 18, d: 18, h: 12, district: 'piazza', style: 'piazza_heritage', color: 0xd48c5a },
    { cx: -60, cz: -20, w: 20, d: 18, h: 15, district: 'piazza', style: 'piazza_heritage', color: 0xc97b4b },
    { cx: -60, cz: 20, w: 18, d: 20, h: 13, district: 'piazza', style: 'piazza_heritage', color: 0xd9a066 },
    { cx: -60, cz: 60, w: 20, d: 18, h: 14, district: 'piazza', style: 'market_block', color: 0xbd6e4a },
    { cx: -100, cz: -60, w: 18, d: 18, h: 16, district: 'piazza', style: 'piazza_heritage', color: 0xc48b5c },
    { cx: -100, cz: -20, w: 18, d: 18, h: 11, district: 'piazza', style: 'market_block', color: 0xd18a52 },
    { cx: -100, cz: 20, w: 18, d: 18, h: 15, district: 'piazza', style: 'piazza_heritage', color: 0xb86f4c },
    { cx: -100, cz: 60, w: 18, d: 18, h: 12, district: 'piazza', style: 'market_block', color: 0xc9965b },

    // Mid-Boulevard Civic & Hotel Buildings (North & South of Meskel Square)
    { cx: -20, cz: -60, w: 18, d: 16, h: 19, district: 'meskel', style: 'bole_tower', color: 0x5c7280 },
    { cx: 20, cz: -60, w: 18, d: 16, h: 22, district: 'meskel', style: 'bole_tower', color: 0x4c687a },
    { cx: -20, cz: 60, w: 18, d: 16, h: 17, district: 'meskel', style: 'piazza_heritage', color: 0xcf935f },
    { cx: 20, cz: 60, w: 18, d: 16, h: 20, district: 'bole', style: 'bole_tower', color: 0x3b6978 },
    { cx: -20, cz: 100, w: 18, d: 16, h: 14, district: 'piazza', style: 'market_block', color: 0xc47e54 },
    { cx: 20, cz: 100, w: 18, d: 16, h: 18, district: 'bole', style: 'bole_tower', color: 0x456c7d },
    { cx: 60, cz: 100, w: 18, d: 16, h: 24, district: 'bole', style: 'bole_tower', color: 0x325b70 },
    { cx: -60, cz: 100, w: 18, d: 16, h: 13, district: 'piazza', style: 'piazza_heritage', color: 0xc98a5b },

    // Entoto Ridge Foothill Pavilions (far North)
    { cx: -60, cz: -100, w: 16, d: 14, h: 10, district: 'entoto', style: 'piazza_heritage', color: 0xb5865a },
    { cx: 60, cz: -100, w: 16, d: 14, h: 12, district: 'entoto', style: 'bole_tower', color: 0x55737d },
  ];

  slots.forEach((s, idx) => {
    buildings.push({
      id: `bldg_${idx}`,
      minX: s.cx - s.w / 2,
      maxX: s.cx + s.w / 2,
      minZ: s.cz - s.d / 2,
      maxZ: s.cz + s.d / 2,
      height: s.h,
      district: s.district,
      style: s.style,
      colorHex: s.color,
    });
  });

  return buildings;
}

export function createStuntRamps(): RampBox[] {
  return [
    { id: 'ramp_meskel_n', x: 0, z: -18, width: 6.5, length: 9, height: 2.3, angle: Math.PI },
    { id: 'ramp_bole_e', x: 40, z: -8, width: 6.0, length: 9, height: 2.2, angle: Math.PI },
    { id: 'ramp_piazza_w', x: -40, z: 12, width: 6.0, length: 9, height: 2.2, angle: 0 },
    { id: 'ramp_south', x: 18, z: 40, width: 6.0, length: 9, height: 2.0, angle: -Math.PI / 2 },
  ];
}

export function createInitialPickups(): PickupItem[] {
  const cashSpots: Array<[number, number, number]> = [
    [0, 6, 500],
    [40, 0, 750],
    [80, -40, 1000],
    [80, 40, 1000],
    [-40, 0, 750],
    [-80, -40, 1000],
    [-80, 40, 1000],
    [0, -80, 1200],
    [0, 80, 800],
    [40, -80, 900],
    [-40, 80, 900],
    [22, 0, 600],
  ];

  const coffeeSpots: Array<[number, number]> = [
    [-16, 16],
    [40, -40],
    [-40, -40],
    [40, 40],
    [-80, 0],
    [80, 0],
  ];

  const items: PickupItem[] = [];
  cashSpots.forEach(([x, z, value], i) => {
    items.push({
      id: `cash_${i}`,
      type: 'cash',
      x,
      z,
      value,
      collected: false,
      respawnTimer: 0,
    });
  });
  coffeeSpots.forEach(([x, z], i) => {
    items.push({
      id: `coffee_${i}`,
      type: 'coffee',
      x,
      z,
      value: 35,
      collected: false,
      respawnTimer: 0,
    });
  });

  // Vault cases for Piazza / Heritage pickups
  const vaultSpots: Array<[number, number]> = [
    [-40, -20],
    [-80, -20],
    [-80, 20],
    [-40, 40],
  ];
  vaultSpots.forEach(([x, z], i) => {
    items.push({
      id: `vault_${i}`,
      type: 'vault',
      x,
      z,
      value: 1500,
      collected: false,
      respawnTimer: 0,
    });
  });

  // Red Gold Coffee & Berbere Spice Crates inside Merkato alleys for Act IV (Labyrinth of Merkato)
  const spiceSpots: Array<[number, number]> = [
    [-84, -12],
    [-64, -13],
    [-86, 13],
    [-66, 12],
  ];
  spiceSpots.forEach(([x, z], i) => {
    items.push({
      id: `spice_${i}`,
      type: 'spice',
      x,
      z,
      value: 1650,
      collected: false,
      respawnTimer: 0,
      missionIndex: 3,
    });
  });

  return items;
}

export const GARAGE_ZONES: GarageZone[] = [
  { id: 'garage_bole', label: 'Bole Auto Repair', x: 52, z: 28, cost: 200 },
  { id: 'garage_piazza', label: 'Piazza Garage', x: -52, z: 28, cost: 200 },
];

export const CONTRACT_MISSIONS: ContractMission[] = [
  {
    index: 0,
    actLabel: 'ACT I',
    pillar: 'traffic',
    pillarLabel: 'Traffic Navigation',
    title: 'Meskel Gridlock',
    district: 'Meskel Square -> Bole Road',
    description:
      'Weave through Bole rush-hour traffic and Meskel roundabout jams to deliver the encrypted ledger.',
    localTip: 'Narrow Bajajs and Lada taxis slice cleanest between jammed minibuses.',
    reward: 5000,
    timeLimit: 75,
    checkpoints: [
      { x: 40, z: 0, label: 'Bole Medhanialem' },
      { x: 80, z: -20, label: 'Skylight Overpass' },
      { x: 40, z: -80, label: 'Atlas Junction' },
    ],
  },
  {
    index: 1,
    actLabel: 'ACT II',
    pillar: 'light_rail',
    pillarLabel: 'Light Rail',
    title: 'Light Rail Intercept',
    district: 'Legehar -> Meskel Rail -> Hayahulet',
    description:
      'Race the green-and-white Addis Light Rail along the median track corridor to intercept the rail courier.',
    localTip: 'Watch the track crossings along Z -40 so the tram does not clip your bumper.',
    reward: 7500,
    timeLimit: 85,
    checkpoints: [
      { x: -40, z: -34, label: 'Legehar Crossing' },
      { x: 0, z: -34, label: 'Meskel Rail Station' },
      { x: 80, z: -34, label: 'Hayahulet Terminal' },
    ],
  },
  {
    index: 2,
    actLabel: 'ACT III',
    pillar: 'minibus',
    pillarLabel: 'Minibus Weyala',
    title: "The Weyala's Cut",
    district: 'Bole -> Meskel -> Piazza Transit Line',
    description:
      'Commandeer an Addis White Minibus, fill 3 Weyala commuter stops to blend into traffic, then clear Meskel Hub.',
    localTip: 'Driving a Minibus grants Street Camouflage—dropping police heat fast.',
    reward: 9500,
    timeLimit: 105,
    requiredMinibusStops: 3,
    checkpoints: [{ x: 16, z: 0, label: 'Meskel Transit Hub' }],
  },
  {
    index: 3,
    actLabel: 'ACT IV',
    pillar: 'marketplace',
    pillarLabel: 'Merkato Market',
    title: 'Labyrinth of Merkato',
    district: 'Merkato Alleys -> Piazza Exchange',
    description:
      'Thread Merkato spice stalls on foot to recover 4 Red Gold crates, then deliver them to Piazza.',
    localTip: 'Hop out on foot to weave between Merkato awnings and vendor carts.',
    reward: 11500,
    timeLimit: 115,
    requiredCollectibles: 4,
    checkpoints: [{ x: -40, z: 20, label: 'Piazza Spice Exchange' }],
  },
  {
    index: 4,
    actLabel: 'ACT V',
    pillar: 'pursuit',
    pillarLabel: 'Highland Finale',
    title: 'Entoto Extraction',
    district: 'Piazza -> Shiro Meda -> Entoto Ridge',
    description:
      'Disable 3 Federal Pursuit Units, swap into transit cover or climb past Shiro Meda stalls to Entoto Lookout.',
    localTip: 'Swapping out of a hot coupe into a Minibus or Taxi triggers a Ghost Ride heat drop.',
    reward: 15000,
    timeLimit: 125,
    requiredTakedowns: 3,
    checkpoints: [{ x: 0, z: -104, label: 'Entoto Ridge Lookout' }],
  },
];

