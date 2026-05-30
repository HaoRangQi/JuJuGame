# 项目完整测试报告（2026-05-30）

## 步骤1：理解与分析

### 功能点与业务流程
1. 菜单选择训练模式（沙盘 / 高速 / 城市 / 停车 / 综合）。
2. 驾驶主循环：输入采样 → 车辆动力学 → 交通 AI → 碰撞检测 → 规则判定 → HUD 刷新。
3. 结算页生成：通过/不通过、扣分明细、练习建议。

### 核心领域模型与关键路径
| 模型 | 作用 | 关键文件 |
|---|---|---|
| `DriverInput` / `InputState` | 键盘/手柄输入归一化 | `src/game/input/inputState.ts` |
| `VehicleState` | 速度、横向位置、车道、姿态 | `src/game/sim/vehicle.ts` |
| `TrafficVehicle` / `TrafficImpact` | 交通车行为与碰撞类型 | `src/game/sim/traffic.ts` |
| `TrainingScenario` | 训练模式、限速、目标、交通种子 | `src/game/training/scenarios.ts` |
| `ScoreLedger` / `RuleEvent` | 扣分账本与规则事件 | `src/game/training/ruleEngine.ts` |

### 潜在风险点与复杂逻辑
| 风险 | 等级 | 证据 | 影响 |
|---|---|---|---|
| `innerHTML` 注入面（未来若接入外部数据） | P1 | `DriveScene.updateHud`、`ResultsScene.create`、`createCockpitOverlay` | OWASP A03（XSS）潜在入口 |
| 键盘监听生命周期不完整（无 detach API） | P1 | `attachKeyboardInput` | 场景重建后监听堆叠、状态串扰风险 |
| 全局 `pressedCodes` 为模块级状态 | P1 | `inputState.ts` | 多实例输入隔离性不足 |
| 几何频繁重建 | P1 | `threeDrivingRenderer.animateRoad` | 低端设备抖动/掉帧风险 |
| 规则去重粒度固定 2 秒桶 | P2 | `eventKey` | 短时间不同来源违规可能被合并 |

---

## 步骤2：测试计划制定

### 测试类型覆盖计划
| 类型 | 结论 | 策略 |
|---|---|---|
| 单元测试 | 已覆盖并执行 | 输入、车辆动力、交通、规则、渲染参数 |
| 集成测试 | 已覆盖并执行 | 场景目录 + 规则联动 + HUD 可见性 |
| E2E | 已覆盖并执行 | 菜单进入、驾驶控制、碰撞提示 |
| UI/视觉 | 已部分覆盖 | Canvas 非空 + HUD 文案 + 参考图风格截图 |
| API | N/A | 当前项目无后端 API |
| 安全测试 | 已执行静态与依赖审计 | XSS 面、事件监听、`npm audit` |
| 性能测试 | 已执行静态评估 | 包体、重建频率、渲染负担 |
| 兼容性 | 部分覆盖 | Playwright 仅 Desktop Chromium，移动端为人工核验 |

### 模块测试策略
| 模块 | 策略 |
|---|---|
| 输入层 | 键位映射、手柄轴映射、输入合并优先级 |
| 车辆层 | 加速/制动线性、车道切换、边界碰撞 |
| 交通层 | cut-in 横移、追尾/侧碰判定 |
| 规则层 | 超速、跟车、未打灯、盲区未观察、停车误差 |
| 场景层 | 5 模式参数有效性、限速一致性 |
| UI 层 | 菜单流程、HUD 文案、结算展示 |

---

## 步骤3：详细测试用例（P0 / P1 / P2）

| 用例 ID | 优先级 | 场景 | 输入/步骤 | 预期 |
|---|---|---|---|---|
| TC-001 | P0 | 车辆加速 | 连续 `W` 240 帧 | 速度递增且不超过上限 |
| TC-002 | P0 | 紧急制动 | 高速下 `Space`/`S` | 速度快速下降、无负速 |
| TC-003 | P0 | 变道方向 | 连续 `D` 或 `A` | 车道分别到右/左，边界不误判 |
| TC-004 | P0 | 追尾碰撞 | 逼近慢车不制动 | 触发 `rear-end/collision` |
| TC-005 | P0 | 规则扣分 | 超速+跟车近+未打灯 | 分数扣减、事件落账 |
| TC-006 | P0 | 严重违规 | `collision`/`boundary` | 立即失败，分数归零 |
| TC-007 | P1 | 盲区检查 | 变道未按 `C` | 触发 `blind-spot-unchecked` |
| TC-008 | P1 | 停车训练 | 低速停车角度偏差大 | 触发 `parking-position-error` |
| TC-009 | P1 | E2E 菜单流 | 进入各模式 | 场景可启动、HUD/Canvas 可见 |
| TC-010 | P1 | E2E 碰撞提示 | 高速直冲前车 | 出现教练警示或失败提示 |
| TC-011 | P2 | 安全输入面 | 外部数据注入 HUD/结果文本 | 不执行脚本（当前需整改） |
| TC-012 | P2 | 兼容性 | 移动视口 | 画面不空白、无文字重叠 |

---

## 步骤4：可执行测试代码

### 已落地测试文件
- `tests/input/inputState.test.ts`
- `tests/sim/vehicle.test.ts`
- `tests/sim/traffic.test.ts`
- `tests/training/rules.test.ts`
- `tests/scenes/scenarioCatalog.test.ts`
- `tests/render/threeDrivingRenderer.test.ts`
- `tests/e2e/game.spec.ts`

说明：项目无后端接口，因此 `PyTest/Postman` 暂不适用。

---

## 步骤5：代码审查与静态测试

### 发现（按严重度）
1. P1：`innerHTML` 动态拼接存在潜在 XSS 面。  
2. P1：输入监听无解绑接口，场景重启时可能累计监听。  
3. P1：渲染器文件过大且几何频繁重建，存在性能退化风险。  
4. P2：规则去重按 2 秒时间桶，可能吞掉高频独立事件。  
5. P2：E2E 仅覆盖 Desktop Chromium，移动与多浏览器自动化不足。  

### 安全与依赖审计
- `npm audit --audit-level=high`：`0 vulnerabilities`。

---

## 步骤6：测试执行模拟

### 自动执行结果（实测）
- `npm test`：`6` 个测试文件、`24` 条断言全部通过。  
- `npm run build`：构建通过；`index-*.js` 约 `2.05 MB`，存在 chunk 体积告警。  
- `npm run e2e`：`2` 条 E2E 用例通过。  
- `npm audit --audit-level=high`：`0 vulnerabilities`。  

### 手动执行模拟
1. 持续 `W` 并逼近前车不刹车：预期出现“跟车过近/立即制动/训练失败”。  
2. 变道不打灯且不按 `C`：预期落账 `lane-change-no-signal` 与 `blind-spot-unchecked`。  
3. 停车场低速停车且角度偏差大：预期触发 `parking-position-error`。  

---

## 整体测试报告总结

项目在“可运行、可构建、可自动化验证”层面达标。核心链路（输入→动力→交通→规则→UI）已有覆盖并通过验证。  
当前版本可以持续迭代，但安全渲染、输入生命周期、渲染性能和兼容性广度仍是主要工程风险。

## 高优先级风险清单

1. `innerHTML` 注入面未封口（P1）。
2. 输入监听缺少统一解绑机制（P1）。
3. 渲染器重建频率高 + 单文件过大（P1）。
4. E2E 覆盖面偏窄（仅 Desktop Chromium）（P2）。

## 建议改进点

1. 把 HUD/结果页 `innerHTML` 改为 `textContent + DOM 节点拼装`，补 XSS 回归测试。
2. 为 `attachKeyboardInput` 增加 `detach()`，补“重复进出场景监听不增长”测试。
3. 道路几何由频繁重建改为复用策略，增加 FPS 基准用例。
4. 增加移动端与 Firefox/WebKit 的 E2E smoke，覆盖结算页和镜子视图。

