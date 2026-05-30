import type { DriverInput, TurnSignal } from "../input/types";

export interface VehicleState {
  speedKph: number;
  laneIndex: number;
  previousLaneIndex: number;
  lateralPositionM: number;
  lateralVelocityMps: number;
  lateralOffset: number;
  headingDeg: number;
  distanceM: number;
  turnSignal: TurnSignal;
  headlights: boolean;
  collision: boolean;
  boundaryStrike: boolean;
  parkingOffsetM: number;
  parkingAngleDeg: number;
  elapsedSeconds: number;
  lastLaneChangeAt: number;
}

export interface VehicleStepOptions {
  maxSpeedKph: number;
  laneCount?: number;
}

const laneWidthM = 3.6;

export function laneCenterOffsetM(laneIndex: number, laneCount: number): number {
  return (laneIndex - (laneCount - 1) / 2) * laneWidthM;
}

export function createVehicleState(overrides: Partial<VehicleState> = {}): VehicleState {
  const laneIndex = overrides.laneIndex ?? 1;
  const lateralOffset = overrides.lateralOffset ?? 0;
  const lateralPositionM = overrides.lateralPositionM ?? laneCenterOffsetM(laneIndex, 3) + lateralOffset;

  return {
    speedKph: 0,
    laneIndex,
    previousLaneIndex: laneIndex,
    lateralPositionM,
    lateralVelocityMps: 0,
    lateralOffset,
    headingDeg: 0,
    distanceM: 0,
    turnSignal: "off",
    headlights: false,
    collision: false,
    boundaryStrike: false,
    parkingOffsetM: 0,
    parkingAngleDeg: 0,
    elapsedSeconds: 0,
    lastLaneChangeAt: -Infinity,
    ...overrides
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(current: number, target: number, amount: number): number {
  return current + (target - current) * amount;
}

function nearestLaneIndex(lateralPositionM: number, laneCount: number): number {
  return clamp(Math.round(lateralPositionM / laneWidthM + (laneCount - 1) / 2), 0, laneCount - 1);
}

export function stepVehicle(
  current: VehicleState,
  input: DriverInput,
  deltaSeconds: number,
  options: VehicleStepOptions
): VehicleState {
  const laneCount = options.laneCount ?? 3;
  const maxEnvelope = options.maxSpeedKph + 5;
  const speedRatio = clamp(current.speedKph / Math.max(1, maxEnvelope), 0, 1);
  const launchAssist = current.speedKph < 12 ? 0.72 : 1;
  const acceleration = input.throttle * (18.5 - speedRatio * 4.5) * launchAssist;
  const braking = input.hardBrake ? 92 : input.brake * 58;
  const drag = input.throttle > 0 ? 1.2 + current.speedKph * 0.012 : 4.4 + current.speedKph * 0.042;
  const nextSpeed = clamp(current.speedKph + (acceleration - braking - drag) * deltaSeconds, 0, maxEnvelope);
  const speedMps = nextSpeed / 3.6;
  const currentLaneCenter = laneCenterOffsetM(current.laneIndex, laneCount);
  const currentOffset = current.lateralPositionM - currentLaneCenter;
  const steeringPastLeftEdge = input.steering < -0.04 && current.laneIndex === 0;
  const steeringPastRightEdge = input.steering > 0.04 && current.laneIndex === laneCount - 1;
  const effectiveSteering = steeringPastLeftEdge || steeringPastRightEdge ? 0 : input.steering;
  const steeringResponse = clamp(nextSpeed / 44, 0.5, 1.65);
  const centeringHeading = clamp(-currentOffset * 3.2, -8, 8);
  const desiredHeading = Math.abs(effectiveSteering) > 0.04
    ? effectiveSteering * clamp(6 + nextSpeed * 0.16, 6.5, 17)
    : centeringHeading;
  const headingBlend = 1 - Math.exp(-deltaSeconds * (Math.abs(effectiveSteering) > 0.04 ? 5.8 : 3.2));
  const nextHeading = lerp(current.headingDeg, desiredHeading, headingBlend);
  const directSteerMps = effectiveSteering * steeringResponse * 2.8;
  const headingMps = Math.sin(THREE_DEG_TO_RAD * nextHeading) * speedMps;
  const targetLateralVelocity = directSteerMps + headingMps;
  const lateralBlend = 1 - Math.exp(-deltaSeconds * 7);
  const lateralVelocityMps = lerp(current.lateralVelocityMps, targetLateralVelocity, lateralBlend);
  const nextRoadCenterOffset = current.lateralPositionM + lateralVelocityMps * deltaSeconds;
  const minCenter = laneCenterOffsetM(0, laneCount) - laneWidthM * 0.42;
  const maxCenter = laneCenterOffsetM(laneCount - 1, laneCount) + laneWidthM * 0.42;
  const boundaryStrike = nextRoadCenterOffset < minCenter || nextRoadCenterOffset > maxCenter;
  const clampedRoadOffset = clamp(nextRoadCenterOffset, minCenter, maxCenter);
  const nextLane = nearestLaneIndex(clampedRoadOffset, laneCount);
  const nextLaneCenter = laneCenterOffsetM(nextLane, laneCount);
  const laneChanged = nextLane !== current.laneIndex;
  const elapsedSeconds = current.elapsedSeconds + deltaSeconds;

  return {
    ...current,
    speedKph: nextSpeed,
    previousLaneIndex: current.laneIndex,
    laneIndex: nextLane,
    lateralPositionM: clampedRoadOffset,
    lateralVelocityMps: boundaryStrike ? 0 : lateralVelocityMps,
    lateralOffset: clamp(clampedRoadOffset - nextLaneCenter, -laneWidthM * 0.55, laneWidthM * 0.55),
    headingDeg: clamp(boundaryStrike ? 0 : nextHeading, -18, 18),
    distanceM: current.distanceM + (nextSpeed / 3.6) * deltaSeconds,
    turnSignal: input.turnSignal,
    headlights: input.headlights,
    boundaryStrike,
    collision: current.collision || boundaryStrike,
    elapsedSeconds,
    lastLaneChangeAt: laneChanged ? elapsedSeconds : current.lastLaneChangeAt,
    parkingOffsetM: current.parkingOffsetM + input.steering * deltaSeconds * (nextSpeed < 18 ? 0.22 : 0.05),
    parkingAngleDeg: clamp(current.parkingAngleDeg + input.steering * deltaSeconds * (nextSpeed < 18 ? 11 : 3), -35, 35)
  };
}

const THREE_DEG_TO_RAD = Math.PI / 180;
