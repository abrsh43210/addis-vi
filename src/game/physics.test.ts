import test from 'node:test';
import assert from 'node:assert/strict';
import { AddisAudioEngine, RADIO_STATIONS } from './audio';
import {
  CONTRACT_MISSIONS,
  createCityBuildings,
  createInitialPickups,
  createStuntRamps,
  GARAGE_ZONES,
  getDistrictAt,
} from './cityLayout';
import {
  calculateRealDataHustleFare,
  formatLatLngShort,
  haversineMeters,
  latLngToWorld,
  MESKEL_SQUARE_LATLNG,
  projectPolylineToWorld,
  worldToLatLng,
} from './geoSim';
import {
  computeDirectionalBearingDeg,
  createHustleZones,
  evaluateGhostRideSwap,
  findNearestAvailableHustleZone,
  getReputationRank,
  isHustleVehicle,
  isTransitCamoVehicle,
  MERKATO_DROPOFF,
  MINIBUS_STOPS,
  stepHustleSimulation,
  stepWeyalaSimulation,
} from './hustle';
import {
  checkCircleOverlap,
  computeWantedDecay,
  evaluateRampHeight,
  heatToStars,
  LIGHT_RAIL_STATIONS_X,
  LIGHT_RAIL_Z,
  resolveCircleAABBs,
  stepFootPhysics,
  stepLightRailTrain,
  stepPoliceUnit,
  stepVehiclePhysics,
} from './physics';
import { PlayerFootState, PoliceUnitState, VehicleState } from './types';

function makeVehicle(overrides: Partial<VehicleState> = {}): VehicleState {
  return {
    id: 'test_car',
    kind: 'abay_coupe',
    x: 0,
    y: 0,
    z: 30,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    speed: 0,
    steerAngle: 0,
    hull: 120,
    hullMax: 120,
    nitro: 100,
    airborne: false,
    airTime: 0,
    isCivilian: false,
    isPolice: false,
    wrecked: false,
    hitFlash: 0,
    ...overrides,
  };
}

test('vehicle accelerates north (-Z) when throttle is held at angle 0', () => {
  const car = makeVehicle({ x: 0, z: 32, angle: 0 });
  const ramps = createStuntRamps();
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(
      car,
      { throttle: 1, steer: 0, handbrake: false, boost: false },
      1 / 60,
      ramps,
    );
  }
  assert.ok(car.z < 30, `expected car to move north (-Z), got z=${car.z}`);
  assert.ok(car.speed > 10, `expected speed > 10, got ${car.speed}`);
});

test('vehicle nitro boost consumes nitro and exceeds base maxSpeed', () => {
  const car = makeVehicle({ x: 0, z: 40, nitro: 100 });
  const ramps = createStuntRamps();
  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(
      car,
      { throttle: 1, steer: 0, handbrake: false, boost: true },
      1 / 30,
      ramps,
    );
  }
  assert.ok(car.nitro < 100, 'expected nitro to be consumed');
  assert.ok(car.speed > 38, `expected boosted speed > 38, got ${car.speed}`);
});

test('AABB collision resolution pushes vehicle smoothly out of buildings', () => {
  const buildings = createCityBuildings();
  const res = resolveCircleAABBs(50.5, -20, 1.55, buildings);
  assert.equal(res.hitImpact, true);
  assert.ok(res.x <= 50 - 1.54, `expected pushed outside minX, got ${res.x}`);
});

test('stunt ramp elevates vehicle and triggers airborne state', () => {
  const ramps = createStuntRamps();
  const ramp = ramps[0];
  const h = evaluateRampHeight(ramp.x, ramp.z, ramps);
  assert.equal(h.onRamp, true);
  assert.ok(h.height > 0.5, 'expected midpoint of ramp to have elevation');
});

test('foot movement obeys camera yaw and jump returns cleanly to ground', () => {
  const p: PlayerFootState = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    grounded: true,
    walkCycle: 0,
    attackCooldown: 0,
    attackTimer: 0,
  };
  stepFootPhysics(
    p,
    { moveX: 0, moveZ: -1, sprint: true, jumpJustPressed: true, cameraYaw: 0 },
    0.05,
  );
  assert.equal(p.grounded, false);
  assert.ok(p.y > 0, 'expected player to jump upward');
  assert.ok(p.z < 0, 'expected forward movement along -Z');
});

test('wanted star thresholds and decay behave deterministically', () => {
  assert.equal(heatToStars(0), 0);
  assert.equal(heatToStars(12), 1);
  assert.equal(heatToStars(30), 2);
  assert.equal(heatToStars(55), 3);
  assert.equal(heatToStars(80), 4);
  assert.equal(heatToStars(100), 5);

  const decayedHidden = computeWantedDecay(50, false, 2);
  const decayedSeen = computeWantedDecay(50, true, 2);
  assert.ok(decayedHidden < decayedSeen, 'wanted heat should decay faster out of sight');
});

test('drone AI telegraphs ground strike ring before firing attack', () => {
  const buildings = createCityBuildings();
  const drone: PoliceUnitState = {
    id: 'drone_1',
    archetype: 'drone',
    x: 5,
    y: 8.5,
    z: 5,
    vx: 0,
    vz: 0,
    angle: 0,
    hp: 40,
    maxHp: 40,
    hitFlash: 0,
    windupTimer: 0,
    cooldownTimer: 0,
    telegraphX: 0,
    telegraphZ: 0,
    telegraphActive: false,
    koTimer: 0,
    orbitPhase: 0,
  };

  const s1 = stepPoliceUnit(drone, 0, 0, 0, 0, 0.1, buildings);
  assert.equal(drone.telegraphActive, true);
  assert.equal(s1.firedAttack, false);

  let fired = false;
  for (let i = 0; i < 20; i++) {
    const step = stepPoliceUnit(drone, 0, 0, 0, 0, 0.05, buildings);
    if (step.firedAttack) {
      fired = true;
      assert.ok(step.attackDamage > 0);
    }
  }
  assert.equal(fired, true, 'expected drone to fire after telegraph windup');
});

test('district lookup maps Addis Ababa neighborhoods accurately', () => {
  assert.equal(getDistrictAt(0, 0).id, 'meskel');
  assert.equal(getDistrictAt(60, 0).id, 'bole');
  assert.equal(getDistrictAt(-60, 0).id, 'piazza');
  assert.equal(getDistrictAt(-72, 0).name, 'Merkato Market');
  assert.equal(getDistrictAt(0, -90).id, 'entoto');
  assert.equal(checkCircleOverlap(0, 0, 2, 1, 1, 2), true);
  assert.equal(checkCircleOverlap(0, 0, 1, 10, 10, 1), false);
});

test('hustle eligibility restricts fares to Lada Taxi and Bajaj only', () => {
  assert.equal(isHustleVehicle('lada_taxi'), true);
  assert.equal(isHustleVehicle('bajaj'), true);
  assert.equal(isHustleVehicle('abay_coupe'), false);
  assert.equal(isHustleVehicle('electric_suv'), false);
  assert.equal(isHustleVehicle(null), false);
});

test('directional arrow bearing maps relative target direction accurately', () => {
  assert.ok(Math.abs(computeDirectionalBearingDeg(30, 0, Math.PI / 2, 10, 0)) < 0.01);
  assert.ok(Math.abs(computeDirectionalBearingDeg(30, 0, Math.PI / 2, 30, -10) - 90) < 0.01);
  assert.ok(Math.abs(computeDirectionalBearingDeg(30, 0, Math.PI / 2, 30, 10) + 90) < 0.01);
  assert.ok(Math.abs(Math.abs(computeDirectionalBearingDeg(30, 0, Math.PI / 2, 50, 0)) - 180) < 0.01);
});

test('hustle mission picks up passenger in Lada/Bajaj and pays Birr at Merkato', () => {
  const zones = createHustleZones();
  const state = {
    phase: 'idle' as const,
    timeLeft: 0,
    activeReward: 0,
    activeOriginLabel: '',
    passengerName: null as string | null,
    hustlesCompleted: 0,
    hintCooldown: 0,
    syncedRoute: null,
  };

  const meskelZone = zones[0];
  const wrongEv = stepHustleSimulation(state, zones, meskelZone.x, meskelZone.z, 'abay_coupe', 0.1);
  assert.equal(wrongEv.needsTaxiHint, true);
  assert.equal(state.phase, 'idle');

  const pickEv = stepHustleSimulation(state, zones, meskelZone.x, meskelZone.z, 'lada_taxi', 0.1);
  assert.ok(pickEv.pickedUp);
  assert.equal(state.phase, 'delivering');
  assert.ok(state.timeLeft > 30);

  const dropEv = stepHustleSimulation(
    state,
    zones,
    MERKATO_DROPOFF.x,
    MERKATO_DROPOFF.z,
    'lada_taxi',
    1.0,
  );
  assert.ok(dropEv.delivered);
  assert.ok(dropEv.delivered.totalReward > meskelZone.reward);
  assert.equal(state.phase, 'idle');
  assert.equal(state.hustlesCompleted, 1);

  const nextNearest = findNearestAvailableHustleZone(meskelZone.x, meskelZone.z, zones);
  assert.ok(nextNearest && nextNearest.id !== meskelZone.id, 'picked zone should enter cooldown');
});

test('geoSim projects Meskel Square anchor and clamps distant coordinates safely', () => {
  const originGeo = worldToLatLng(0, 0);
  assert.equal(originGeo.lat, MESKEL_SQUARE_LATLNG.lat);
  assert.equal(originGeo.lng, MESKEL_SQUARE_LATLNG.lng);

  const roundTrip = latLngToWorld(originGeo.lat, originGeo.lng);
  assert.equal(roundTrip.clamped, false);
  assert.ok(Math.abs(roundTrip.x) < 0.001);
  assert.ok(Math.abs(roundTrip.z) < 0.001);

  const boleGeo = worldToLatLng(60, 0);
  assert.ok(boleGeo.lng > MESKEL_SQUARE_LATLNG.lng, 'eastward +X must increase longitude');

  const clamped = latLngToWorld(9.2, 39.2);
  assert.equal(clamped.clamped, true);
  assert.ok(clamped.x <= 116 && clamped.z >= -116);

  const dist = haversineMeters(originGeo, boleGeo);
  assert.ok(dist > 1300 && dist < 1600, `expected ~1440m, got ${dist}`);
  assert.equal(formatLatLngShort(9.0108, 38.7612), '9.0108°N 38.7612°E');
});

test('calculateRealDataHustleFare and projectPolylineToWorld compute valid real-data dispatches', () => {
  const fareShort = calculateRealDataHustleFare(800, 120000);
  const fareLong = calculateRealDataHustleFare(3500, 480000);
  assert.ok(fareLong.rewardEtb > fareShort.rewardEtb);
  assert.ok(fareShort.timeLimitSec >= 35);

  const sampled = projectPolylineToWorld(
    [
      { lat: 9.0108, lng: 38.7612 },
      { lat: 9.012, lng: 38.7712 },
      { lat: 9.014, lng: 38.7812 },
    ],
    6,
  );
  assert.equal(sampled.length, 3);
  assert.ok(sampled[2].x > sampled[0].x);
});

test('synced Google Maps route hustle completes at target and pays Lada/Bajaj bonus', () => {
  const zones = createHustleZones();
  const state = {
    phase: 'maps_route' as const,
    timeLeft: 45,
    activeReward: 1600,
    activeOriginLabel: 'Bole Medhanialem',
    passengerName: 'Live Dispatch: Bole Medhanialem',
    hustlesCompleted: 0,
    hintCooldown: 0,
    syncedRoute: {
      placeId: 'place_bole',
      label: 'Bole Medhanialem',
      address: 'Bole Rd, Addis Ababa',
      targetX: 48,
      targetZ: 4,
      lat: 9.01,
      lng: 38.772,
      realDistanceMeters: 1900,
      realDurationMillis: 240000,
      rewardEtb: 1600,
      waypoints: [{ x: 10, z: 0 }, { x: 48, z: 4 }],
    },
  };

  const ev = stepHustleSimulation(state, zones, 47, 4, 'lada_taxi', 1.0);
  assert.ok(ev.delivered);
  assert.equal(ev.delivered.label, 'Bole Medhanialem');
  assert.ok(ev.delivered.totalReward > 1600);
  assert.equal(state.phase, 'idle');
  assert.equal(state.syncedRoute, null);
  assert.equal(state.hustlesCompleted, 1);
});

test('5-Act Addis campaign covers all local pillars with Merkato crates and Garages', () => {
  assert.equal(CONTRACT_MISSIONS.length, 5);
  assert.deepEqual(
    CONTRACT_MISSIONS.map((m) => m.pillar),
    ['traffic', 'light_rail', 'minibus', 'marketplace', 'pursuit'],
  );
  assert.equal(CONTRACT_MISSIONS[2].requiredMinibusStops, 3);
  assert.equal(CONTRACT_MISSIONS[3].requiredCollectibles, 4);
  assert.equal(CONTRACT_MISSIONS[4].requiredTakedowns, 3);

  const pickups = createInitialPickups();
  const spiceCrates = pickups.filter((p) => p.type === 'spice');
  assert.equal(spiceCrates.length, 4);
  assert.ok(spiceCrates.every((p) => p.missionIndex === 3));
  assert.ok(GARAGE_ZONES.length >= 2);
});

test('Weyala minibus simulation boards commuters along stops and rotates route', () => {
  const state = { stopIndex: 0, passengers: 0, stopsCompleted: 0, cooldownTimer: 0 };
  const s0 = MINIBUS_STOPS[0];

  // Not driving minibus should ignore stop
  const nonBus = stepWeyalaSimulation(state, s0.x, s0.z, 'lada_taxi', 0.1);
  assert.equal(nonBus.boarded, undefined);

  // Driving minibus at stop 0 boards passengers and advances stopIndex
  const ev = stepWeyalaSimulation(state, s0.x, s0.z, 'minibus', 0.1);
  assert.ok(ev.boarded);
  assert.equal(ev.boarded.stop.id, s0.id);
  assert.ok(ev.boarded.fareEarned > s0.fareBase);
  assert.equal(state.stopsCompleted, 1);
  assert.equal(state.stopIndex, 1);
  assert.ok(state.passengers >= 2);
});

test('Transit camouflage and Ghost Ride swap reduce police heat deterministically', () => {
  assert.equal(isTransitCamoVehicle('minibus'), true);
  assert.equal(isTransitCamoVehicle('lada_taxi'), true);
  assert.equal(isTransitCamoVehicle('abay_coupe'), false);

  const noDrop = evaluateGhostRideSwap('lada_taxi', 'minibus', 50);
  assert.equal(noDrop.triggered, false);

  const dropFromCoupe = evaluateGhostRideSwap('abay_coupe', 'minibus', 50);
  assert.equal(dropFromCoupe.triggered, true);
  assert.equal(dropFromCoupe.heatDrop, 32);

  const camoDecay = computeWantedDecay(50, true, 2, true);
  const normalDecay = computeWantedDecay(50, true, 2, false);
  assert.ok(camoDecay < normalDecay, 'camouflage should drop police heat faster');

  assert.equal(getReputationRank(0), 'Meskel Rookie');
  assert.equal(getReputationRank(1250), 'Addis Street Boss');
});

test('Light Rail shuttle pauses at stations and reverses cleanly at corridor bounds', () => {
  const train = { x: -42, z: LIGHT_RAIL_Z, dir: 1 as const, pauseTimer: 0, lastStationIdx: -1 };
  stepLightRailTrain(train, 0.25);
  assert.equal(train.x, LIGHT_RAIL_STATIONS_X[0]);
  assert.ok(train.pauseTimer > 1.5, 'expected station pause at x=-40');

  const edgeTrain = { x: 107.5, z: LIGHT_RAIL_Z, dir: 1 as const, pauseTimer: 0, lastStationIdx: 2 };
  stepLightRailTrain(edgeTrain, 0.2);
  assert.equal(edgeTrain.x, 108);
  assert.equal(edgeTrain.dir, -1);
});

test('AddisAudioEngine cycles 3 authentic radio channels and off state cleanly', () => {
  const audio = new AddisAudioEngine();
  assert.equal(RADIO_STATIONS.length, 3);
  assert.equal(audio.getStationName(), 'Ethio-Jazz FM');
  assert.equal(audio.cycleRadio(), 'Tizita Gold');
  assert.equal(audio.cycleRadio(), 'Merkato Beats');
  assert.equal(audio.cycleRadio(), 'Radio Off');
  assert.equal(audio.radioEnabled, false);
  assert.equal(audio.cycleRadio(), 'Ethio-Jazz FM');
  assert.equal(audio.radioEnabled, true);
});



