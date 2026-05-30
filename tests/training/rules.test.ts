import { describe, expect, it } from "vitest";
import { createScoreLedger, evaluateRules } from "../../src/game/training/ruleEngine";
import type { TrafficVehicle } from "../../src/game/sim/traffic";
import { createVehicleState } from "../../src/game/sim/vehicle";
import { highwayScenario, parkingScenario } from "../../src/game/training/scenarios";

describe("training rule engine", () => {
  it("deducts score for speeding, close following, and changing lanes without signal", () => {
    const ledger = createScoreLedger();
    const vehicle = createVehicleState({
      speedKph: 158,
      laneIndex: 1,
      previousLaneIndex: 0,
      turnSignal: "off",
      lastLaneChangeAt: 12
    });
    const traffic: TrafficVehicle[] = [
        {
          id: "lead",
          laneIndex: 1,
          lateralPositionM: 0,
          distanceM: 18,
          speedKph: 70,
        behavior: "steady",
        color: 0x2f7d32
      }
    ];

    const result = evaluateRules({
      scenario: highwayScenario,
      vehicle,
      traffic,
      input: { mirrorCheck: false },
      ledger,
      now: 12
    });

    expect(result.ledger.score).toBeLessThanOrEqual(70);
    expect(result.ledger.events.map((event) => event.type)).toEqual(
      expect.arrayContaining(["speeding", "following-too-close", "lane-change-no-signal"])
    );
    expect(result.ledger.failed).toBe(false);
  });

  it("marks collision as a severe failure", () => {
    const result = evaluateRules({
      scenario: highwayScenario,
      vehicle: createVehicleState({ collision: true }),
      traffic: [],
      input: { mirrorCheck: true },
      ledger: createScoreLedger(),
      now: 4
    });

    expect(result.ledger.failed).toBe(true);
    expect(result.ledger.events.at(-1)?.severe).toBe(true);
  });

  it("warns when the driver is closing fast without braking", () => {
    const result = evaluateRules({
      scenario: highwayScenario,
      vehicle: createVehicleState({ speedKph: 86, laneIndex: 1, lateralPositionM: 0 }),
      traffic: [
        {
          id: "brake-car",
          laneIndex: 1,
          lateralPositionM: 0,
          distanceM: 20,
          speedKph: 42,
          behavior: "braking",
          color: 0xb8332f
        }
      ],
      input: { brake: 0, hardBrake: false, mirrorCheck: true },
      ledger: createScoreLedger(),
      now: 8
    });

    expect(result.ledger.events.map((event) => event.type)).toContain("hard-brake-needed");
    expect(result.coachTips.join("")).toContain("制动");
  });

  it("deducts parking errors when the car stops outside the target bay", () => {
    const result = evaluateRules({
      scenario: parkingScenario,
      vehicle: createVehicleState({
        speedKph: 0,
        laneIndex: 0,
        parkingOffsetM: 1.4,
        parkingAngleDeg: 14
      }),
      traffic: [],
      input: { mirrorCheck: true },
      ledger: createScoreLedger(),
      now: 25
    });

    expect(result.ledger.events.map((event) => event.type)).toContain("parking-position-error");
    expect(result.ledger.score).toBe(90);
  });
});
