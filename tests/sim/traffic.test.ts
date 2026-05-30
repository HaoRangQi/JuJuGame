import { describe, expect, it } from "vitest";
import { neutralInput } from "../../src/game/input/inputState";
import { detectTrafficImpact, stepTraffic, type TrafficVehicle } from "../../src/game/sim/traffic";
import { createVehicleState, laneCenterOffsetM, stepVehicle } from "../../src/game/sim/vehicle";
import { highwayScenario } from "../../src/game/training/scenarios";

describe("traffic interaction", () => {
  it("moves cut-in traffic laterally instead of snapping lanes", () => {
    const traffic: TrafficVehicle[] = [
      {
        id: "cut",
        laneIndex: 2,
        lateralPositionM: laneCenterOffsetM(2, 3),
        distanceM: 42,
        speedKph: 65,
        behavior: "cut-in",
        color: 0x7444aa
      }
    ];
    const vehicle = createVehicleState({ laneIndex: 1, speedKph: 62, lateralPositionM: laneCenterOffsetM(1, 3) });

    const next = stepTraffic(traffic, vehicle, 0.5, highwayScenario)[0];

    expect(next.lateralPositionM).toBeLessThan(laneCenterOffsetM(2, 3));
    expect(next.lateralPositionM).toBeGreaterThan(laneCenterOffsetM(1, 3));
  });

  it("detects a side impact when changing into an occupied lane", () => {
    let vehicle = createVehicleState({ laneIndex: 1, speedKph: 60, lateralPositionM: laneCenterOffsetM(1, 3) });
    const traffic: TrafficVehicle[] = [
      {
        id: "right-car",
        laneIndex: 2,
        lateralPositionM: laneCenterOffsetM(2, 3),
        distanceM: 3.8,
        speedKph: 60,
        behavior: "steady",
        color: 0xb8332f
      }
    ];

    for (let i = 0; i < 90; i += 1) {
      vehicle = stepVehicle(vehicle, { ...neutralInput, steering: 1 }, 1 / 60, {
        maxSpeedKph: 100,
        laneCount: 3
      });
    }

    const impact = detectTrafficImpact(traffic, vehicle, highwayScenario);

    expect(impact?.type).toBe("side");
    expect(impact?.message).toContain("侧向碰撞");
  });
}
);
