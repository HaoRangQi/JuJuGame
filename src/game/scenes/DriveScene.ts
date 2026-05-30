import Phaser from "phaser";
import { attachKeyboardInput, mergeInputs, readGamepadSnapshot, type InputState } from "../input/inputState";
import { ThreeDrivingRenderer } from "../render/threeDrivingRenderer";
import { createTraffic, detectTrafficImpact, stepTraffic, type TrafficImpact, type TrafficVehicle } from "../sim/traffic";
import { createVehicleState, laneCenterOffsetM, stepVehicle, type VehicleState } from "../sim/vehicle";
import { evaluateRules, createScoreLedger } from "../training/ruleEngine";
import { findScenario } from "../training/scenarios";
import type { ScoreLedger, TrainingScenario } from "../training/types";
import { clearDomOverlay, setOverlayMode } from "../ui/domOverlay";

interface DriveSceneData {
  scenarioId?: string;
}

export class DriveScene extends Phaser.Scene {
  private scenario!: TrainingScenario;
  private vehicle!: VehicleState;
  private traffic: TrafficVehicle[] = [];
  private ledger: ScoreLedger = createScoreLedger();
  private inputState!: InputState;
  private renderer3d?: ThreeDrivingRenderer;
  private domHud?: {
    cluster: HTMLDivElement;
    goal: HTMLDivElement;
    coach: HTMLDivElement;
    alert: HTMLDivElement;
  };
  private tips: string[] = [];
  private elapsed = 0;
  private mirrorPeekUntil = 0;
  private impactFlashUntil = 0;
  private lastImpact?: TrafficImpact;
  private mirrorKeyHandler?: (event: KeyboardEvent) => void;

  constructor() {
    super("DriveScene");
  }

  init(data: DriveSceneData): void {
    this.scenario = findScenario(data.scenarioId ?? "highway");
    const initialLaneIndex = Math.min(1, this.scenario.laneCount - 1);
    this.vehicle = createVehicleState({
      laneIndex: initialLaneIndex,
      lateralPositionM: laneCenterOffsetM(initialLaneIndex, this.scenario.laneCount)
    });
    this.traffic = createTraffic(this.scenario);
    this.ledger = createScoreLedger();
    this.elapsed = 0;
    this.mirrorPeekUntil = 0;
    this.impactFlashUntil = 0;
    this.lastImpact = undefined;
    this.tips = ["平稳起步，先观察道路和车距。"];
  }

  create(): void {
    this.game.canvas.style.display = "none";
    this.renderer3d = new ThreeDrivingRenderer(document.body);
    this.inputState = attachKeyboardInput(window);
    this.createDomHud();
    this.mirrorKeyHandler = (event: KeyboardEvent) => {
      if (event.code === "KeyC") {
        this.mirrorPeekUntil = this.elapsed + 1.2;
      }
    };
    window.addEventListener("keydown", this.mirrorKeyHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.mirrorKeyHandler) {
        window.removeEventListener("keydown", this.mirrorKeyHandler);
      }
      this.game.canvas.style.display = "block";
      this.renderer3d?.destroy();
      clearDomOverlay();
    });
  }

  update(_time: number, deltaMs: number): void {
    const deltaSeconds = Math.min(deltaMs / 1000, 0.05);
    const keyboardInput = this.inputState.snapshot();
    const gamepadInput = readGamepadSnapshot(navigator.getGamepads?.()[0] ?? null);
    const driverInput = mergeInputs(keyboardInput, gamepadInput);

    if (driverInput.reset) {
      this.scene.restart({ scenarioId: this.scenario.id });
      return;
    }
    if (driverInput.mirrorCheck) {
      this.mirrorPeekUntil = this.elapsed + 1.2;
    }

    this.elapsed += deltaSeconds;
    this.vehicle = stepVehicle(this.vehicle, driverInput, deltaSeconds, {
      maxSpeedKph: this.scenario.speedLimitKph,
      laneCount: this.scenario.laneCount
    });
    this.traffic = stepTraffic(this.traffic, this.vehicle, deltaSeconds, this.scenario);
    const impact = detectTrafficImpact(this.traffic, this.vehicle, this.scenario);
    if (impact && !this.vehicle.collision) {
      this.lastImpact = impact;
      this.impactFlashUntil = this.elapsed + 1.45;
      this.vehicle = {
        ...this.vehicle,
        collision: true,
        speedKph: Math.max(0, this.vehicle.speedKph * 0.42),
        lateralVelocityMps: -this.vehicle.lateralVelocityMps * 0.35,
        headingDeg: -this.vehicle.headingDeg * 0.45
      };
      this.tips = [impact.message];
    }

    const result = evaluateRules({
      scenario: this.scenario,
      vehicle: this.vehicle,
      traffic: this.traffic,
      input: driverInput,
      ledger: this.ledger,
      now: this.elapsed
    });
    this.ledger = this.scenario.kind === "sandbox" ? this.ledger : result.ledger;
    if (impact) {
      this.tips = [impact.message];
    } else if (this.scenario.kind === "sandbox") {
      this.tips = this.freeDriveTip(driverInput.turnSignal);
    } else if (result.coachTips.length > 0) {
      this.tips = result.coachTips.slice(-2);
    }

    this.renderer3d?.update({
      scenario: this.scenario,
      vehicle: this.vehicle,
      traffic: this.traffic,
      mirrorCheck: driverInput.mirrorCheck || this.elapsed < this.mirrorPeekUntil,
      impactFlash: this.elapsed < this.impactFlashUntil
    });
    this.updateHud(driverInput.turnSignal);

    if (this.scenario.kind !== "sandbox" && (this.elapsed >= this.scenario.durationSeconds || this.ledger.failed)) {
      this.scene.start("ResultsScene", {
        scenario: this.scenario,
        ledger: {
          score: this.ledger.score,
          failed: this.ledger.failed,
          events: this.ledger.events
        },
        distanceM: this.vehicle.distanceM
      });
    }
  }

  private updateHud(turnSignal: string): void {
    const objectiveIndex = Phaser.Math.Clamp(
      Math.floor((this.elapsed / this.scenario.durationSeconds) * this.scenario.objectives.length),
      0,
      this.scenario.objectives.length - 1
    );

    if (this.domHud) {
      this.domHud.cluster.innerHTML = `
        <div>速度&nbsp;&nbsp;${Math.round(this.vehicle.speedKph)} km/h</div>
        <div>限速&nbsp;&nbsp;${this.scenario.speedLimitKph} km/h</div>
        <div>${this.scenario.kind === "sandbox" ? "模式&nbsp;&nbsp;自由开车" : `分数&nbsp;&nbsp;${this.ledger.score}`}</div>
      `;
      this.domHud.goal.innerHTML = `<strong>当前目标</strong><br />${this.scenario.objectives[objectiveIndex]}`;
      this.domHud.coach.innerHTML = `
        <strong>转向灯&nbsp;&nbsp;${turnSignal === "off" ? "关闭" : turnSignal === "left" ? "左" : turnSignal === "right" ? "右" : "双闪"}</strong><br />
        教练提示&nbsp;&nbsp;${this.tips.at(-1) ?? "保持观察。"}
      `;
      this.domHud.alert.textContent = this.elapsed < this.impactFlashUntil ? (this.lastImpact?.message ?? "发生碰撞") : "";
      this.domHud.alert.classList.toggle("visible", this.elapsed < this.impactFlashUntil);
    }
  }

  private createDomHud(): void {
    const overlay = setOverlayMode("drive-hud");
    overlay.replaceChildren();

    const cluster = document.createElement("div");
    cluster.className = "hud-cluster";
    overlay.appendChild(cluster);

    const goal = document.createElement("div");
    goal.className = "hud-goal";
    overlay.appendChild(goal);

    const coach = document.createElement("div");
    coach.className = "hud-coach";
    overlay.appendChild(coach);

    const alert = document.createElement("div");
    alert.className = "hud-alert";
    overlay.appendChild(alert);

    this.domHud = { cluster, goal, coach, alert };
  }

  private freeDriveTip(turnSignal: string): string[] {
    if (this.vehicle.speedKph > this.scenario.speedLimitKph) return ["自由模式也建议先控速。"];
    if (turnSignal === "off" && Math.abs(this.vehicle.headingDeg) > 6) return ["练习变道时可以顺手打灯。"];
    if (this.vehicle.speedKph < 8) return ["W 起步，A/D 轻打方向找车感。"];
    return ["自由开车：观察镜、控车距、练车道保持。"];
  }
}
