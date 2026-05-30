import Phaser from "phaser";
import { palette } from "../render/palette";
import { scenarios } from "../training/scenarios";
import { clearDomOverlay, setOverlayMode } from "../ui/domOverlay";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  create(): void {
    this.scale.on("resize", this.renderMenu, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.renderMenu, this);
      clearDomOverlay();
    });
    this.renderMenu();
  }

  shutdown(): void {
    this.scale.off("resize", this.renderMenu, this);
  }

  private renderMenu(): void {
    this.children.removeAll();
    const width = this.scale.width;
    const height = this.scale.height;
    const g = this.add.graphics();

    g.fillGradientStyle(palette.skyTop, palette.skyTop, palette.skyHorizon, palette.skyHorizon, 1);
    g.fillRect(0, 0, width, height);
    g.fillStyle(palette.mountainFront, 1);
    g.beginPath();
    g.moveTo(0, height * 0.52);
    for (let x = 0; x <= width; x += width / 8) {
      g.lineTo(x, height * 0.36 + Math.sin(x * 0.016) * 32);
    }
    g.lineTo(width, height);
    g.lineTo(0, height);
    g.closePath();
    g.fillPath();

    g.fillStyle(palette.roadDark, 1);
    g.beginPath();
    g.moveTo(width * 0.42, height * 0.5);
    g.lineTo(width * 0.58, height * 0.5);
    g.lineTo(width * 0.84, height);
    g.lineTo(width * 0.16, height);
    g.closePath();
    g.fillPath();

    this.renderDomMenu();
  }

  private renderDomMenu(): void {
    const overlay = setOverlayMode("menu-overlay");
    overlay.replaceChildren();

    const title = document.createElement("h1");
    title.className = "menu-title";
    title.textContent = "开车练习场";
    overlay.appendChild(title);

    const subtitle = document.createElement("p");
    subtitle.className = "menu-subtitle";
    subtitle.textContent = "手绘低多边形第一视角 · 新手路上开车练习";
    overlay.appendChild(subtitle);

    const help = document.createElement("p");
    help.className = "menu-help";
    help.textContent = "先用沙盘自由开车找车感，再进路考训练。WASD / 方向键控制，Q/E 转向灯，C 观察镜。";
    overlay.appendChild(help);

    const list = document.createElement("div");
    list.className = "scenario-list";
    overlay.appendChild(list);

    for (const scenario of scenarios) {
      const button = document.createElement("button");
      button.className = "scenario-button";
      button.type = "button";
      button.addEventListener("click", () => this.scene.start("DriveScene", { scenarioId: scenario.id }));

      const name = document.createElement("span");
      name.className = "scenario-title";
      name.textContent = scenario.title;
      button.appendChild(name);

      const desc = document.createElement("span");
      desc.className = "scenario-desc";
      desc.textContent = scenario.description;
      button.appendChild(desc);

      list.appendChild(button);
    }
  }
}
