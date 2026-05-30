import type { DriverInput, TurnSignal } from "./types";

export const neutralInput: DriverInput = Object.freeze({
  throttle: 0,
  brake: 0,
  steering: 0,
  turnSignal: "off",
  headlights: false,
  mirrorCheck: false,
  hardBrake: false,
  reset: false,
  pause: false
});

type GamepadLike = {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value?: number }[];
};

const pressedCodes = new Set<string>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function signalFromKeys(keys: Set<string>): TurnSignal {
  const left = keys.has("KeyQ");
  const right = keys.has("KeyE");

  if (left && right) return "hazard";
  if (left) return "left";
  if (right) return "right";
  return "off";
}

export class InputState {
  private readonly keys = new Set<string>();

  press(code: string): void {
    this.keys.add(code);
  }

  release(code: string): void {
    this.keys.delete(code);
  }

  snapshot(): DriverInput {
    const throttle = this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0;
    const brake = this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0;
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? -1 : 0;
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0;

    return {
      throttle,
      brake,
      steering: clamp(left + right, -1, 1),
      turnSignal: signalFromKeys(this.keys),
      headlights: this.keys.has("KeyL"),
      mirrorCheck: this.keys.has("KeyC"),
      hardBrake: this.keys.has("Space"),
      reset: this.keys.has("KeyR"),
      pause: this.keys.has("Escape") || this.keys.has("KeyP")
    };
  }
}

export function createInputState(): InputState {
  return new InputState();
}

export function attachKeyboardInput(target: Window = window): InputState {
  const state = createInputState();

  target.addEventListener("keydown", (event) => {
    pressedCodes.add(event.code);
    state.press(event.code);
  });
  target.addEventListener("keyup", (event) => {
    pressedCodes.delete(event.code);
    state.release(event.code);
  });
  target.addEventListener("blur", () => {
    for (const code of pressedCodes) {
      state.release(code);
    }
    pressedCodes.clear();
  });

  return state;
}

export function readGamepadSnapshot(gamepad?: GamepadLike | null): DriverInput {
  if (!gamepad) return neutralInput;

  const steering = clamp(gamepad.axes[0] ?? 0, -1, 1);
  const brake = Math.abs(clamp(gamepad.axes[3] ?? 0, -1, 1));
  const throttleAxis = clamp(gamepad.axes[2] ?? -1, -1, 1);
  const throttle = clamp((throttleAxis + 0.6) / 2, 0, 1);
  const left = gamepad.buttons[0]?.pressed ?? false;
  const right = gamepad.buttons[1]?.pressed ?? false;
  const turnSignal: TurnSignal = left && right ? "hazard" : left ? "left" : right ? "right" : "off";

  return {
    ...neutralInput,
    throttle,
    brake,
    steering,
    turnSignal,
    mirrorCheck: gamepad.buttons[2]?.pressed ?? false,
    hardBrake: gamepad.buttons[5]?.pressed ?? false
  };
}

export function mergeInputs(primary: DriverInput, secondary: DriverInput): DriverInput {
  return {
    throttle: Math.max(primary.throttle, secondary.throttle),
    brake: Math.max(primary.brake, secondary.brake),
    steering: Math.abs(primary.steering) >= Math.abs(secondary.steering) ? primary.steering : secondary.steering,
    turnSignal: primary.turnSignal !== "off" ? primary.turnSignal : secondary.turnSignal,
    headlights: primary.headlights || secondary.headlights,
    mirrorCheck: primary.mirrorCheck || secondary.mirrorCheck,
    hardBrake: primary.hardBrake || secondary.hardBrake,
    reset: primary.reset || secondary.reset,
    pause: primary.pause || secondary.pause
  };
}
