import { expect, test } from "@playwright/test";

test("menu opens all four training modes and starts a rendered drive", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("开车练习场")).toBeVisible();
  await expect(page.getByRole("button", { name: "沙盘自由开车 没有考试倒计时，随便开、变道、跟车、看镜，练熟第一视角车感。" })).toBeVisible();
  await expect(page.getByRole("button", { name: "高速防御驾驶 在黄昏高速车流中练习限速、跟车距离、变道观察和急刹反应。" })).toBeVisible();
  await expect(page.getByRole("button", { name: "城市路考 练习起步、路口、让行、人行横道、学校路段减速和靠边停车。" })).toBeVisible();
  await expect(page.getByRole("button", { name: "停车场地 低速练习倒车入库、侧方停车、直角转弯和曲线控制。" })).toBeVisible();
  await expect(page.getByRole("button", { name: "综合考试 串联高速、城市和停车项目，按 100 分制给出通过结果和复盘。" })).toBeVisible();

  await page.getByRole("button", { name: "沙盘自由开车 没有考试倒计时，随便开、变道、跟车、看镜，练熟第一视角车感。" }).click();
  await expect(page.getByText("模式  自由开车")).toBeVisible();
  await page.keyboard.press("KeyR");
  await page.waitForTimeout(300);
  await page.goto("/");

  await page.getByText("高速防御驾驶").click();

  await expect(page.getByText("速度")).toBeVisible();
  await expect(page.getByText("当前目标")).toBeVisible();
  await expect(page.getByTestId("three-drive-canvas")).toBeVisible();

  await page.keyboard.down("KeyW");
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(700);
  await page.keyboard.up("KeyD");
  await page.keyboard.up("KeyW");

  await expect(page.getByText(/分数/)).toBeVisible();
});

test("collision feedback appears when the driver drives into traffic", async ({ page }) => {
  await page.goto("/");
  await page.getByText("高速防御驾驶").click();

  await page.keyboard.down("KeyW");
  await page.waitForTimeout(6400);
  await page.keyboard.up("KeyW");

  await expect(page.getByText(/拉开跟车距离|跟车距离过近|立即制动|训练失败|需要继续练习/)).toBeVisible();
});
