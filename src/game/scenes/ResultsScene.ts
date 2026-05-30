import Phaser from "phaser";
import { palette } from "../render/palette";
import type { RuleEvent, TrainingScenario } from "../training/types";
import { clearDomOverlay, setOverlayMode } from "../ui/domOverlay";

interface ResultsData {
  scenario: TrainingScenario;
  ledger: {
    score: number;
    failed: boolean;
    events: RuleEvent[];
  };
  distanceM: number;
}

export class ResultsScene extends Phaser.Scene {
  private dataPayload?: ResultsData;

  constructor() {
    super("ResultsScene");
  }

  init(data: ResultsData): void {
    this.dataPayload = data;
  }

  create(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const data = this.dataPayload;
    if (!data) {
      this.scene.start("MenuScene");
      return;
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, clearDomOverlay);

    const passed = !data.ledger.failed && data.ledger.score >= data.scenario.passScore;
    const g = this.add.graphics();
    g.fillStyle(0x17161b, 1);
    g.fillRect(0, 0, width, height);
    g.fillGradientStyle(palette.skyTop, palette.skyTop, palette.skyHorizon, palette.skyHorizon, 1);
    g.fillRect(0, 0, width, height * 0.35);
    g.fillStyle(passed ? palette.good : palette.warning, 1);
    g.fillRoundedRect(width * 0.08, height * 0.09, width * 0.84, height * 0.18, 8);
    const eventLines =
      data.ledger.events.length === 0
        ? ["本次没有扣分，继续保持观察、速度和车距。"]
        : data.ledger.events.slice(0, 8).map((event) => {
            const time = Math.round(event.time);
            return `${time}s  -${event.penalty}  ${event.message}`;
          });

    const overlay = setOverlayMode("results-overlay");
    overlay.replaceChildren();
    const card = document.createElement("section");
    card.className = "results-card";
    card.innerHTML = `
      <div class="results-banner ${passed ? "" : "failed"}">
        <h1>${passed ? "训练通过" : "需要继续练习"}</h1>
        <div>${data.scenario.title} · 分数 ${data.ledger.score} · 行驶 ${Math.round(data.distanceM)} m</div>
      </div>
      <div class="results-section">
        <h2>扣分复盘</h2>
        <div>${eventLines.join("<br />")}</div>
      </div>
      <div class="results-section">
        <h2>练习建议</h2>
        <div>先把速度压在限速内，再练变道前打灯和观察镜。出现红色近车提示时，优先松油并制动，别急着转向。</div>
      </div>
    `;

    const menuButton = document.createElement("button");
    menuButton.className = "menu-return";
    menuButton.type = "button";
    menuButton.textContent = "返回菜单";
    menuButton.addEventListener("click", () => this.scene.start("MenuScene"));
    card.appendChild(menuButton);
    overlay.appendChild(card);
  }
}
