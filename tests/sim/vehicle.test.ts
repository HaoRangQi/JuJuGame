import { describe, expect, it } from "vitest";
import { createVehicleState, laneCenterOffsetM, stepVehicle } from "../../src/game/sim/vehicle";
import { neutralInput } from "../../src/game/input/inputState";

describe("vehicle dynamics", () => {
  it("accelerates and brakes through a smooth speed curve", () => {
    let vehicle = createVehicleState();
    const speeds: number[] = [];

    for (let i = 0; i < 240; i += 1) {
      vehicle = stepVehicle(vehicle, { ...neutralInput, throttle: 1 }, 1 / 60, {
        maxSpeedKph: 100
      });
      speeds.push(vehicle.speedKph);
    }

    const largestFrameJump = Math.max(...speeds.slice(1).map((speed, index) => speed - speeds[index]));

    expect(speeds[15]).toBeLessThan(7);
    expect(vehicle.speedKph).toBeGreaterThan(45);
    expect(vehicle.speedKph).toBeLessThanOrEqual(105);
    expect(largestFrameJump).toBeLessThan(0.42);

    for (let i = 0; i < 60; i += 1) {
      vehicle = stepVehicle(vehicle, { ...neutralInput, brake: 1 }, 1 / 60, {
        maxSpeedKph: 100
      });
    }

    expect(vehicle.speedKph).toBeLessThan(32);
  });

  it("crosses into the adjacent lane and then settles near that lane center", () => {
    let vehicle = createVehicleState({ laneIndex: 1, speedKph: 58, lateralOffset: 0, lateralPositionM: 0 });

    for (let i = 0; i < 170; i += 1) {
      vehicle = stepVehicle(vehicle, { ...neutralInput, steering: 1, throttle: 0.2 }, 1 / 60, {
        maxSpeedKph: 80,
        laneCount: 3
      });
    }

    expect(vehicle.laneIndex).toBe(2);
    expect(vehicle.lastLaneChangeAt).toBeGreaterThan(0);
    expect(vehicle.lateralPositionM).toBeGreaterThan(2.2);

    for (let i = 0; i < 150; i += 1) {
      vehicle = stepVehicle(vehicle, neutralInput, 1 / 60, {
        maxSpeedKph: 80,
        laneCount: 3
      });
    }

    expect(Math.abs(vehicle.lateralPositionM - laneCenterOffsetM(2, 3))).toBeLessThan(0.65);
    expect(Math.abs(vehicle.lateralOffset)).toBeLessThan(0.65);
  });

  it("maps right and left steering to the expected adjacent lanes without edge overshoot", () => {
    let right = createVehicleState({ laneIndex: 1, speedKph: 72, lateralPositionM: laneCenterOffsetM(1, 3) });
    let left = createVehicleState({ laneIndex: 1, speedKph: 72, lateralPositionM: laneCenterOffsetM(1, 3) });

    for (let i = 0; i < 240; i += 1) {
      right = stepVehicle(right, { ...neutralInput, steering: 1 }, 1 / 60, {
        maxSpeedKph: 150,
        laneCount: 3
      });
      left = stepVehicle(left, { ...neutralInput, steering: -1 }, 1 / 60, {
        maxSpeedKph: 150,
        laneCount: 3
      });
    }

    expect(right.laneIndex).toBe(2);
    expect(left.laneIndex).toBe(0);
    expect(right.lateralPositionM).toBeGreaterThan(2.4);
    expect(left.lateralPositionM).toBeLessThan(-2.4);
    expect(right.boundaryStrike).toBe(false);
    expect(left.boundaryStrike).toBe(false);
  });

  it("flags a boundary strike when the driver steers off the road", () => {
    let vehicle = createVehicleState({ laneIndex: 0, lateralPositionM: -5.4 });

    vehicle = stepVehicle(vehicle, neutralInput, 1 / 60, {
      maxSpeedKph: 60,
      laneCount: 3
    });

    expect(vehicle.boundaryStrike).toBe(true);
    expect(vehicle.collision).toBe(true);
  });
});
