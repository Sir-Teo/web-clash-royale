import { test, expect } from "@playwright/test";
import { waitForOpening } from "./battle-ready";
for (const format of ["draft", "picks", "classic"])
  test("deal and play " + format, async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
        }),
      ),
    );
    await page.goto("/");
    await page.locator(".mode-select").click();
    await page.locator("#choose-practice-opponent").click();
    await page.locator('[data-format="' + format + '"]').click();
    const cards = page.locator("[data-pick]");
    await expect(cards).toHaveCount(
      format === "picks" ? 36 : format === "draft" ? 2 : 0,
    );
    for (
      let i = 0;
      i < (format === "picks" ? 8 : format === "draft" ? 4 : 0);
      i++
    )
      await cards.first().click();
    await expect(page.locator(".draft-side img")).toHaveCount(16);
    await expect
      .poll(() =>
        page
          .locator(".draft-side img")
          .evaluateAll((nodes) =>
            nodes.every((n) => (n as HTMLImageElement).naturalWidth > 0),
          ),
      )
      .toBe(true);
    await page.screenshot({ animations:"disabled", path: test.info().outputPath("draft.png") });
    await page.locator("#start-draft").click();
    await waitForOpening(page);
    await expect(page.locator("#hand [data-slot]")).toHaveCount(4);
  });
