export type TurnSignal = "off" | "left" | "right" | "hazard";

export interface DriverInput {
  throttle: number;
  brake: number;
  steering: number;
  turnSignal: TurnSignal;
  headlights: boolean;
  mirrorCheck: boolean;
  hardBrake: boolean;
  reset: boolean;
  pause: boolean;
}
