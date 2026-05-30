import { describe, expect, it } from "vitest";
import { scenarios } from "../../src/game/training/scenarios";

describe("training scenario catalog", () => {
  it("contains the promised training modes plus free driving sandbox", () => {
    expect(scenarios.map((scenario) => scenario.title)).toEqual([
      "沙盘自由开车",
      "高速防御驾驶",
      "城市路考",
      "停车场地",
      "综合考试"
    ]);
  });

  it("keeps each scenario playable with scoring and visible objectives", () => {
    for (const scenario of scenarios) {
      expect(scenario.durationSeconds).toBeGreaterThan(45);
      expect(scenario.speedLimitKph).toBeGreaterThan(0);
      expect(scenario.objectives.length).toBeGreaterThanOrEqual(4);
      expect(scenario.kind === "sandbox" ? scenario.passScore : 90).toBe(scenario.passScore);
    }
  });

  it("marks sandbox as free driving without forced exam failure", () => {
    const sandbox = scenarios.find((scenario) => scenario.kind === "sandbox");

    expect(sandbox?.id).toBe("sandbox");
    expect(sandbox?.passScore).toBe(0);
    expect(sandbox?.durationSeconds).toBeGreaterThan(3_000);
  });

  it("sets highway-style driving limit to 150 km/h", () => {
    const sandbox = scenarios.find((scenario) => scenario.id === "sandbox");
    const highway = scenarios.find((scenario) => scenario.id === "highway");

    expect(sandbox?.speedLimitKph).toBe(150);
    expect(highway?.speedLimitKph).toBe(150);
  });
});
