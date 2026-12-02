import * as THREE from 'three';
import { CarSpec, CarTuning, DEFAULT_CAR_TUNING, WeatherMode } from '../types/game';
import { BoxCollider, groundHeightAt } from './worldBuilder';

export interface StuntRamp {
  x: number;
  z: number;
  heading: number;
  width: number;
  length: number;
  height: number;
}

export interface VehiclePhysicsInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
  reverseToggle?: boolean;
  nitroBoost?: boolean;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  vy: number;
  heading: number; // radians, 0 means facing -Z
  vx: number;
  vz: number;
  forwardSpeed: number; // m/s signed
  lateralSpeed: number; // m/s
  speedKmh: number;
  steerAngle: number; // current front wheel angle (radians)
  wheelSpinAngle: number;
  rpm: number;
  gearIndex: number; // 0 = R, 1 = N, 2..7 = 1..6
  gearLabel: string;
  pitch: number; // suspension pitch (rad)
  roll: number; // suspension roll (rad)
  suspensionBounce: number;
  tireSlipIntensity: number; // 0..1
  isReversing: boolean;
  isBraking: boolean;
  isAirborne: boolean;
  airtimeSeconds: number;
  collisionIntensity: number; // 0..1 pulse on impact
  distanceMeters: number;
}

const GEAR_RATIOS = [3.2, 2.4, 1.75, 1.32, 1.02, 0.82];
const GEAR_MAX_SPEEDS_MS = [16, 28, 42, 58, 76, 98]; // m/s approx thresholds

export function createInitialPhysicsState(x = 0, z = 40, heading = 0): VehiclePhysicsState {
  return {
    x,
    y: groundHeightAt(x, z),
    z,
    vy: 0,
    heading,
    vx: 0,
    vz: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    speedKmh: 0,
    steerAngle: 0,
    wheelSpinAngle: 0,
    rpm: 900,
    gearIndex: 1,
    gearLabel: 'N',
    pitch: 0,
    roll: 0,
    suspensionBounce: 0,
    tireSlipIntensity: 0,
    isReversing: false,
    isBraking: false,
    isAirborne: false,
    airtimeSeconds: 0,
    collisionIntensity: 0,
    distanceMeters: 0,
  };
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: VehiclePhysicsInput,
  spec: CarSpec,
  weather: WeatherMode,
  colliders: BoxCollider[],
  trafficPositions: Array<{ x: number; z: number; radius: number }>,
  dt: number,
  ramps: StuntRamp[] = [],
  tuning: CarTuning = DEFAULT_CAR_TUNING
): { hitShift: boolean; hitCollision: number; landedAirtime: number } {
  const safeDt = Math.min(dt, 0.05);
  state.collisionIntensity = Math.max(0, state.collisionIntensity - safeDt * 3.5);

  const engineTopScale =
    tuning.engineStage === 'race' ? 1.12 : tuning.engineStage === 'sport' ? 1.06 : 1.0;
  const engineAccelScale =
    tuning.engineStage === 'race' ? 1.24 : tuning.engineStage === 'sport' ? 1.12 : 1.0;
  const tireGripScale =
    tuning.tireStage === 'track' ? 1.18 : tuning.tireStage === 'semi-slick' ? 1.08 : 0.96;

  // Car local basis vectors: forward = (-sin(heading), 0, -cos(heading)), right = (cos(heading), 0, -sin(heading))
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const fwdX = -sinH;
  const fwdZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  let vFwd = state.vx * fwdX + state.vz * fwdZ;
  let vLat = state.vx * rightX + state.vz * rightZ;

  const topSpeedMs = (spec.topSpeedKmh / 3.6) * engineTopScale * (input.nitroBoost ? 1.24 : 1.0);
  const gripFactor = (weather === 'rain' ? 0.78 : 1.0) * tireGripScale;

  // Determine Reverse vs Forward Braking
  let accelForce = 0;
  let braking = false;
  let reversing = false;

  if (input.reverseToggle) {
    // Explicit Reverse mode (for mobile reverse button)
    reversing = true;
    if (input.throttle > 0.05) {
      accelForce = -spec.acceleration * 0.55 * input.throttle;
    }
    if (input.brake > 0.05) {
      braking = true;
    }
  } else {
    if (input.brake > 0.05) {
      if (vFwd > 1.2) {
        // Braking while moving forward
        braking = true;
        const brakeDecel = (16 + spec.braking * 2.2) * gripFactor * input.brake;
        vFwd = Math.max(0, vFwd - brakeDecel * safeDt);
      } else {
        // Engage Reverse Gear
        reversing = true;
        const revTop = 18; // ~65 km/h max reverse
        if (vFwd > -revTop) {
          accelForce = -spec.acceleration * 0.52 * input.brake;
        }
      }
    }
    if (input.throttle > 0.05) {
      if (vFwd < -1.0) {
        braking = true;
        vFwd = Math.min(0, vFwd + (18 + spec.braking * 2) * safeDt);
      } else {
        const speedRatio = Math.min(1, Math.max(0, vFwd / topSpeedMs));
        // Torque curve tapers cleanly near top speed
        const torqueScale = 1.0 - Math.pow(speedRatio, 1.55) * 0.82;
        const nitroScale = input.nitroBoost ? 1.52 : 1.0;
        accelForce = spec.acceleration * engineAccelScale * torqueScale * nitroScale * input.throttle;
      }
    }
  }

  // Handbrake locks rear grip and slows down
  if (input.handbrake) {
    braking = true;
    const hbDecel = 14 * safeDt;
    if (Math.abs(vFwd) > hbDecel) {
      vFwd -= Math.sign(vFwd) * hbDecel;
    } else {
      vFwd = 0;
    }
  }

  // Aerodynamic drag + rolling resistance
  const aeroDrag = 0.00145 * vFwd * Math.abs(vFwd);
  const rollingResist = vFwd * 0.14;
  vFwd += (accelForce - aeroDrag - rollingResist) * safeDt;
  vFwd = THREE.MathUtils.clamp(vFwd, -20, topSpeedMs);

  // Speed-dependent steering (wider lock at low speed, stable tight curve at high speed)
  const absSpeed = Math.abs(vFwd);
  const maxSteerRad = THREE.MathUtils.lerp(0.62, 0.24, Math.min(1, absSpeed / 48));
  // Notice: steer input -1 = left (+rotation.y in Three.js), +1 = right (-rotation.y)
  const targetSteer = -input.steer * maxSteerRad;
  state.steerAngle = THREE.MathUtils.damp(state.steerAngle, targetSteer, 11, safeDt);

  // Bicycle turning kinematics
  if (absSpeed > 0.15) {
    const turnRate = (vFwd / spec.wheelbase) * Math.tan(state.steerAngle);
    const gripTurnScale = input.handbrake ? 1.28 : 1.0;
    state.heading += turnRate * gripTurnScale * safeDt;
  }

  // Lateral tire friction (creates realistic drift when handbraking or cornering hard in rain)
  const latGrip = (input.handbrake ? 2.4 : spec.handling * 1.18) * gripFactor;
  vLat = THREE.MathUtils.damp(vLat, 0, latGrip, safeDt);

  // Reconstruct world velocity using updated heading
  const nSin = Math.sin(state.heading);
  const nCos = Math.cos(state.heading);
  const nFwdX = -nSin;
  const nFwdZ = -nCos;
  const nRightX = nCos;
  const nRightZ = -nSin;

  state.vx = nFwdX * vFwd + nRightX * vLat;
  state.vz = nFwdZ * vFwd + nRightZ * vLat;

  const prevX = state.x;
  const prevZ = state.z;
  state.x += state.vx * safeDt;
  state.z += state.vz * safeDt;

  // Collision Detection vs Static Building/Barrier Colliders
  const carRadius = Math.max(spec.bodyWidth, spec.bodyLength) * 0.36;
  let hitCollision = 0;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const closestX = Math.max(c.minX, Math.min(state.x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(state.z, c.maxZ));
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < carRadius * carRadius) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = carRadius - dist;
      state.x += nx * overlap;
      state.z += nz * overlap;

      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        const impact = Math.min(1, Math.abs(vn) / 24);
        if (impact > 0.14) hitCollision = Math.max(hitCollision, impact);
        state.vx -= 1.35 * vn * nx;
        state.vz -= 1.35 * vn * nz;
        state.vx *= 0.72;
        state.vz *= 0.72;
      }
    }
  }

  // Collision Detection vs Traffic Vehicles
  for (let i = 0; i < trafficPositions.length; i++) {
    const t = trafficPositions[i];
    const dx = state.x - t.x;
    const dz = state.z - t.z;
    const minDist = carRadius + t.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;
      state.x += nx * overlap;
      state.z += nz * overlap;

      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        const impact = Math.min(1, Math.abs(vn) / 20);
        if (impact > 0.12) hitCollision = Math.max(hitCollision, impact);
        state.vx -= 1.45 * vn * nx;
        state.vz -= 1.45 * vn * nz;
        state.vx *= 0.65;
        state.vz *= 0.65;
      }
    }
  }

  if (hitCollision > 0) {
    state.collisionIntensity = Math.min(1, hitCollision);
  }

  // Recompute final speeds & distance
  const finalVFwd = state.vx * nFwdX + state.vz * nFwdZ;
  const finalVLat = state.vx * nRightX + state.vz * nRightZ;
  state.forwardSpeed = finalVFwd;
  state.lateralSpeed = finalVLat;
  state.speedKmh = Math.hypot(state.vx, state.vz) * 3.6;

  const stepDist = Math.hypot(state.x - prevX, state.z - prevZ);
  state.distanceMeters += stepDist;

  // Ground Elevation & Stunt Ramp Jump Physics
  const baseGroundY =
    Math.abs(state.z + 320) < 12 && Math.abs(state.x) < 48
      ? 0 // Bridge deck stays level at 0 over river!
      : groundHeightAt(state.x, state.z);

  let rampY = baseGroundY;
  let rampPitch = 0;
  let onRamp = false;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const rSin = Math.sin(r.heading);
    const rCos = Math.cos(r.heading);
    const dx = state.x - r.x;
    const dz = state.z - r.z;
    // Ramp forward vector is (-sin(heading), -cos(heading))
    const localZ = dx * -rSin + dz * -rCos; // -length/2 (entry) -> +length/2 (lip)
    const localX = dx * rCos + dz * -rSin;
    if (Math.abs(localX) <= r.width * 0.5 && Math.abs(localZ) <= r.length * 0.5) {
      const progress = (localZ + r.length * 0.5) / r.length;
      const surfaceY = baseGroundY + progress * r.height;
      if (surfaceY > rampY) {
        rampY = surfaceY;
        onRamp = true;
        rampPitch = Math.atan2(r.height, r.length);
      }
      // Launch boost at lip if driving fast up the ramp
      if (progress > 0.84 && finalVFwd > 12 && state.y <= surfaceY + 0.35) {
        const launchVy = Math.min(13.5, finalVFwd * (r.height / r.length) * 1.32);
        if (launchVy > state.vy) {
          state.vy = launchVy;
        }
      }
    }
  }

  let landedAirtime = 0;
  if (state.y > rampY + 0.06 || state.vy > 0.25) {
    state.vy -= 18.5 * safeDt;
    state.y += state.vy * safeDt;
    if (state.y <= rampY) {
      if (state.isAirborne && state.airtimeSeconds > 0.32) {
        landedAirtime = state.airtimeSeconds;
        state.suspensionBounce = -0.09;
      }
      state.y = rampY;
      state.vy = onRamp ? Math.max(0, state.vy) : 0;
      state.isAirborne = false;
      state.airtimeSeconds = 0;
    } else {
      state.isAirborne = true;
      state.airtimeSeconds += safeDt;
    }
  } else {
    if (state.isAirborne && state.airtimeSeconds > 0.32) {
      landedAirtime = state.airtimeSeconds;
      state.suspensionBounce = -0.09;
    }
    state.y = THREE.MathUtils.damp(state.y, rampY, 24, safeDt);
    state.vy = 0;
    state.isAirborne = false;
    state.airtimeSeconds = 0;
  }

  // Wheel Spin Angle
  const wheelRadius = spec.category === 'sedan' ? 0.35 : 0.34;
  state.wheelSpinAngle += (finalVFwd / wheelRadius) * safeDt;

  // Automatic 6-Speed + Reverse + Neutral Gearbox & RPM Simulation
  const prevGear = state.gearIndex;
  let newGear = 1; // N
  let targetRpm = 880;

  if (finalVFwd < -0.5 || (reversing && input.brake > 0.1)) {
    newGear = 0; // R
    targetRpm = 1100 + (Math.abs(finalVFwd) / 18) * (spec.maxRpm * 0.65);
  } else if (Math.abs(finalVFwd) < 0.45 && input.throttle < 0.08) {
    newGear = 1; // N
    targetRpm = 880 + Math.sin(performance.now() * 0.004) * 35;
  } else {
    // Gears 1..6
    const spd = Math.max(0, finalVFwd);
    let g = 0;
    while (g < 5 && spd > GEAR_MAX_SPEEDS_MS[g] * (topSpeedMs / 95)) {
      g++;
    }
    newGear = g + 2; // 2..7 => '1'..'6'
    const minGSpd = g === 0 ? 0 : GEAR_MAX_SPEEDS_MS[g - 1] * (topSpeedMs / 95) * 0.72;
    const maxGSpd = GEAR_MAX_SPEEDS_MS[g] * (topSpeedMs / 95);
    const ratio = THREE.MathUtils.clamp((spd - minGSpd) / Math.max(4, maxGSpd - minGSpd), 0, 1);
    targetRpm = 1450 + ratio * (spec.maxRpm - 1650) + input.throttle * 420;
    void GEAR_RATIOS;
  }

  const hitShift = newGear !== prevGear && newGear >= 2 && prevGear >= 2;
  state.gearIndex = newGear;
  state.gearLabel = newGear === 0 ? 'R' : newGear === 1 ? 'N' : String(newGear - 1);
  state.rpm = THREE.MathUtils.damp(
    state.rpm,
    THREE.MathUtils.clamp(targetRpm, 820, spec.maxRpm),
    10,
    safeDt
  );

  // Suspension Pitch (squat on accel, dive on brake, ramp/airborne tilt) & Roll (cornering G-force)
  const airPitch = state.isAirborne
    ? THREE.MathUtils.clamp(-state.vy * 0.025, -0.22, 0.22)
    : onRamp
      ? -rampPitch * 0.85
      : 0;
  const targetPitch =
    airPitch +
    (accelForce > 0 && !state.isAirborne ? -0.024 * input.throttle : 0) +
    (braking && !state.isAirborne ? 0.032 * Math.min(1, absSpeed / 15) : 0);
  const lateralG = (finalVFwd * -state.steerAngle) / 14;
  const targetRoll = state.isAirborne
    ? 0
    : THREE.MathUtils.clamp(lateralG * 0.045, -0.065, 0.065);

  state.pitch = THREE.MathUtils.damp(state.pitch, targetPitch, 9, safeDt);
  state.roll = THREE.MathUtils.damp(state.roll, targetRoll, 9, safeDt);

  // Subtle suspension micro-bounce off road
  const roadJitter = !state.isAirborne && absSpeed > 4 ? Math.sin(state.distanceMeters * 0.9) * 0.004 : 0;
  state.suspensionBounce = THREE.MathUtils.damp(state.suspensionBounce, roadJitter, 14, safeDt);

  // Tire Slip Intensity for Audio & Visuals (0 when airborne)
  const slip = state.isAirborne
    ? 0
    : (Math.abs(finalVLat) > 2.2 ? Math.min(1, (Math.abs(finalVLat) - 2.2) / 8) : 0) +
      (input.handbrake && absSpeed > 5 ? 0.65 : 0);
  state.tireSlipIntensity = THREE.MathUtils.clamp(slip, 0, 1);
  state.isReversing = reversing;
  state.isBraking = braking;

  return { hitShift, hitCollision, landedAirtime };
}
