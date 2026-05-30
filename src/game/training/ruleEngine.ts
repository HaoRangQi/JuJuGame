import type { PartialDeep } from "../util/types";
import type { DriverInput } from "../input/types";
import { nearestLeadVehicle, type TrafficVehicle } from "../sim/traffic";
import type { VehicleState } from "../sim/vehicle";
import type { RuleEvent, RuleEventType, ScoreLedger, TrainingScenario } from "./types";

interface EvaluateRulesArgs {
  scenario: TrainingScenario;
  vehicle: VehicleState;
  traffic: TrafficVehicle[];
  input: PartialDeep<DriverInput>;
  ledger: ScoreLedger;
  now: number;
}

const rulePenalties: Record<RuleEventType, number> = {
  speeding: 10,
  "following-too-close": 10,
  "lane-change-no-signal": 10,
  "blind-spot-unchecked": 5,
  collision: 100,
  "lane-boundary": 100,
  "red-light": 100,
  "yield-failure": 10,
  "parking-position-error": 10,
  "hard-brake-needed": 5,
  "unsafe-stop": 10
};

export function createScoreLedger(): ScoreLedger {
  return {
    score: 100,
    failed: false,
    events: [],
    seen: new Set<string>()
  };
}

function eventKey(type: RuleEventType, now: number): string {
  return `${type}:${Math.floor(now / 2)}`;
}

function addEvent(ledger: ScoreLedger, type: RuleEventType, message: string, now: number, severe = false): ScoreLedger {
  const key = severe ? type : eventKey(type, now);
  if (ledger.seen.has(key)) return ledger;

  const penalty = rulePenalties[type];
  const event: RuleEvent = {
    type,
    message,
    penalty,
    time: now,
    severe
  };

  const nextScore = severe ? 0 : Math.max(0, ledger.score - penalty);
  const nextLedger: ScoreLedger = {
    score: nextScore,
    failed: ledger.failed || severe,
    events: [...ledger.events, event],
    seen: new Set([...ledger.seen, key])
  };

  return nextLedger;
}

export function evaluateRules(args: EvaluateRulesArgs): { ledger: ScoreLedger; coachTips: string[] } {
  const { scenario, vehicle, traffic, input, now } = args;
  let ledger = args.ledger;
  const coachTips: string[] = [];
  const lead = nearestLeadVehicle(traffic, vehicle);
  const safeDistance = scenario.speedLimitKph >= 80 ? 50 : Math.max(18, vehicle.speedKph * 0.6);

  if (vehicle.speedKph > scenario.speedLimitKph + 5) {
    ledger = addEvent(ledger, "speeding", `已超过 ${scenario.speedLimitKph} km/h 限速，请收油减速。`, now);
    coachTips.push("减速，保持限速内。");
  }

  if (lead && lead.distanceM < safeDistance && vehicle.speedKph > 25) {
    ledger = addEvent(ledger, "following-too-close", "跟车距离过近，容易追尾。", now);
    coachTips.push("拉开跟车距离。");
  }

  if (lead) {
    const closingSpeedKph = vehicle.speedKph - lead.speedKph;
    const brakeValue = input.brake ?? 0;
    const isBraking = brakeValue > 0.2 || input.hardBrake === true;
    if (lead.distanceM < 30 && closingSpeedKph > 24 && !isBraking) {
      ledger = addEvent(ledger, "hard-brake-needed", "前车速度明显低于本车，请立即制动。", now);
      coachTips.push("前方急减速，立即制动。");
    }
  }

  if (vehicle.laneIndex !== vehicle.previousLaneIndex && Number.isFinite(vehicle.lastLaneChangeAt)) {
    if (vehicle.turnSignal === "off") {
      ledger = addEvent(ledger, "lane-change-no-signal", "变道前未使用转向灯。", now);
      coachTips.push("变道先打灯。");
    }
    if (!input.mirrorCheck) {
      ledger = addEvent(ledger, "blind-spot-unchecked", "变道前未观察后视镜 / 盲区。", now);
      coachTips.push("观察后视镜和盲区。");
    }
  }

  if (vehicle.boundaryStrike) {
    ledger = addEvent(ledger, "lane-boundary", "驶出道路边界，考试直接失败。", now, true);
    coachTips.push("回到车道中央。");
  }

  if (vehicle.collision) {
    ledger = addEvent(ledger, "collision", "发生碰撞，训练失败。", now, true);
    coachTips.push("立即制动并保持安全距离。");
  }

  if ((scenario.kind === "city" || scenario.kind === "exam") && vehicle.distanceM > 180 && vehicle.distanceM < 205) {
    if (vehicle.speedKph > 32) {
      ledger = addEvent(ledger, "yield-failure", "通过路口 / 人行横道未明显减速让行。", now);
      coachTips.push("路口前减速观察。");
    }
  }

  if (scenario.kind === "parking" && now > 18 && vehicle.speedKph < 1) {
    if (Math.abs(vehicle.parkingOffsetM) > 0.8 || Math.abs(vehicle.parkingAngleDeg) > 8) {
      ledger = addEvent(ledger, "parking-position-error", "停车位置或车身角度不合格。", now);
      coachTips.push("低速修正车身角度。");
    }
  }

  return { ledger, coachTips };
}
