import { PLAYABLE_BOUND, VEHICLE_SPECS } from './cityLayout';
import {
  BuildingBox,
  PlayerFootState,
  PoliceUnitState,
  RampBox,
  VehicleState,
} from './types';

export interface DriveInput {
  throttle: number; // -1..1
  steer: number; // -1 (right)..+1 (left)
  handbrake: boolean;
  boost: boolean;
}

export interface FootInput {
  moveX: number; // -1..1 screen/camera right
  moveZ: number; // -1..1 screen/camera forward (-1 is forward)
  sprint: boolean;
  jumpJustPressed: boolean;
  cameraYaw: number;
}

export interface StepVehicleResult {
  landedBigAir: boolean;
  airTimeLanded: number;
  drifting: boolean;
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function forwardFromAngle(angle: number): { fx: number; fz: number } {
  return {
    fx: -Math.sin(angle),
    fz: -Math.cos(angle),
  };
}

export function evaluateRampHeight(
  x: number,
  z: number,
  ramps: RampBox[],
): { height: number; onRamp: boolean; rampAngle: number } {
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const dx = x - r.x;
    const dz = z - r.z;
    // Transform into ramp local space (ramp rises from -length/2 to +length/2 along local -Z if angle=0? Let's make ramp rise toward ramp.angle forward)
    const cos = Math.cos(r.angle);
    const sin = Math.sin(r.angle);
    // localX = dx*cos - dz*sin, localForward = -(dx*sin + dz*cos) -> wait: forward is (-sin, -cos)
    // Dot with right (cos, -sin): localX = dx*cos - dz*sin
    // Dot with forward (-sin, -cos): localF = -dx*sin - dz*cos
    const localX = dx * cos - dz * sin;
    const localF = -dx * sin - dz * cos;
    const halfW = r.width * 0.5;
    const halfL = r.length * 0.5;
    if (Math.abs(localX) <= halfW && Math.abs(localF) <= halfL) {
      const t = (localF + halfL) / r.length; // 0 at entry, 1 at lip
      return {
        height: t * r.height,
        onRamp: true,
        rampAngle: r.angle,
      };
    }
  }
  return { height: 0, onRamp: false, rampAngle: 0 };
}

export function stepVehiclePhysics(
  v: VehicleState,
  input: DriveInput,
  dt: number,
  ramps: RampBox[],
): StepVehicleResult {
  const spec = VEHICLE_SPECS[v.kind];
  const { fx, fz } = forwardFromAngle(v.angle);
  const rx = Math.cos(v.angle);
  const rz = -Math.sin(v.angle);

  // Decompose velocity into forward & lateral components
  let forwardVel = v.vx * fx + v.vz * fz;
  let lateralVel = v.vx * rx + v.vz * rz;

  const boosting = input.boost && v.nitro > 1 && input.throttle > 0.1;
  if (boosting) {
    v.nitro = Math.max(0, v.nitro - 28 * dt);
  } else {
    v.nitro = Math.min(100, v.nitro + 9 * dt);
  }

  const topSpeed = spec.maxSpeed * (boosting ? 1.38 : 1.0);
  const accelForce = spec.accel * (boosting ? 1.65 : 1.0);

  if (!v.wrecked) {
    if (input.throttle > 0) {
      forwardVel += input.throttle * accelForce * dt;
    } else if (input.throttle < 0) {
      if (forwardVel > 1.5) {
        // Braking
        forwardVel += input.throttle * accelForce * 1.8 * dt;
      } else {
        // Reversing
        forwardVel += input.throttle * accelForce * 0.75 * dt;
      }
    } else {
      // Engine braking / rolling resistance
      forwardVel *= Math.exp(-1.4 * dt);
    }

    if (input.handbrake) {
      forwardVel *= Math.exp(-2.8 * dt);
    }
  } else {
    forwardVel *= Math.exp(-2.5 * dt);
  }

  forwardVel = Math.max(-spec.reverseSpeed, Math.min(topSpeed, forwardVel));

  // Steering scales with speed and flips when reversing
  const speedRatio = Math.min(1, Math.abs(forwardVel) / 7.5);
  const reverseSign = forwardVel >= -0.2 ? 1 : -1;
  const handbrakeTurnMult = input.handbrake ? 1.35 : 1.0;
  const steerDelta =
    input.steer * spec.turnRate * speedRatio * reverseSign * handbrakeTurnMult * dt;
  if (!v.wrecked && !v.airborne) {
    v.angle = normalizeAngle(v.angle + steerDelta);
  }
  v.steerAngle = input.steer * 0.42;

  // Lateral grip (drift when handbraking or turning hard at high speed)
  const grip = input.handbrake ? spec.driftGrip * 0.25 : spec.driftGrip;
  if (!v.airborne) {
    lateralVel *= Math.exp(-grip * dt);
  } else {
    lateralVel *= Math.exp(-0.4 * dt);
  }

  const newFwd = forwardFromAngle(v.angle);
  const newRx = Math.cos(v.angle);
  const newRz = -Math.sin(v.angle);

  v.vx = newFwd.fx * forwardVel + newRx * lateralVel;
  v.vz = newFwd.fz * forwardVel + newRz * lateralVel;

  const prevX = v.x;
  const prevZ = v.z;
  v.x += v.vx * dt;
  v.z += v.vz * dt;

  // Ramp & vertical physics
  const prevRamp = evaluateRampHeight(prevX, prevZ, ramps);
  const currRamp = evaluateRampHeight(v.x, v.z, ramps);

  let landedBigAir = false;
  let airTimeLanded = 0;

  if (v.y <= currRamp.height + 0.05 && currRamp.onRamp && v.vy <= 1.5) {
    v.y = currRamp.height;
    v.airborne = false;
    // Impart upward slope velocity based on forward speed
    const slope = 0.28;
    v.vy = Math.max(0, forwardVel * slope);
  } else {
    if (prevRamp.onRamp && !currRamp.onRamp && v.y > 0.6) {
      // Launched off ramp lip!
      v.vy = Math.max(v.vy, Math.abs(forwardVel) * 0.34);
      v.airborne = true;
    }
    v.vy -= 22 * dt; // Gravity
    v.y += v.vy * dt;
    const floorH = currRamp.onRamp ? currRamp.height : 0;
    if (v.y <= floorH) {
      if (v.airborne && v.airTime > 0.45) {
        landedBigAir = true;
        airTimeLanded = v.airTime;
      }
      v.y = floorH;
      v.vy = 0;
      v.airborne = false;
      v.airTime = 0;
    } else {
      v.airborne = true;
      v.airTime += dt;
    }
  }

  v.speed = Math.hypot(v.vx, v.vz);
  if (v.hitFlash > 0) v.hitFlash = Math.max(0, v.hitFlash - dt);

  return {
    landedBigAir,
    airTimeLanded,
    drifting: !v.airborne && Math.abs(lateralVel) > 4.2 && v.speed > 8,
  };
}

export function stepFootPhysics(
  p: PlayerFootState,
  input: FootInput,
  dt: number,
): void {
  const speed = input.sprint ? 12.5 : 8.0;
  // Project input relative to camera yaw
  const sin = Math.sin(input.cameraYaw);
  const cos = Math.cos(input.cameraYaw);
  // Forward in camera space is (-sin, -cos), Right is (cos, -sin)
  const worldX = input.moveX * cos + input.moveZ * sin;
  const worldZ = -input.moveX * sin + input.moveZ * cos;

  const mag = Math.hypot(worldX, worldZ);
  if (mag > 0.01) {
    const nx = worldX / mag;
    const nz = worldZ / mag;
    p.vx = nx * speed;
    p.vz = nz * speed;
    const targetAngle = Math.atan2(-nx, -nz);
    const diff = normalizeAngle(targetAngle - p.angle);
    p.angle = normalizeAngle(p.angle + diff * Math.min(1, 14 * dt));
    p.walkCycle += speed * dt * 1.1;
  } else {
    p.vx *= Math.exp(-16 * dt);
    p.vz *= Math.exp(-16 * dt);
  }

  if (input.jumpJustPressed && p.grounded) {
    p.vy = 9.5;
    p.grounded = false;
  }

  p.vy -= 24 * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;

  if (p.y <= 0) {
    p.y = 0;
    p.vy = 0;
    p.grounded = true;
  }

  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
}

export function resolveCircleAABBs(
  x: number,
  z: number,
  radius: number,
  buildings: BuildingBox[],
): { x: number; z: number; hitImpact: boolean; nx: number; nz: number } {
  let outX = x;
  let outZ = z;
  let hitImpact = false;
  let hitNx = 0;
  let hitNz = 0;

  // World perimeter containment
  if (outX - radius < -PLAYABLE_BOUND) {
    outX = -PLAYABLE_BOUND + radius;
    hitImpact = true;
    hitNx = 1;
  } else if (outX + radius > PLAYABLE_BOUND) {
    outX = PLAYABLE_BOUND - radius;
    hitImpact = true;
    hitNx = -1;
  }
  if (outZ - radius < -PLAYABLE_BOUND) {
    outZ = -PLAYABLE_BOUND + radius;
    hitImpact = true;
    hitNz = 1;
  } else if (outZ + radius > PLAYABLE_BOUND) {
    outZ = PLAYABLE_BOUND - radius;
    hitImpact = true;
    hitNz = -1;
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const closestX = Math.max(b.minX, Math.min(outX, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(outZ, b.maxZ));
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      hitImpact = true;
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        outX += nx * push;
        outZ += nz * push;
        hitNx = nx;
        hitNz = nz;
      } else {
        // Center inside box: push out nearest edge
        const dLeft = Math.abs(outX - b.minX);
        const dRight = Math.abs(b.maxX - outX);
        const dTop = Math.abs(outZ - b.minZ);
        const dBottom = Math.abs(b.maxZ - outZ);
        const minEdge = Math.min(dLeft, dRight, dTop, dBottom);
        if (minEdge === dLeft) {
          outX = b.minX - radius;
          hitNx = -1;
        } else if (minEdge === dRight) {
          outX = b.maxX + radius;
          hitNx = 1;
        } else if (minEdge === dTop) {
          outZ = b.minZ - radius;
          hitNz = -1;
        } else {
          outZ = b.maxZ + radius;
          hitNz = 1;
        }
      }
    }
  }

  return { x: outX, z: outZ, hitImpact, nx: hitNx, nz: hitNz };
}

export function heatToStars(heat: number): number {
  if (heat <= 0) return 0;
  if (heat < 20) return 1;
  if (heat < 45) return 2;
  if (heat < 70) return 3;
  if (heat < 95) return 4;
  return 5;
}

export function computeWantedDecay(
  wantedHeat: number,
  inPursuitSight: boolean,
  dt: number,
  camouflaged = false,
): number {
  if (wantedHeat <= 0) return 0;
  const baseDecay = inPursuitSight ? 0.6 : 4.2;
  const decayRate = camouflaged ? (inPursuitSight ? 2.4 : 7.5) : baseDecay;
  return Math.max(0, wantedHeat - decayRate * dt);
}

export interface LightRailState {
  x: number;
  z: number;
  dir: 1 | -1;
  pauseTimer: number;
  lastStationIdx: number;
}

export const LIGHT_RAIL_Z = -40;
export const LIGHT_RAIL_STATIONS_X = [-40, 0, 40];

export function stepLightRailTrain(state: LightRailState, dt: number): void {
  if (state.pauseTimer > 0) {
    state.pauseTimer = Math.max(0, state.pauseTimer - dt);
    return;
  }

  const prevX = state.x;
  const speed = 19.5;
  state.x += state.dir * speed * dt;

  // Brief station stop when crossing a rail terminal
  for (let i = 0; i < LIGHT_RAIL_STATIONS_X.length; i++) {
    const sx = LIGHT_RAIL_STATIONS_X[i];
    const crossed =
      (state.dir === 1 && prevX < sx && state.x >= sx) ||
      (state.dir === -1 && prevX > sx && state.x <= sx);
    if (crossed && state.lastStationIdx !== i) {
      state.x = sx;
      state.lastStationIdx = i;
      state.pauseTimer = 2.2;
      return;
    }
  }

  if (state.x >= 108) {
    state.x = 108;
    state.dir = -1;
    state.lastStationIdx = -1;
    state.pauseTimer = 1.5;
  } else if (state.x <= -108) {
    state.x = -108;
    state.dir = 1;
    state.lastStationIdx = -1;
    state.pauseTimer = 1.5;
  }
}

export interface PoliceStepOutput {
  firedAttack: boolean;
  attackX: number;
  attackZ: number;
  attackRadius: number;
  attackDamage: number;
}

export function stepPoliceUnit(
  unit: PoliceUnitState,
  targetX: number,
  targetZ: number,
  targetVx: number,
  targetVz: number,
  dt: number,
  buildings: BuildingBox[],
): PoliceStepOutput {
  const out: PoliceStepOutput = {
    firedAttack: false,
    attackX: 0,
    attackZ: 0,
    attackRadius: 0,
    attackDamage: 0,
  };

  if (unit.hitFlash > 0) unit.hitFlash = Math.max(0, unit.hitFlash - dt);
  if (unit.koTimer > 0) {
    unit.koTimer = Math.max(0, unit.koTimer - dt);
    unit.vx *= Math.exp(-4 * dt);
    unit.vz *= Math.exp(-4 * dt);
    unit.x += unit.vx * dt;
    unit.z += unit.vz * dt;
    return out;
  }

  if (unit.cooldownTimer > 0) unit.cooldownTimer = Math.max(0, unit.cooldownTimer - dt);

  const dx = targetX - unit.x;
  const dz = targetZ - unit.z;
  const dist = Math.hypot(dx, dz);

  if (unit.archetype === 'cruiser') {
    // Policy 1: High-speed chaser that steers toward the target and flanks slightly
    const desiredSpeed = dist > 18 ? 31 : 23;
    const flankOffset = Math.sin(unit.orbitPhase) * 3.5;
    unit.orbitPhase += dt * 1.4;
    const aimX = targetX + (dist > 0.1 ? (-dz / dist) * flankOffset : 0);
    const aimZ = targetZ + (dist > 0.1 ? (dx / dist) * flankOffset : 0);
    const desiredAngle = Math.atan2(-(aimX - unit.x), -(aimZ - unit.z));
    const diff = normalizeAngle(desiredAngle - unit.angle);
    unit.angle = normalizeAngle(unit.angle + Math.max(-2.6 * dt, Math.min(2.6 * dt, diff)));

    const { fx, fz } = forwardFromAngle(unit.angle);
    unit.vx += (fx * desiredSpeed - unit.vx) * Math.min(1, 4.5 * dt);
    unit.vz += (fz * desiredSpeed - unit.vz) * Math.min(1, 4.5 * dt);
    unit.x += unit.vx * dt;
    unit.z += unit.vz * dt;

    const col = resolveCircleAABBs(unit.x, unit.z, 1.6, buildings);
    unit.x = col.x;
    unit.z = col.z;
    if (col.hitImpact) {
      unit.vx *= 0.5;
      unit.vz *= 0.5;
    }
  } else if (unit.archetype === 'enforcer') {
    // Policy 2: Predictive interceptor SUV that aims ahead of player velocity & winds up a ram burst
    const leadTime = Math.min(1.1, dist / 28);
    const leadX = targetX + targetVx * leadTime;
    const leadZ = targetZ + targetVz * leadTime;
    const desiredAngle = Math.atan2(-(leadX - unit.x), -(leadZ - unit.z));
    const diff = normalizeAngle(desiredAngle - unit.angle);
    unit.angle = normalizeAngle(unit.angle + Math.max(-2.0 * dt, Math.min(2.0 * dt, diff)));

    if (unit.windupTimer > 0) {
      // Charging telegraph before ramming lunge
      unit.windupTimer -= dt;
      unit.telegraphActive = true;
      unit.telegraphX = unit.x;
      unit.telegraphZ = unit.z;
      unit.vx *= Math.exp(-6 * dt);
      unit.vz *= Math.exp(-6 * dt);
      if (unit.windupTimer <= 0) {
        unit.telegraphActive = false;
        const { fx, fz } = forwardFromAngle(unit.angle);
        unit.vx = fx * 38;
        unit.vz = fz * 38;
        unit.cooldownTimer = 3.2;
      }
    } else {
      if (dist < 19 && unit.cooldownTimer <= 0 && Math.abs(diff) < 0.45) {
        unit.windupTimer = 0.55; // 0.55s telegraph before heavy ram
      } else {
        const { fx, fz } = forwardFromAngle(unit.angle);
        unit.vx += (fx * 24 - unit.vx) * Math.min(1, 3.2 * dt);
        unit.vz += (fz * 24 - unit.vz) * Math.min(1, 3.2 * dt);
      }
    }

    unit.x += unit.vx * dt;
    unit.z += unit.vz * dt;
    const col = resolveCircleAABBs(unit.x, unit.z, 1.85, buildings);
    unit.x = col.x;
    unit.z = col.z;
  } else {
    // Policy 3: Overhead Security Drone that orbits at y=9 and telegraphs ground EMP strike rings
    unit.orbitPhase += dt * 1.1;
    const orbitR = 13;
    const desiredX = targetX + Math.cos(unit.orbitPhase) * orbitR;
    const desiredZ = targetZ + Math.sin(unit.orbitPhase) * orbitR;
    unit.vx = (desiredX - unit.x) * 2.4;
    unit.vz = (desiredZ - unit.z) * 2.4;
    unit.x += unit.vx * dt;
    unit.z += unit.vz * dt;
    unit.y = 8.5 + Math.sin(unit.orbitPhase * 2) * 0.6;
    unit.angle = Math.atan2(-(targetX - unit.x), -(targetZ - unit.z));

    if (unit.windupTimer > 0) {
      unit.windupTimer -= dt;
      unit.telegraphActive = true;
      if (unit.windupTimer <= 0) {
        unit.telegraphActive = false;
        unit.cooldownTimer = 3.8;
        out.firedAttack = true;
        out.attackX = unit.telegraphX;
        out.attackZ = unit.telegraphZ;
        out.attackRadius = 4.6;
        out.attackDamage = 18;
      }
    } else if (dist < 28 && unit.cooldownTimer <= 0) {
      unit.windupTimer = 0.75; // 0.75s visible ground ring telegraph
      unit.telegraphActive = true;
      unit.telegraphX = targetX + targetVx * 0.35;
      unit.telegraphZ = targetZ + targetVz * 0.35;
    }
  }

  return out;
}

export function checkCircleOverlap(
  ax: number,
  az: number,
  ar: number,
  bx: number,
  bz: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  const rSum = ar + br;
  return dx * dx + dz * dz <= rSum * rSum;
}
