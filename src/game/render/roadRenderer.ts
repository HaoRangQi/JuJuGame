import Phaser from "phaser";
import type { TrafficVehicle } from "../sim/traffic";
import type { VehicleState } from "../sim/vehicle";
import type { TrainingScenario } from "../training/types";
import { palette } from "./palette";

export interface RenderFrameArgs {
  graphics: Phaser.GameObjects.Graphics;
  width: number;
  height: number;
  scenario: TrainingScenario;
  vehicle: VehicleState;
  traffic: TrafficVehicle[];
  tips: string[];
  score: number;
  timeLeft: number;
  objectiveIndex: number;
  mirrorCheck: boolean;
}

interface ViewFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

const carPalette = [0x5f8f52, 0x6e4ea1, 0xbf3632, 0xb6aea2, 0x2468b7, 0x202328];

function makeFrame(width: number, height: number): ViewFrame {
  const target = 16 / 9;
  const current = width / height;
  if (current > target) {
    const w = height * target;
    return { x: (width - w) / 2, y: 0, w, h: height };
  }
  const h = width / target;
  return { x: 0, y: (height - h) / 2, w: width, h };
}

function px(frame: ViewFrame, value: number): number {
  return frame.x + frame.w * value;
}

function py(frame: ViewFrame, value: number): number {
  return frame.y + frame.h * value;
}

function centerX(frame: ViewFrame, vehicle: VehicleState): number {
  return px(frame, 0.5) - vehicle.lateralOffset * frame.w * 0.028 - vehicle.headingDeg * frame.w * 0.002;
}

function horizon(frame: ViewFrame): number {
  return py(frame, 0.39);
}

function roadHalfWidth(frame: ViewFrame, t: number): number {
  return frame.w * (0.04 + 0.46 * t ** 1.55);
}

function projectY(frame: ViewFrame, t: number): number {
  return horizon(frame) + frame.h * 0.43 * t ** 1.72;
}

function drawPolyline(g: Phaser.GameObjects.Graphics, points: Array<[number, number]>): void {
  g.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.strokePath();
}

function drawHanddrawnBackdrop(g: Phaser.GameObjects.Graphics, frame: ViewFrame): void {
  g.fillStyle(0x070707, 1);
  g.fillRect(0, 0, frame.x + frame.w + 4000, frame.y + frame.h + 4000);

  g.fillStyle(palette.skyTop, 1);
  g.fillRect(frame.x, frame.y, frame.w, frame.h);
  g.fillGradientStyle(palette.skyTop, palette.skyTop, palette.skyHorizon, palette.skyHorizon, 0.98);
  g.fillRect(frame.x, py(frame, 0.12), frame.w, frame.h * 0.42);

  g.fillStyle(palette.mountainBack, 1);
  g.beginPath();
  g.moveTo(frame.x, py(frame, 0.44));
  const rear = [
    [0.0, 0.43],
    [0.08, 0.35],
    [0.16, 0.42],
    [0.26, 0.31],
    [0.38, 0.43],
    [0.52, 0.32],
    [0.64, 0.41],
    [0.76, 0.35],
    [0.88, 0.44],
    [1.0, 0.33]
  ];
  rear.forEach(([x, y]) => g.lineTo(px(frame, x), py(frame, y)));
  g.lineTo(px(frame, 1), py(frame, 0.58));
  g.lineTo(px(frame, 0), py(frame, 0.58));
  g.closePath();
  g.fillPath();

  g.fillStyle(palette.mountainFront, 1);
  g.beginPath();
  g.moveTo(frame.x, py(frame, 0.5));
  const front = [
    [0.0, 0.47],
    [0.13, 0.4],
    [0.25, 0.48],
    [0.38, 0.43],
    [0.51, 0.51],
    [0.63, 0.42],
    [0.76, 0.44],
    [0.89, 0.39],
    [1.0, 0.48]
  ];
  front.forEach(([x, y]) => g.lineTo(px(frame, x), py(frame, y)));
  g.lineTo(px(frame, 1), py(frame, 0.62));
  g.lineTo(px(frame, 0), py(frame, 0.62));
  g.closePath();
  g.fillPath();
}

function drawRoad(g: Phaser.GameObjects.Graphics, frame: ViewFrame, scenario: TrainingScenario, vehicle: VehicleState): void {
  const cx = centerX(frame, vehicle);
  const yTop = horizon(frame);
  const yBottom = py(frame, 0.82);
  const topHalf = roadHalfWidth(frame, 0.02);
  const bottomHalf = roadHalfWidth(frame, 1);

  g.fillStyle(palette.road, 1);
  g.beginPath();
  g.moveTo(cx - topHalf, yTop);
  g.lineTo(cx + topHalf, yTop);
  g.lineTo(cx + bottomHalf, yBottom);
  g.lineTo(cx - bottomHalf, yBottom);
  g.closePath();
  g.fillPath();

  g.lineStyle(frame.w * 0.004, palette.ink, 0.45);
  g.strokePath();

  g.lineStyle(frame.w * 0.0045, palette.lane, 0.96);
  drawPolyline(g, [
    [cx - topHalf - frame.w * 0.012, yTop],
    [cx - bottomHalf + frame.w * 0.012, yBottom]
  ]);
  drawPolyline(g, [
    [cx + topHalf + frame.w * 0.012, yTop],
    [cx + bottomHalf - frame.w * 0.012, yBottom]
  ]);

  g.lineStyle(frame.w * 0.006, palette.guardrail, 0.9);
  for (const side of [-1, 1]) {
    const railTop = cx + side * (topHalf + frame.w * 0.025);
    const railBottom = cx + side * (bottomHalf + frame.w * 0.02);
    drawPolyline(g, [
      [railTop, yTop + frame.h * 0.025],
      [railBottom, yBottom - frame.h * 0.07]
    ]);
    g.lineStyle(frame.w * 0.002, 0xffffff, 0.58);
    drawPolyline(g, [
      [railTop + side * frame.w * 0.006, yTop + frame.h * 0.042],
      [railBottom + side * frame.w * 0.006, yBottom - frame.h * 0.048]
    ]);
    g.lineStyle(frame.w * 0.006, palette.guardrail, 0.9);
  }

  for (let lane = 1; lane < scenario.laneCount; lane += 1) {
    const normalized = lane / scenario.laneCount - 0.5;
    for (let segment = 0; segment < 10; segment += 1) {
      const t1 = ((segment * 1.24 + (vehicle.distanceM % 28) / 28) % 10) / 10;
      const t2 = Math.min(1, t1 + 0.055);
      const y1 = projectY(frame, t1);
      const y2 = projectY(frame, t2);
      const x1 = cx + normalized * roadHalfWidth(frame, t1) * 2;
      const x2 = cx + normalized * roadHalfWidth(frame, t2) * 2;
      g.lineStyle(frame.w * (0.003 + t1 * 0.005), palette.lane, 0.95);
      drawPolyline(g, [
        [x1, y1],
        [x2, y2]
      ]);
    }
  }
}

function drawLights(g: Phaser.GameObjects.Graphics, frame: ViewFrame, vehicle: VehicleState): void {
  const cx = centerX(frame, vehicle);
  for (let i = 0; i < 15; i += 1) {
    const t = ((i + (vehicle.distanceM % 42) / 42) % 15) / 15;
    const y = projectY(frame, t);
    const half = roadHalfWidth(frame, t);
    const scale = 0.22 + t * 1.4;
    for (const side of [-1, 1]) {
      const x = cx + side * (half + frame.w * 0.04 * scale);
      const topY = y - frame.h * 0.15 * scale;
      g.lineStyle(Math.max(1, frame.w * 0.0022 * scale), 0x7c625f, 0.82);
      drawPolyline(g, [
        [x, y],
        [x, topY],
        [x - side * frame.w * 0.035 * scale, topY]
      ]);
      g.fillStyle(palette.yellow, 0.76);
      g.fillEllipse(x - side * frame.w * 0.04 * scale, topY, frame.w * 0.027 * scale, frame.h * 0.01 * scale);
    }
  }
}

function drawBoxCar(
  g: Phaser.GameObjects.Graphics,
  frame: ViewFrame,
  scenario: TrainingScenario,
  vehicle: VehicleState,
  trafficVehicle: TrafficVehicle,
  index: number
): void {
  const t = Phaser.Math.Clamp(1 - trafficVehicle.distanceM / 150, 0.05, 1);
  const cx = centerX(frame, vehicle);
  const lane = (trafficVehicle.laneIndex + 0.5) / scenario.laneCount - 0.5;
  const x = cx + lane * roadHalfWidth(frame, t) * 1.82;
  const y = projectY(frame, t);
  const w = frame.w * (0.025 + t * 0.095);
  const h = frame.h * (0.025 + t * 0.105);
  const color = trafficVehicle.distanceM < 28 && trafficVehicle.laneIndex === vehicle.laneIndex ? palette.warning : carPalette[index % carPalette.length];

  g.fillStyle(color, 1);
  g.fillRect(x - w / 2, y - h * 0.92, w, h * 0.74);
  g.fillStyle(color, 0.92);
  g.beginPath();
  g.moveTo(x - w * 0.42, y - h * 0.92);
  g.lineTo(x - w * 0.33, y - h * 1.25);
  g.lineTo(x + w * 0.34, y - h * 1.25);
  g.lineTo(x + w * 0.44, y - h * 0.92);
  g.closePath();
  g.fillPath();

  g.fillStyle(0xb8d1d5, 0.92);
  g.fillRect(x - w * 0.26, y - h * 1.17, w * 0.52, h * 0.22);
  g.fillStyle(0xffdad8, 1);
  g.fillRect(x - w * 0.39, y - h * 0.48, w * 0.18, h * 0.18);
  g.fillRect(x + w * 0.21, y - h * 0.48, w * 0.18, h * 0.18);
  g.fillStyle(0x27231f, 0.55);
  g.fillEllipse(x - w * 0.32, y - h * 0.16, w * 0.16, h * 0.14);
  g.fillEllipse(x + w * 0.32, y - h * 0.16, w * 0.16, h * 0.14);

  g.lineStyle(Math.max(1.2, frame.w * 0.003 * t), palette.ink, 0.82);
  g.strokeRect(x - w / 2, y - h * 0.92, w, h * 0.74);
  drawPolyline(g, [
    [x - w * 0.42, y - h * 0.92],
    [x - w * 0.33, y - h * 1.25],
    [x + w * 0.34, y - h * 1.25],
    [x + w * 0.44, y - h * 0.92]
  ]);
}

function drawSpeedSign(g: Phaser.GameObjects.Graphics, frame: ViewFrame, scenario: TrainingScenario): void {
  const x = px(frame, 0.77);
  const y = py(frame, 0.55);
  const r = frame.w * 0.018;
  g.lineStyle(frame.w * 0.002, 0x807476, 1);
  drawPolyline(g, [
    [x, y + r],
    [x, y + frame.h * 0.11]
  ]);
  g.fillStyle(0xf7f4ef, 1);
  g.fillCircle(x, y, r);
  g.lineStyle(frame.w * 0.003, 0xc7463e, 1);
  g.strokeCircle(x, y, r);
  g.scene.add
    .text(x - r * 0.6, y - r * 0.46, `${scenario.speedLimitKph}`, {
      fontFamily: "Arial",
      fontSize: `${Math.max(9, r * 0.75)}px`,
      color: "#333333"
    })
    .setDepth(50)
    .setName("ephemeral-speed-sign");
}

function drawRearViewMirror(g: Phaser.GameObjects.Graphics, frame: ViewFrame, traffic: TrafficVehicle[]): void {
  const x = px(frame, 0.5);
  const y = py(frame, 0.17);
  const w = frame.w * 0.36;
  const h = frame.h * 0.095;
  g.fillStyle(0x5d5962, 1);
  g.fillRoundedRect(x - w / 2, y, w, h, frame.w * 0.01);
  g.fillStyle(0xc7d6d4, 0.85);
  g.fillRoundedRect(x - w / 2 + frame.w * 0.006, y + frame.h * 0.008, w - frame.w * 0.012, h - frame.h * 0.016, frame.w * 0.006);
  g.lineStyle(frame.w * 0.004, palette.ink, 0.9);
  g.strokeRoundedRect(x - w / 2, y, w, h, frame.w * 0.01);

  for (const [index, car] of traffic.slice(0, 3).entries()) {
    const mx = x + (car.laneIndex - 1) * frame.w * 0.055 - index * frame.w * 0.012;
    const my = y + h * 0.55 + index * frame.h * 0.005;
    g.fillStyle(carPalette[index % carPalette.length], 0.9);
    g.fillRect(mx - frame.w * 0.018, my - frame.h * 0.012, frame.w * 0.036, frame.h * 0.024);
    g.fillStyle(0xffded8, 0.9);
    g.fillRect(mx - frame.w * 0.014, my + frame.h * 0.004, frame.w * 0.011, frame.h * 0.006);
  }
}

function drawSideMirrorOverlay(g: Phaser.GameObjects.Graphics, frame: ViewFrame, traffic: TrafficVehicle[]): void {
  const x = px(frame, 0.63);
  const y = py(frame, 0.48);
  const w = frame.w * 0.35;
  const h = frame.h * 0.23;
  g.fillStyle(0x0d4f58, 0.92);
  g.fillEllipse(x, y, w, h);
  g.fillStyle(0xbfd9d8, 0.86);
  g.fillEllipse(x, y, w * 0.84, h * 0.72);
  g.lineStyle(frame.w * 0.012, 0x0d5960, 0.96);
  g.strokeEllipse(x, y, w, h);
  g.lineStyle(frame.w * 0.0035, palette.ink, 0.34);
  g.strokeEllipse(x, y, w * 0.92, h * 0.82);

  g.fillStyle(palette.road, 0.9);
  g.beginPath();
  g.moveTo(x - w * 0.22, y - h * 0.05);
  g.lineTo(x + w * 0.25, y - h * 0.12);
  g.lineTo(x + w * 0.38, y + h * 0.22);
  g.lineTo(x - w * 0.32, y + h * 0.24);
  g.closePath();
  g.fillPath();

  for (const [index, car] of traffic.slice(0, 4).entries()) {
    const carX = x - w * 0.18 + index * w * 0.15 + (car.laneIndex - 1) * w * 0.07;
    const carY = y + h * (0.06 + index * 0.035);
    g.fillStyle(carPalette[(index + 1) % carPalette.length], 0.95);
    g.fillRect(carX - w * 0.035, carY - h * 0.035, w * 0.07, h * 0.05);
    g.fillStyle(0xffebe6, 1);
    g.fillRect(carX - w * 0.025, carY + h * 0.002, w * 0.016, h * 0.012);
  }
}

function drawCockpit(g: Phaser.GameObjects.Graphics, frame: ViewFrame, vehicle: VehicleState): void {
  const dashY = py(frame, 0.76);
  const glassTop = py(frame, 0.08);
  const glassBottom = py(frame, 0.78);

  g.fillStyle(0x20384a, 0.96);
  g.beginPath();
  g.moveTo(px(frame, 0), glassTop);
  g.lineTo(px(frame, 0.1), glassBottom);
  g.lineTo(px(frame, 0.135), glassBottom);
  g.lineTo(px(frame, 0.035), glassTop);
  g.closePath();
  g.fillPath();

  g.fillStyle(0x1f2432, 0.94);
  g.beginPath();
  g.moveTo(px(frame, 1), glassTop);
  g.lineTo(px(frame, 0.91), glassBottom);
  g.lineTo(px(frame, 0.87), glassBottom);
  g.lineTo(px(frame, 0.965), glassTop);
  g.closePath();
  g.fillPath();

  g.lineStyle(frame.w * 0.006, palette.ink, 0.92);
  drawPolyline(g, [
    [px(frame, 0.02), glassTop],
    [px(frame, 0.12), glassBottom],
    [px(frame, 0.5), glassBottom - frame.h * 0.02],
    [px(frame, 0.88), glassBottom],
    [px(frame, 0.98), glassTop]
  ]);

  g.fillStyle(palette.dashboard, 1);
  g.beginPath();
  g.moveTo(px(frame, 0), dashY);
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20;
    const x = px(frame, t);
    const y = dashY - Math.sin(t * Math.PI) * frame.h * 0.038;
    g.lineTo(x, y);
  }
  g.lineTo(px(frame, 1), py(frame, 1));
  g.lineTo(px(frame, 0), py(frame, 1));
  g.closePath();
  g.fillPath();

  const wheelX = px(frame, 0.5) + vehicle.headingDeg * frame.w * 0.002;
  const wheelY = py(frame, 0.93);
  const wheelW = frame.w * 0.36;
  const wheelH = frame.h * 0.24;
  g.fillStyle(palette.wheel, 1);
  g.fillEllipse(wheelX, wheelY, wheelW, wheelH);
  g.fillStyle(palette.dashboard, 1);
  g.fillEllipse(wheelX, wheelY + wheelH * 0.12, wheelW * 0.72, wheelH * 0.68);
  g.lineStyle(frame.w * 0.0065, palette.ink, 0.88);
  g.strokeEllipse(wheelX, wheelY, wheelW, wheelH);

  g.fillStyle(0xe7c88f, 1);
  g.fillCircle(wheelX - wheelW * 0.37, wheelY - wheelH * 0.04, frame.w * 0.022);
  g.fillCircle(wheelX + wheelW * 0.37, wheelY - wheelH * 0.04, frame.w * 0.022);
  g.fillStyle(palette.wheel, 1);
  g.fillEllipse(wheelX, wheelY - wheelH * 0.18, wheelW * 0.64, wheelH * 0.28);

  g.fillStyle(0x20232f, 0.92);
  g.fillRoundedRect(px(frame, 0.035), py(frame, 0.63), frame.w * 0.18, frame.h * 0.085, frame.w * 0.006);
  g.fillRoundedRect(px(frame, 0.79), py(frame, 0.63), frame.w * 0.18, frame.h * 0.085, frame.w * 0.006);
  g.lineStyle(frame.w * 0.003, palette.ink, 0.82);
  g.strokeRoundedRect(px(frame, 0.035), py(frame, 0.63), frame.w * 0.18, frame.h * 0.085, frame.w * 0.006);
  g.strokeRoundedRect(px(frame, 0.79), py(frame, 0.63), frame.w * 0.18, frame.h * 0.085, frame.w * 0.006);
}

export function drawDrivingFrame(args: RenderFrameArgs): void {
  const { graphics: g, width, height, scenario, vehicle, traffic, mirrorCheck } = args;
  const frame = makeFrame(width, height);
  g.clear();

  for (const child of g.scene.children.list) {
    if (child.name === "ephemeral-speed-sign") child.destroy();
  }

  drawHanddrawnBackdrop(g, frame);
  drawRoad(g, frame, scenario, vehicle);
  drawLights(g, frame, vehicle);
  for (const [index, car] of [...traffic].sort((a, b) => b.distanceM - a.distanceM).entries()) {
    drawBoxCar(g, frame, scenario, vehicle, car, index);
  }
  drawSpeedSign(g, frame, scenario);
  drawRearViewMirror(g, frame, traffic);
  drawCockpit(g, frame, vehicle);
  if (mirrorCheck) {
    drawSideMirrorOverlay(g, frame, traffic);
  }
}
