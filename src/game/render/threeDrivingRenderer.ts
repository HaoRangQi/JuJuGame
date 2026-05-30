import * as THREE from "three";
import type { TrafficVehicle } from "../sim/traffic";
import type { VehicleState } from "../sim/vehicle";
import type { TrainingScenario } from "../training/types";

export interface ThreeDrivingFrame {
  scenario: TrainingScenario;
  vehicle: VehicleState;
  traffic: TrafficVehicle[];
  mirrorCheck: boolean;
  impactFlash: boolean;
}

const carColors = [0x3e8a37, 0x673f9f, 0xb2352e, 0xb9ad9f, 0x1f62b4, 0x202326];
export const roadToSceneScale = 1.24;
const roadViewDistanceM = 252;
const roadSampleStepM = 5;
const roadWidthScene = 15.35;
const shoulderLineOffsetScene = 7.18;
const guardRailOffsetScene = 8.25;
const streetLightOffsetScene = 9.78;
const laneMarkSpacing = 12.4;
const laneMarkLength = 6.85;
const laneMarkFarM = 236;
const nearestLaneMarkM = 0.75;
const nearestRoadsideM = 3.6;

interface DriverViewTuning {
  fovDeg: number;
  eyeHeightM: number;
  seatBackZ: number;
  seatOffsetX: number;
  pitchDeg: number;
  shakeMax: number;
}

interface MirrorViewTuning {
  widthVw: number;
  centerXPercent: number;
  topPercent: number;
}

export interface TrafficVisualProfile {
  color: number;
  lateralSceneOffset: number;
  scale: number;
  isCroppedEdge: boolean;
}

export interface LaneDashRange {
  startM: number;
  endM: number;
}

const driverView: DriverViewTuning = {
  fovDeg: 40,
  eyeHeightM: 1.5,
  seatBackZ: 8.9,
  seatOffsetX: -0.22,
  pitchDeg: -1.85,
  shakeMax: 0.0016
};

const mirrorView: MirrorViewTuning = {
  widthVw: 52,
  centerXPercent: 63,
  topPercent: 24
};

export function driverViewTuning(): DriverViewTuning {
  return { ...driverView };
}

export function mirrorViewTuning(): MirrorViewTuning {
  return { ...mirrorView };
}

export function trafficVisualProfile(id: string, distanceM: number): TrafficVisualProfile {
  const isRightPressure = id.includes("right");
  if (isRightPressure) {
    return {
      color: 0xb7b0a2,
      lateralSceneOffset: 8.05,
      scale: THREE.MathUtils.clamp(2.0 + (8 - distanceM) * 0.035, 1.82, 2.3),
      isCroppedEdge: true
    };
  }

  return {
    color: id.includes("red") ? 0xb2352e : id.includes("green") ? 0x3e8a37 : id.includes("purple") ? 0x673f9f : 0xb9ad9f,
    lateralSceneOffset: Number.NaN,
    scale: THREE.MathUtils.clamp(0.74 + (76 - distanceM) * 0.0125, 0.56, 1.68),
    isCroppedEdge: false
  };
}

export function visibleLaneDashRanges(distanceM: number, farM = laneMarkFarM): LaneDashRange[] {
  const phase = ((distanceM % laneMarkSpacing) + laneMarkSpacing) % laneMarkSpacing;
  const ranges: LaneDashRange[] = [];
  for (let startM = nearestLaneMarkM - phase; startM < farM; startM += laneMarkSpacing) {
    while (startM < nearestLaneMarkM) startM += laneMarkSpacing;
    ranges.push({
      startM,
      endM: Math.min(startM + laneMarkLength, farM)
    });
  }
  return ranges;
}

export function vehicleLateralToCameraX(lateralPositionM: number): number {
  return lateralPositionM * roadToSceneScale;
}

export function roadCurveCenterX(progressM: number): number {
  return Math.sin(progressM * 0.0062 + 0.8) * 1.95 + Math.sin(progressM * 0.0026 - 0.3) * 0.95;
}

export function roadCurveRelativeX(aheadM: number, vehicleDistanceM: number): number {
  return roadCurveCenterX(vehicleDistanceM + aheadM) - roadCurveCenterX(vehicleDistanceM);
}

export function roadCurveHeadingRad(aheadM: number, vehicleDistanceM: number): number {
  const sampleDistance = 7;
  const next = roadCurveRelativeX(aheadM + sampleDistance, vehicleDistanceM);
  const prev = roadCurveRelativeX(Math.max(0, aheadM - sampleDistance), vehicleDistanceM);
  const span = aheadM < sampleDistance ? sampleDistance : sampleDistance * 2;
  return Math.atan2(next - prev, span);
}

export function roadFeelShakeOffset(speedKph: number, phase: number): number {
  const amplitude = Math.min(0.0016, speedKph * 0.00001);
  return Math.sin(phase * 2.4) * amplitude;
}

export function steeringWheelAngleDeg(vehicleHeadingDeg: number): number {
  return THREE.MathUtils.clamp(vehicleHeadingDeg * 2.7, -42, 42);
}

function roadScenePosition(aheadM: number, vehicleDistanceM: number, lateralOffset = 0): THREE.Vector3 {
  const heading = roadCurveHeadingRad(aheadM, vehicleDistanceM);
  const centerX = roadCurveRelativeX(aheadM, vehicleDistanceM);
  return new THREE.Vector3(
    centerX + lateralOffset * Math.cos(heading),
    0,
    -aheadM + lateralOffset * Math.sin(heading)
  );
}

interface GroundStripOptions {
  vehicleDistanceM: number;
  startM: number;
  endM: number;
  lateralOffset: number;
  width: number;
  y: number;
  sampleStepM?: number;
}

function pushGroundStrip(
  positions: number[],
  uvs: number[],
  indices: number[],
  vertexOffset: number,
  options: GroundStripOptions
): number {
  const sampleStepM = options.sampleStepM ?? roadSampleStepM;
  const sampleCount = Math.max(2, Math.ceil((options.endM - options.startM) / sampleStepM) + 1);
  for (let i = 0; i < sampleCount; i += 1) {
    const t = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    const aheadM = THREE.MathUtils.lerp(options.startM, options.endM, t);
    const left = roadScenePosition(aheadM, options.vehicleDistanceM, options.lateralOffset - options.width / 2);
    const right = roadScenePosition(aheadM, options.vehicleDistanceM, options.lateralOffset + options.width / 2);
    positions.push(left.x, options.y, left.z, right.x, options.y, right.z);
    uvs.push(0, t, 1, t);
  }

  for (let i = 0; i < sampleCount - 1; i += 1) {
    const a = vertexOffset + i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return vertexOffset + sampleCount * 2;
}

function makeGroundStripGeometry(options: GroundStripOptions): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  pushGroundStrip(positions, uvs, indices, 0, options);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeDashedLaneGeometry(vehicleDistanceM: number, lateralOffset: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;
  visibleLaneDashRanges(vehicleDistanceM).forEach((range) => {
    vertexOffset = pushGroundStrip(positions, uvs, indices, vertexOffset, {
      vehicleDistanceM,
      startM: range.startM,
      endM: range.endM,
      lateralOffset,
      width: 0.16,
      y: 0.072,
      sampleStepM: 1.8
    });
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeVerticalRibbonGeometry(
  vehicleDistanceM: number,
  lateralOffset: number,
  y: number,
  height: number,
  startM = nearestRoadsideM,
  endM = roadViewDistanceM
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const sampleCount = Math.max(2, Math.ceil((endM - startM) / roadSampleStepM) + 1);

  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / (sampleCount - 1);
    const aheadM = THREE.MathUtils.lerp(startM, endM, t);
    const point = roadScenePosition(aheadM, vehicleDistanceM, lateralOffset);
    positions.push(point.x, y - height / 2, point.z, point.x, y + height / 2, point.z);
  }

  for (let i = 0; i < sampleCount - 1; i += 1) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function replaceGeometry(mesh: THREE.Mesh, geometry: THREE.BufferGeometry): void {
  mesh.geometry.dispose();
  mesh.geometry = geometry;
}

function mat(color: number, roughness = 0.92): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.02
  });
}

function groundMat(color: number, roughness = 0.94): THREE.MeshStandardMaterial {
  const material = mat(color, roughness);
  material.side = THREE.DoubleSide;
  return material;
}

function outlineBox(width: number, height: number, depth: number, color = 0x141318): THREE.LineSegments {
  const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, linewidth: 2 }));
}

function makeBox(width: number, height: number, depth: number, color: number): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat(color));
  group.add(body);
  group.add(outlineBox(width * 1.01, height * 1.01, depth * 1.01));
  return group;
}

function makeCar(color: number): THREE.Group {
  const car = new THREE.Group();
  const body = makeBox(2.22, 0.86, 3.16, color);
  body.position.y = 0.55;
  car.add(body);

  const cabin = makeBox(1.76, 0.72, 1.54, color);
  cabin.position.set(0, 1.18, -0.16);
  car.add(cabin);

  const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.52), mat(0xb6cbc8));
  rearWindow.position.set(0, 1.27, 0.68);
  rearWindow.rotation.x = -0.04;
  car.add(rearWindow);

  const rearPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.72), mat(color));
  rearPanel.position.set(0, 0.62, 1.59);
  car.add(rearPanel);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.04), mat(0xd8d1c3));
  plate.position.set(0, 0.43, 1.64);
  car.add(plate);

  for (const [x, lightColor] of [
    [-0.68, 0xf22f24],
    [0.68, 0xffc63d]
  ] as const) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.055), mat(lightColor));
    light.position.set(x, 0.58, 1.67);
    car.add(light);
  }

  for (const x of [-0.85, 0.85]) {
    for (const z of [-0.95, 0.9]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.18, 10), mat(0x1e1d1c));
      wheel.position.set(x, 0.22, z);
      wheel.rotation.z = Math.PI / 2;
      car.add(wheel);
    }
  }

  return car;
}

function makeRightEdgeCar(color: number): THREE.Group {
  const car = makeCar(color);
  const sideWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.58), mat(0xc4d2c7));
  sideWindow.position.set(-1.14, 1.18, -0.06);
  sideWindow.rotation.y = Math.PI / 2;
  car.add(sideWindow);

  const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.34), mat(0x253148));
  mirrorStem.position.set(-1.18, 0.92, 1.0);
  car.add(mirrorStem);

  const mirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), mat(0xaec4ca));
  mirrorGlass.scale.set(1.28, 0.72, 1);
  mirrorGlass.position.set(-1.22, 0.94, 1.22);
  mirrorGlass.rotation.y = Math.PI / 2;
  car.add(mirrorGlass);

  const rearContour = outlineBox(2.34, 1.03, 0.08, 0xf4ebdb);
  rearContour.position.set(0, 0.64, 1.72);
  car.add(rearContour);
  return car;
}

function makeStreetLight(side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.7, 8), mat(0x75615e));
  pole.position.y = 2.35;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.04), mat(0x75615e));
  arm.position.set(-side * 0.56, 4.68, 0);
  group.add(arm);

  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 6), mat(0xf6d66b));
  lamp.scale.set(1.82, 0.3, 0.52);
  lamp.position.set(-side * 1.14, 4.65, 0);
  group.add(lamp);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.25),
    new THREE.MeshBasicMaterial({ color: 0xffe583, transparent: true, opacity: 0.44, depthWrite: false })
  );
  glow.position.set(-side * 1.14, 4.65, 0.02);
  group.add(glow);

  return group;
}

function makeMountain(points: Array<[number, number]>, color: number): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-85, -4);
  points.forEach(([x, y]) => shape.lineTo(x, y));
  shape.lineTo(85, -4);
  shape.closePath();
  return new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color }));
}

function makeSpeedLimitSign(): THREE.Group {
  const sign = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.7, 8), mat(0xa59ea0));
  post.position.y = 0.85;
  sign.add(post);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 32),
    new THREE.MeshBasicMaterial({ color: 0xf6f1e3, side: THREE.DoubleSide })
  );
  disc.position.set(0, 1.75, 0);
  sign.add(disc);

  const redRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.42, 32),
    new THREE.MeshBasicMaterial({ color: 0xc7443d, side: THREE.DoubleSide })
  );
  redRing.position.set(0, 1.752, 0.002);
  sign.add(redRing);

  const numberBars = [
    [-0.15, 1.76, 0.035, 0.22],
    [0.02, 1.76, 0.035, 0.22],
    [0.19, 1.76, 0.035, 0.22],
    [0.105, 1.84, 0.18, 0.03],
    [0.105, 1.68, 0.18, 0.03]
  ] as const;
  numberBars.forEach(([x, y, width, height]) => {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: 0x5a4b4a }));
    bar.position.set(x, y, 0.006);
    sign.add(bar);
  });

  return sign;
}

export class ThreeDrivingRenderer {
  private readonly root: HTMLDivElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly cockpitOverlay: HTMLDivElement;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(driverView.fovDeg, 16 / 9, 0.1, 450);
  private readonly cars = new Map<string, THREE.Group>();
  private readonly laneMarkMeshes: THREE.Mesh[] = [];
  private readonly shoulderLineMeshes: THREE.Mesh[] = [];
  private readonly shoulderSurfaceMeshes: THREE.Mesh[] = [];
  private readonly vergeSurfaceMeshes: THREE.Mesh[] = [];
  private readonly railBarMeshes: THREE.Mesh[] = [];
  private readonly railPosts: Array<{ mesh: THREE.Mesh; side: -1 | 1; index: number }> = [];
  private readonly streetLights: Array<{ group: THREE.Group; side: -1 | 1; index: number }> = [];
  private readonly speedSigns: Array<{ group: THREE.Group; side: -1 | 1; index: number }> = [];
  private readonly sideMirror: THREE.Group;
  private readonly asphaltMaterial: THREE.MeshStandardMaterial;
  private readonly lineMaterial = groundMat(0xf8f1d5);
  private readonly shoulderMaterial = groundMat(0x797062);
  private readonly vergeMaterial = groundMat(0x2f641d);
  private readonly railMaterial = mat(0xb8afb3);
  private roadSurface!: THREE.Mesh;
  private readonly resizeObserver: ResizeObserver;
  private frameWidth = 1;
  private frameHeight = 1;
  private lastDistanceM = 0;
  private lastRoadBuildDistanceM = Number.NaN;
  private shakePhase = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "three-drive-root";
    parent.appendChild(this.root);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xaac4c4, 1);
    this.renderer.domElement.dataset.testid = "three-drive-canvas";
    this.root.appendChild(this.renderer.domElement);
    this.cockpitOverlay = this.createCockpitOverlay();
    this.root.appendChild(this.cockpitOverlay);

    this.scene.fog = new THREE.Fog(0xc9b8ae, 118, 286);
    this.camera.position.set(driverView.seatOffsetX, driverView.eyeHeightM, driverView.seatBackZ);
    this.camera.rotation.x = THREE.MathUtils.degToRad(driverView.pitchDeg);
    this.asphaltMaterial = this.makeAsphaltMaterial();

    this.sideMirror = this.createSideMirror();
    this.buildWorld();
    this.scene.add(this.sideMirror);
    this.sideMirror.visible = false;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.root);
    this.resize();
  }

  update(frame: ThreeDrivingFrame): void {
    const speedDelta = frame.vehicle.distanceM - this.lastDistanceM;
    this.lastDistanceM = frame.vehicle.distanceM;
    this.shakePhase += Math.max(0.02, frame.vehicle.speedKph / 120) * 0.035;
    const roadCentering = vehicleLateralToCameraX(frame.vehicle.lateralPositionM);
    const normalShake = roadFeelShakeOffset(frame.vehicle.speedKph, this.shakePhase);
    const impactShake = frame.impactFlash ? Math.sin(this.shakePhase * 16) * 0.022 : 0;
    const roadYaw = roadCurveHeadingRad(54, frame.vehicle.distanceM);
    this.camera.position.x = driverView.seatOffsetX + roadCentering + normalShake + impactShake;
    this.camera.position.y =
      driverView.eyeHeightM + Math.sin(this.shakePhase * 1.8) * Math.min(0.0014, frame.vehicle.speedKph * 0.000007);
    this.camera.position.z = driverView.seatBackZ;
    this.camera.rotation.z = THREE.MathUtils.degToRad(
      -frame.vehicle.headingDeg * 0.035 + (frame.impactFlash ? Math.sin(this.shakePhase * 18) * 0.26 : 0)
    );
    this.camera.rotation.y =
      roadYaw * 0.56 + THREE.MathUtils.degToRad(-frame.vehicle.headingDeg * 0.038 + frame.vehicle.lateralOffset * 0.032);
    this.camera.rotation.x =
      THREE.MathUtils.degToRad(driverView.pitchDeg) - THREE.MathUtils.clamp(frame.vehicle.speedKph / 22000, 0, 0.0055);
    this.cockpitOverlay.style.setProperty("--steering-angle", `${steeringWheelAngleDeg(frame.vehicle.headingDeg)}deg`);

    this.updateCars(frame);
    this.animateRoad(frame.vehicle.distanceM, speedDelta);
    this.sideMirror.visible = frame.mirrorCheck;
    this.cockpitOverlay.classList.toggle("mirror-active", frame.mirrorCheck);
    this.cockpitOverlay.classList.toggle("impact-flash", frame.impactFlash);
    this.renderer.render(this.scene, this.camera);
  }

  destroy(): void {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
    this.root.remove();
  }

  private resize(): void {
    const rect = this.root.getBoundingClientRect();
    this.frameWidth = Math.max(1, rect.width);
    this.frameHeight = Math.max(1, rect.height);
    this.renderer.setSize(this.frameWidth, this.frameHeight, false);
    this.camera.aspect = this.frameWidth / this.frameHeight;
    this.camera.updateProjectionMatrix();
  }

  private buildWorld(): void {
    const ambient = new THREE.HemisphereLight(0xb9d2d2, 0x5f5a50, 2.8);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffe4a4, 2.95);
    sun.position.set(-9, 18, 8);
    this.scene.add(sun);

    const sky = new THREE.Mesh(new THREE.PlaneGeometry(270, 102), this.makeSkyMaterial());
    sky.position.set(0, 23, -134);
    this.scene.add(sky);

    const mountainBack = makeMountain(
      [
        [-85, -3],
        [-65, 8],
        [-48, 1],
        [-28, 12],
        [-8, 0],
        [12, 11],
        [31, 2],
        [50, 9],
        [70, 0],
        [85, 7]
      ],
      0x5b833c
    );
    mountainBack.position.set(0, 4.3, -138);
    this.scene.add(mountainBack);

    const mountainFront = makeMountain(
      [
        [-85, -4],
        [-70, 4],
        [-52, 8],
        [-35, 1],
        [-12, 5],
        [8, -1],
        [25, 8],
        [43, 2],
        [62, 6],
        [85, 0]
      ],
      0x2d671b
    );
    mountainFront.position.set(0, 2.3, -112);
    this.scene.add(mountainFront);

    this.roadSurface = new THREE.Mesh(
      makeGroundStripGeometry({
        vehicleDistanceM: 0,
        startM: -34,
        endM: roadViewDistanceM,
        lateralOffset: 0,
        width: roadWidthScene,
        y: 0
      }),
      this.asphaltMaterial
    );
    this.scene.add(this.roadSurface);

    for (const side of [-1, 1] as const) {
      const shoulderSurface = new THREE.Mesh(
        makeGroundStripGeometry({
          vehicleDistanceM: 0,
          startM: -34,
          endM: roadViewDistanceM,
          lateralOffset: side * 8.55,
          width: 1.1,
          y: -0.006
        }),
        this.shoulderMaterial
      );
      this.shoulderSurfaceMeshes.push(shoulderSurface);
      this.scene.add(shoulderSurface);

      const verge = new THREE.Mesh(
        makeGroundStripGeometry({
          vehicleDistanceM: 0,
          startM: -34,
          endM: roadViewDistanceM,
          lateralOffset: side * 15.2,
          width: 12.3,
          y: -0.03
        }),
        this.vergeMaterial
      );
      this.vergeSurfaceMeshes.push(verge);
      this.scene.add(verge);

      const shoulderLine = new THREE.Mesh(
        makeGroundStripGeometry({
          vehicleDistanceM: 0,
          startM: -26,
          endM: roadViewDistanceM,
          lateralOffset: side * shoulderLineOffsetScene,
          width: 0.16,
          y: 0.075,
          sampleStepM: 2.5
        }),
        this.lineMaterial
      );
      this.shoulderLineMeshes.push(shoulderLine);
      this.scene.add(shoulderLine);

      for (const y of [0.58, 0.88]) {
        const railBar = new THREE.Mesh(
          makeVerticalRibbonGeometry(0, side * guardRailOffsetScene, y, 0.07),
          this.railMaterial
        );
        this.railBarMeshes.push(railBar);
        this.scene.add(railBar);
      }

      for (let i = 0; i < 34; i += 1) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.08), this.railMaterial);
        this.railPosts.push({ mesh: post, side, index: i });
        this.scene.add(post);
      }
    }

    for (const laneOffset of [-2.32, 2.32]) {
      const laneMesh = new THREE.Mesh(makeDashedLaneGeometry(0, laneOffset), this.lineMaterial);
      this.laneMarkMeshes.push(laneMesh);
      this.scene.add(laneMesh);
    }

    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 22; i += 1) {
        const light = makeStreetLight(side);
        this.streetLights.push({ group: light, side, index: i });
        this.scene.add(light);
      }
    }

    for (let i = 0; i < 4; i += 1) {
      const sign = makeSpeedLimitSign();
      this.speedSigns.push({ group: sign, side: 1, index: i });
      this.scene.add(sign);
    }
  }

  private createCockpitOverlay(): HTMLDivElement {
    const overlay = document.createElement("div");
    overlay.className = "cockpit-overlay";
    overlay.innerHTML = `
      <div class="windshield left-a"></div>
      <div class="windshield right-a"></div>
      <div class="windshield top-frame">
        <span class="roof-panel"></span>
      </div>
      <div class="windshield bottom-seal"></div>
      <div class="door-panel">
        <span class="door-trim"></span>
        <span class="door-handle"></span>
      </div>
      <div class="dash-panel"></div>
      <div class="steering-wheel"></div>
      <div class="hand left-hand"></div>
      <div class="hand right-hand"></div>
      <div class="side-mirror-2d">
        <div class="mirror-sky"></div>
        <div class="mirror-hills mirror-hills-back"></div>
        <div class="mirror-hills mirror-hills-front"></div>
        <div class="mirror-road"></div>
        <span class="mirror-lane lane-a"></span>
        <span class="mirror-lane lane-b"></span>
        <span class="mirror-rail rail-a"></span>
        <span class="mirror-rail rail-b"></span>
        <span class="mirror-light light-a"></span>
        <span class="mirror-light light-b"></span>
        <span class="mirror-car car-a"></span>
        <span class="mirror-car car-b"></span>
        <span class="mirror-car car-c"></span>
      </div>
      <div class="impact-vignette"></div>
    `;
    return overlay;
  }

  private createSideMirror(): THREE.Group {
    const mirror = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.16, 12, 72), mat(0x0d5960));
    ring.scale.y = 0.45;
    ring.position.set(2.2, 1.2, -5.6);
    mirror.add(ring);

    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(2.04, 48),
      new THREE.MeshBasicMaterial({ color: 0xbfd9d8, transparent: true, opacity: 0.82 })
    );
    glass.scale.y = 0.45;
    glass.position.set(2.2, 1.2, -5.62);
    mirror.add(glass);

    for (let i = 0; i < 4; i += 1) {
      const car = makeCar(carColors[(i + 1) % carColors.length]);
      car.scale.setScalar(0.18 - i * 0.018);
      car.position.set(1.45 + i * 0.5, 1.1 - i * 0.03, -5.95 - i * 0.03);
      car.rotation.y = Math.PI;
      mirror.add(car);
    }
    return mirror;
  }

  private updateCars(frame: ThreeDrivingFrame): void {
    const live = new Set<string>();
    frame.traffic.forEach((trafficVehicle, index) => {
      live.add(trafficVehicle.id);
      let car = this.cars.get(trafficVehicle.id);
      const profile = trafficVisualProfile(trafficVehicle.id, trafficVehicle.distanceM);
      const isRightPressure = profile.isCroppedEdge && frame.scenario.kind !== "parking";
      if (!car) {
        car = isRightPressure
          ? makeRightEdgeCar(profile.color)
          : makeCar(index === 0 && frame.scenario.kind !== "parking" ? profile.color : profile.color || carColors[index % carColors.length]);
        this.cars.set(trafficVehicle.id, car);
        this.scene.add(car);
      }

      const laneCenter = trafficVehicle.lateralPositionM * roadToSceneScale;
      const ahead = isRightPressure ? 7.6 + Math.sin(frame.vehicle.distanceM * 0.04) * 0.55 : Math.max(8.8, trafficVehicle.distanceM * 0.77 + 2);
      const roadPosition = roadScenePosition(ahead, frame.vehicle.distanceM, isRightPressure ? profile.lateralSceneOffset : laneCenter);
      const nearScale = isRightPressure ? profile.scale : profile.scale;
      car.position.copy(roadPosition);
      car.scale.set(nearScale, isRightPressure ? nearScale * 0.86 : nearScale, nearScale);
      car.rotation.y = roadCurveHeadingRad(ahead, frame.vehicle.distanceM) + (isRightPressure ? THREE.MathUtils.degToRad(-3) : 0);
    });

    for (const [id, car] of this.cars.entries()) {
      if (!live.has(id)) {
        this.scene.remove(car);
        this.cars.delete(id);
      }
    }
  }

  private animateRoad(distanceM: number, speedDelta: number): void {
    if (Number.isFinite(this.lastRoadBuildDistanceM) && Math.abs(distanceM - this.lastRoadBuildDistanceM) < 0.12) {
      this.asphaltMaterial.map!.offset.y += THREE.MathUtils.clamp(speedDelta * 0.03, 0, 0.04);
      return;
    }
    this.lastRoadBuildDistanceM = distanceM;

    replaceGeometry(
      this.roadSurface,
      makeGroundStripGeometry({
        vehicleDistanceM: distanceM,
        startM: -34,
        endM: roadViewDistanceM,
        lateralOffset: 0,
        width: roadWidthScene,
        y: 0
      })
    );

    this.shoulderSurfaceMeshes.forEach((mesh, index) => {
      const side = index === 0 ? -1 : 1;
      replaceGeometry(
        mesh,
        makeGroundStripGeometry({
          vehicleDistanceM: distanceM,
          startM: -34,
          endM: roadViewDistanceM,
          lateralOffset: side * 8.55,
          width: 1.1,
          y: -0.006
        })
      );
    });

    this.vergeSurfaceMeshes.forEach((mesh, index) => {
      const side = index === 0 ? -1 : 1;
      replaceGeometry(
        mesh,
        makeGroundStripGeometry({
          vehicleDistanceM: distanceM,
          startM: -34,
          endM: roadViewDistanceM,
          lateralOffset: side * 15.2,
          width: 12.3,
          y: -0.03
        })
      );
    });

    this.shoulderLineMeshes.forEach((mesh, index) => {
      const side = index === 0 ? -1 : 1;
      replaceGeometry(
        mesh,
        makeGroundStripGeometry({
          vehicleDistanceM: distanceM,
          startM: -26,
          endM: roadViewDistanceM,
          lateralOffset: side * shoulderLineOffsetScene,
          width: 0.16,
          y: 0.075,
          sampleStepM: 2.5
        })
      );
    });

    this.laneMarkMeshes.forEach((mesh, index) => {
      replaceGeometry(mesh, makeDashedLaneGeometry(distanceM, index === 0 ? -2.32 : 2.32));
    });

    this.railBarMeshes.forEach((mesh, index) => {
      const side = index < 2 ? -1 : 1;
      const y = index % 2 === 0 ? 0.58 : 0.88;
      replaceGeometry(mesh, makeVerticalRibbonGeometry(distanceM, side * guardRailOffsetScene, y, 0.07));
    });

    this.railPosts.forEach((item) => {
      let ahead = item.index * 7.3 + nearestRoadsideM - (distanceM % 7.3);
      if (ahead < nearestRoadsideM) ahead += 34 * 7.3;
      const position = roadScenePosition(ahead, distanceM, item.side * guardRailOffsetScene);
      item.mesh.position.set(position.x, 0.42, position.z);
      item.mesh.rotation.y = roadCurveHeadingRad(ahead, distanceM);
    });

    this.streetLights.forEach((item) => {
      let ahead = item.index * 18 + nearestRoadsideM + 5 - (distanceM % 18);
      if (ahead < nearestRoadsideM) ahead += 22 * 18;
      const position = roadScenePosition(ahead, distanceM, item.side * streetLightOffsetScene);
      item.group.position.copy(position);
      item.group.rotation.y = roadCurveHeadingRad(ahead, distanceM);
    });

    this.speedSigns.forEach((item) => {
      let ahead = item.index * 78 + 44 - (distanceM % 78);
      if (ahead < 28) ahead += 4 * 78;
      const position = roadScenePosition(ahead, distanceM, item.side * 9.35);
      item.group.position.copy(position);
      item.group.rotation.y = roadCurveHeadingRad(ahead, distanceM);
    });
    this.asphaltMaterial.map!.offset.y += THREE.MathUtils.clamp(speedDelta * 0.03, 0, 0.04);
  }

  private makeAsphaltMaterial(): THREE.MeshStandardMaterial {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#5a5548";
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 360; i += 1) {
      const shade = 64 + Math.floor(Math.random() * 42);
      context.fillStyle = `rgba(${shade}, ${shade - 4}, ${shade - 14}, ${0.08 + Math.random() * 0.08})`;
      context.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 3);
    }
    for (let y = 0; y < 256; y += 28) {
      context.strokeStyle = "rgba(28, 27, 24, 0.08)";
      context.beginPath();
      context.moveTo(0, y + Math.random() * 4);
      context.lineTo(256, y + Math.random() * 4);
      context.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2.0, 20);
    return new THREE.MeshStandardMaterial({
      color: 0x615b4d,
      roughness: 0.98,
      metalness: 0,
      map: texture,
      side: THREE.DoubleSide
    });
  }

  private makeSkyMaterial(): THREE.MeshBasicMaterial {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 256;
    const context = canvas.getContext("2d")!;
    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "#bfd4d0");
    gradient.addColorStop(0.48, "#c8c3b7");
    gradient.addColorStop(1, "#dfb8a5");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    return new THREE.MeshBasicMaterial({ map: texture });
  }
}
