import type { TrainingScenario } from "../training/types";
import { laneCenterOffsetM, type VehicleState } from "./vehicle";

export type TrafficBehavior = "steady" | "braking" | "cut-in" | "yielding" | "parked";

export interface TrafficVehicle {
  id: string;
  laneIndex: number;
  lateralPositionM: number;
  distanceM: number;
  speedKph: number;
  behavior: TrafficBehavior;
  color: number;
}

export interface TrafficImpact {
  id: string;
  type: "rear-end" | "side" | "scrape";
  severity: "warning" | "collision";
  message: string;
}

const palette = [0x2f7d32, 0x7444aa, 0xb8332f, 0xb7b0a2, 0x1f66c2, 0x202020];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

function nearestLaneIndex(lateralPositionM: number, laneCount: number): number {
  return clamp(Math.round(lateralPositionM / 3.6 + (laneCount - 1) / 2), 0, laneCount - 1);
}

export function createTraffic(scenario: TrainingScenario): TrafficVehicle[] {
  return scenario.trafficSeeds.map((seed, index) => ({
    id: seed.id,
    laneIndex: seed.laneIndex,
    lateralPositionM: laneCenterOffsetM(seed.laneIndex, scenario.laneCount),
    distanceM: seed.distanceM,
    speedKph: seed.speedKph,
    behavior: seed.behavior,
    color: palette[index % palette.length]
  }));
}

export function stepTraffic(
  traffic: TrafficVehicle[],
  vehicle: VehicleState,
  deltaSeconds: number,
  scenario: TrainingScenario
): TrafficVehicle[] {
  return traffic.map((car, index) => {
    let speedKph = car.speedKph;
    let targetLaneIndex = car.laneIndex;
    let lateralPositionM = car.lateralPositionM;

    if (car.behavior === "braking" && car.distanceM < 55) {
      speedKph = Math.max(18, speedKph - 48 * deltaSeconds);
    }

    if (car.behavior === "cut-in" && car.distanceM < 70 && car.distanceM > 12) {
      targetLaneIndex = vehicle.laneIndex;
      speedKph = Math.max(35, speedKph - 12 * deltaSeconds);
    }

    if (car.behavior === "yielding") {
      speedKph = Math.min(speedKph + 8 * deltaSeconds, scenario.speedLimitKph * 0.72);
    }

    if (car.behavior === "parked") {
      speedKph = 0;
    }

    const targetLateralPositionM = laneCenterOffsetM(targetLaneIndex, scenario.laneCount);
    const lateralSpeedMps = car.behavior === "cut-in" ? 1.9 : 0.9;
    lateralPositionM = moveToward(lateralPositionM, targetLateralPositionM, lateralSpeedMps * deltaSeconds);
    const laneIndex = nearestLaneIndex(lateralPositionM, scenario.laneCount);
    const relativeSpeed = speedKph - vehicle.speedKph;
    const nextDistance = car.distanceM + (relativeSpeed / 3.6) * deltaSeconds;
    const recycledDistance = nextDistance < -35 ? 130 + index * 34 : nextDistance;

    return {
      ...car,
      laneIndex,
      lateralPositionM,
      speedKph,
      distanceM: recycledDistance
    };
  });
}

export function nearestLeadVehicle(traffic: TrafficVehicle[], vehicle: VehicleState): TrafficVehicle | undefined {
  return traffic
    .filter((car) => Math.abs(car.lateralPositionM - vehicle.lateralPositionM) < 1.75 && car.distanceM > 0)
    .sort((left, right) => left.distanceM - right.distanceM)[0];
}

export function hasAdjacentTraffic(traffic: TrafficVehicle[], vehicle: VehicleState): boolean {
  return traffic.some(
    (car) =>
      Math.abs(car.lateralPositionM - vehicle.lateralPositionM) > 1.65 &&
      Math.abs(car.lateralPositionM - vehicle.lateralPositionM) < 4.8 &&
      car.distanceM > -8 &&
      car.distanceM < 18
  );
}

export function detectTrafficImpact(
  traffic: TrafficVehicle[],
  vehicle: VehicleState,
  scenario: TrainingScenario
): TrafficImpact | undefined {
  for (const car of traffic) {
    const lateralGap = Math.abs(car.lateralPositionM - vehicle.lateralPositionM);
    const longitudinalGap = car.distanceM;
    const recentLaneChange = Number.isFinite(vehicle.lastLaneChangeAt) && vehicle.elapsedSeconds - vehicle.lastLaneChangeAt < 2.2;
    const isAdjacentBlindSpot =
      recentLaneChange &&
      longitudinalGap > -6 &&
      longitudinalGap < 12 &&
      lateralGap < 3.2 &&
      Math.sign(vehicle.lateralVelocityMps || vehicle.lateralOffset || 1) === Math.sign(car.lateralPositionM - vehicle.lateralPositionM);

    if (isAdjacentBlindSpot) {
      return {
        id: car.id,
        type: "side",
        severity: "collision",
        message: "侧向碰撞，盲区有车。"
      };
    }

    const lateralOverlap = lateralGap < 1.85;
    const nearLongitudinal = longitudinalGap > -2.8 && longitudinalGap < 5.6;

    if (!lateralOverlap || !nearLongitudinal) continue;

    if (longitudinalGap > 0.8 && vehicle.speedKph > car.speedKph + 8) {
      return {
        id: car.id,
        type: "rear-end",
        severity: "collision",
        message: "追尾碰撞，立即制动。"
      };
    }

    if (
      recentLaneChange ||
      Math.abs(vehicle.lateralVelocityMps) > 0.55 ||
      Math.abs(car.lateralPositionM - laneCenterOffsetM(car.laneIndex, scenario.laneCount)) > 0.25
    ) {
      return {
        id: car.id,
        type: "side",
        severity: "collision",
        message: "侧向碰撞，变道空间不足。"
      };
    }

    return {
      id: car.id,
      type: "scrape",
      severity: "collision",
      message: "车辆刮擦，保持车道和安全间距。"
    };
  }

  return undefined;
}
