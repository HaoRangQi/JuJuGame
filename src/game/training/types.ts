import type { TrafficBehavior } from "../sim/traffic";

export type ScenarioKind = "sandbox" | "highway" | "city" | "parking" | "exam";

export interface TrafficSeed {
  id: string;
  laneIndex: number;
  distanceM: number;
  speedKph: number;
  behavior: TrafficBehavior;
}

export interface TrainingScenario {
  id: string;
  title: string;
  kind: ScenarioKind;
  description: string;
  speedLimitKph: number;
  laneCount: number;
  durationSeconds: number;
  passScore: number;
  objectives: string[];
  trafficSeeds: TrafficSeed[];
  hazards: string[];
}

export type RuleEventType =
  | "speeding"
  | "following-too-close"
  | "lane-change-no-signal"
  | "blind-spot-unchecked"
  | "collision"
  | "lane-boundary"
  | "red-light"
  | "yield-failure"
  | "parking-position-error"
  | "hard-brake-needed"
  | "unsafe-stop";

export interface RuleEvent {
  type: RuleEventType;
  message: string;
  penalty: number;
  time: number;
  severe: boolean;
}

export interface ScoreLedger {
  score: number;
  failed: boolean;
  events: RuleEvent[];
  seen: Set<string>;
}
