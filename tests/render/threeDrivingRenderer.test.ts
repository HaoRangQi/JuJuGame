import { describe, expect, it } from "vitest";
import {
  driverViewTuning,
  mirrorViewTuning,
  roadCurveCenterX,
  roadFeelShakeOffset,
  steeringWheelAngleDeg,
  trafficVisualProfile,
  visibleLaneDashRanges,
  vehicleLateralToCameraX
} from "../../src/game/render/threeDrivingRenderer";

describe("three driving renderer coordinate mapping", () => {
  it("moves the first-person camera in the same direction as vehicle lateral movement", () => {
    expect(vehicleLateralToCameraX(3.6)).toBeGreaterThan(0);
    expect(vehicleLateralToCameraX(-3.6)).toBeLessThan(0);
  });

  it("keeps normal road-feel shake subtle at highway speed", () => {
    expect(Math.abs(roadFeelShakeOffset(150, Math.PI / 2))).toBeLessThanOrEqual(0.018);
  });

  it("uses a non-straight road curve and steering wheel rotation", () => {
    expect(Math.abs(roadCurveCenterX(160) - roadCurveCenterX(20))).toBeGreaterThan(0.4);
    expect(steeringWheelAngleDeg(12)).toBeGreaterThan(20);
    expect(steeringWheelAngleDeg(-12)).toBeLessThan(-20);
  });

  it("keeps lane dashes visible close to the driver instead of only at the horizon", () => {
    const ranges = visibleLaneDashRanges(0);

    expect(ranges[0].startM).toBeLessThanOrEqual(3.5);
    expect(ranges[0].endM - ranges[0].startM).toBeGreaterThan(5);
    expect(ranges.at(-1)?.endM).toBeGreaterThan(190);
  });

  it("uses an in-cabin driver eye point rather than a bumper-like camera", () => {
    const view = driverViewTuning();

    expect(view.fovDeg).toBeLessThanOrEqual(45);
    expect(view.eyeHeightM).toBeGreaterThanOrEqual(1.38);
    expect(view.seatBackZ).toBeGreaterThanOrEqual(6.8);
  });

  it("supports the reference side-mirror composition with a large oval mirror", () => {
    const mirror = mirrorViewTuning();

    expect(mirror.widthVw).toBeGreaterThanOrEqual(48);
    expect(mirror.centerXPercent).toBeGreaterThan(55);
    expect(mirror.topPercent).toBeLessThanOrEqual(30);
  });

  it("places right-edge traffic as a cropped roadside vehicle like the reference", () => {
    const profile = trafficVisualProfile("van-right", 4);

    expect(profile.color).toBe(0xb7b0a2);
    expect(profile.lateralSceneOffset).toBeGreaterThan(7.5);
    expect(profile.scale).toBeGreaterThan(1.5);
  });
});
