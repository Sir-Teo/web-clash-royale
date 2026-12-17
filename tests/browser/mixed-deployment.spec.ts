import { test, expect } from "@playwright/test";
import native from "../fixtures/native-mixed-deployment-golden.json" with { type: "json" };
import { expectedEffects } from "./native-assets";

for (const archived of [false, true])
test("Goblin Gang keeps one-second readiness with " + (archived ? "archived" : "current") + " visual timing", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/combat.html?scene=deployment" + (archived ? "&rules=90" : ""));
  await expect(page.locator("#status")).toContainText(
    `${expectedEffects} effects`,
    { timeout: 60000 },
  );
  await page.locator("#death-card").selectOption("goblin-gang");
  await page.locator("#spawn").click();
  const units = async () =>
    JSON.parse(
      (await page
        .locator("#destruction")
        .getAttribute("data-deployment-timing"))!,
    ) as {
      id: number;
      team: string;
      card: string;
      age: number;
      deploy: number;
      delay: number;
      native: boolean;
    }[];
  const filters = async () =>
    JSON.parse(
      (await page.locator("#destruction").getAttribute("data-deploy-filter"))!,
    ) as { id: number; frame: number; applied: boolean }[];
  await expect
    .poll(async () => (await units()).length, { timeout: 30000 })
    .toBe(12);
  await expect
    .poll(async () => (await units()).every((u) => u.native))
    .toBe(true);
  const captured = native.cases[0].points;
  for (const team of ["blue", "red"]) {
    const group = (await units()).filter((u) => u.team === team);
    expect(group.map((u) => u.delay)).toEqual(
      archived ? captured.map((p) => p.visualDelayMs / 1000) : [0.1, 0.2, 0.3, 0.4, 0.5, 0],
    );
    expect(group.map((u) => u.card)).toEqual(
      captured.map((p) =>
        p.character === "Goblin" ? "goblins" : "spear-goblins",
      ),
    );
    expect(group.every((u) => u.deploy === 1 && u.age === 0)).toBe(true);
  }
  await page.locator("#step").click();
  await expect
    .poll(async () =>
      (await units()).every((u) => Math.abs(u.age - 0.1) < 1e-8),
    )
    .toBe(true);
  await expect.poll(async () => (await filters()).length).toBe(12);
  const poses = await filters();
  for (const team of ["blue", "red"]) {
    const group = (await units()).filter((u) => u.team === team);
    expect(group.map((u) => poses.find((p) => p.id === u.id)!.frame)).toEqual([
      0, 0, 0, 0, 0, archived ? 4 : 6,
    ]);
    expect(group.every((u) => u.deploy > 0.89 && u.deploy < 0.91)).toBe(true);
  }
  expect(poses.every((p) => p.applied)).toBe(true);
  const held = await units();
  await page.waitForTimeout(350);
  expect(await units()).toEqual(held);
  expect(await filters()).toEqual(poses);
  await page.locator("#arena").screenshot({
    path: info.outputPath("goblin-gang-angular-deployment.png"),
  });
  await page.locator("#second").click();
  await expect
    .poll(async () =>
      (await units()).every((u) => u.age > 1.09 && u.deploy <= 0),
    )
    .toBe(true);
  await expect.poll(async () => (await filters()).length).toBe(0);
  expect((await units()).every((u) => u.native)).toBe(true);
  expect(errors).toEqual([]);
});
