import { describe, expect, it } from "vitest";
import { createInputState, neutralInput, readGamepadSnapshot } from "../../src/game/input/inputState";

describe("input state", () => {
  it("maps keyboard actions into driver input", () => {
    const input = createInputState();

    input.press("KeyW");
    input.press("ArrowLeft");
    input.press("KeyQ");
    input.press("KeyC");

    expect(input.snapshot()).toMatchObject({
      throttle: 1,
      brake: 0,
      steering: -1,
      turnSignal: "left",
      mirrorCheck: true
    });

    input.release("ArrowLeft");
    input.release("KeyC");

    expect(input.snapshot().steering).toBe(0);
    expect(input.snapshot().mirrorCheck).toBe(false);
  });

  it("reserves a gamepad adapter shape for future Xbox and PXN steering wheels", () => {
    const snapshot = readGamepadSnapshot({
      axes: [0.35, 0, 0.8, -0.4],
      buttons: [{ pressed: true }, { pressed: false }, { pressed: true }]
    });

    expect(snapshot.steering).toBeCloseTo(0.35);
    expect(snapshot.throttle).toBeCloseTo(0.7);
    expect(snapshot.brake).toBeCloseTo(0.4);
    expect(snapshot.turnSignal).toBe("left");
    expect(snapshot.mirrorCheck).toBe(true);
  });

  it("keeps neutral input immutable for safe spreading", () => {
    const copy = { ...neutralInput, throttle: 1 };

    expect(neutralInput.throttle).toBe(0);
    expect(copy.throttle).toBe(1);
  });
});
