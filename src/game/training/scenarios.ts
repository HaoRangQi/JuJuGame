import type { TrainingScenario } from "./types";

export const sandboxScenario: TrainingScenario = {
  id: "sandbox",
  title: "沙盘自由开车",
  kind: "sandbox",
  description: "没有考试倒计时，随便开、变道、跟车、看镜，练熟第一视角车感。",
  speedLimitKph: 150,
  laneCount: 3,
  durationSeconds: 9_999,
  passScore: 0,
  objectives: ["自由控制速度", "练习车道保持", "观察后视镜和侧方来车", "熟悉跟车距离和刹车手感"],
  hazards: ["free-traffic", "mirror-practice", "lane-feel"],
  trafficSeeds: [
    { id: "sand-blue", laneIndex: 0, distanceM: 88, speedKph: 78, behavior: "steady" },
    { id: "sand-green", laneIndex: 1, distanceM: 62, speedKph: 72, behavior: "steady" },
    { id: "sand-purple", laneIndex: 2, distanceM: 34, speedKph: 85, behavior: "cut-in" },
    { id: "sand-van", laneIndex: 2, distanceM: 118, speedKph: 82, behavior: "steady" },
    { id: "sand-red", laneIndex: 1, distanceM: 145, speedKph: 76, behavior: "braking" }
  ]
};

export const highwayScenario: TrainingScenario = {
  id: "highway",
  title: "高速防御驾驶",
  kind: "highway",
  description: "在黄昏高速车流中练习限速、跟车距离、变道观察和急刹反应。",
  speedLimitKph: 150,
  laneCount: 3,
  durationSeconds: 75,
  passScore: 90,
  objectives: ["保持 150 km/h 以下", "跟车距离不少于 50 米", "变道前打灯并观察后视镜", "避让加塞车辆"],
  hazards: ["cut-in", "sudden-brake", "close-following"],
  trafficSeeds: [
    { id: "green-lead", laneIndex: 1, distanceM: 95, speedKph: 82, behavior: "steady" },
    { id: "red-brake", laneIndex: 1, distanceM: 46, speedKph: 42, behavior: "braking" },
    { id: "purple-cut", laneIndex: 2, distanceM: 62, speedKph: 92, behavior: "cut-in" },
    { id: "van-right", laneIndex: 2, distanceM: 4, speedKph: 24, behavior: "steady" },
    { id: "black-far", laneIndex: 0, distanceM: 128, speedKph: 90, behavior: "steady" }
  ]
};

export const cityScenario: TrainingScenario = {
  id: "city",
  title: "城市路考",
  kind: "city",
  description: "练习起步、路口、让行、人行横道、学校路段减速和靠边停车。",
  speedLimitKph: 50,
  laneCount: 2,
  durationSeconds: 80,
  passScore: 90,
  objectives: ["起步前观察并打灯", "路口和人行横道减速", "学校 / 公交站低速通过", "靠边停车不压线"],
  hazards: ["crosswalk", "traffic-light", "bus-stop"],
  trafficSeeds: [
    { id: "taxi", laneIndex: 0, distanceM: 46, speedKph: 36, behavior: "yielding" },
    { id: "bus", laneIndex: 1, distanceM: 82, speedKph: 28, behavior: "steady" },
    { id: "parked-car", laneIndex: 1, distanceM: 118, speedKph: 0, behavior: "parked" }
  ]
};

export const parkingScenario: TrainingScenario = {
  id: "parking",
  title: "停车场地",
  kind: "parking",
  description: "低速练习倒车入库、侧方停车、直角转弯和曲线控制。",
  speedLimitKph: 18,
  laneCount: 2,
  durationSeconds: 70,
  passScore: 90,
  objectives: ["低速进入项目", "观察后视镜", "车身摆正", "停车偏差控制在 0.8 米以内"],
  hazards: ["parking-bay", "cone-line", "right-angle"],
  trafficSeeds: [
    { id: "cone-a", laneIndex: 0, distanceM: 32, speedKph: 0, behavior: "parked" },
    { id: "cone-b", laneIndex: 1, distanceM: 66, speedKph: 0, behavior: "parked" }
  ]
};

export const examScenario: TrainingScenario = {
  id: "exam",
  title: "综合考试",
  kind: "exam",
  description: "串联高速、城市和停车项目，按 100 分制给出通过结果和复盘。",
  speedLimitKph: 80,
  laneCount: 3,
  durationSeconds: 120,
  passScore: 90,
  objectives: ["按限速行驶", "安全变道", "路口让行", "规范靠边停车", "完成倒车入库"],
  hazards: ["cut-in", "traffic-light", "parking-bay", "pedestrian-yield"],
  trafficSeeds: [
    { id: "exam-lead", laneIndex: 1, distanceM: 56, speedKph: 62, behavior: "steady" },
    { id: "exam-cut", laneIndex: 2, distanceM: 78, speedKph: 74, behavior: "cut-in" },
    { id: "exam-brake", laneIndex: 1, distanceM: 112, speedKph: 68, behavior: "braking" },
    { id: "exam-parked", laneIndex: 0, distanceM: 140, speedKph: 0, behavior: "parked" }
  ]
};

export const scenarios = [sandboxScenario, highwayScenario, cityScenario, parkingScenario, examScenario] as const;

export function findScenario(id: string): TrainingScenario {
  return scenarios.find((scenario) => scenario.id === id) ?? highwayScenario;
}
