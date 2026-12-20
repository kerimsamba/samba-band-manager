import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";

const url = process.argv[2] || "http://127.0.0.1:5197/";
const browser = await chromium.launch({
  executablePath: existsSync(chromium.executablePath())
    ? undefined
    : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: process.env.PW_SOFTWARE
    ? ["--disable-gpu", "--js-flags=--jitless"]
    : [],
});
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (res) => {
    if (res.status() >= 400)
      errors.push([res.status(), res.url().slice(0, 120)]);
  });
  const tap = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).tap();
  const shot = async (name) => {
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(page.viewportSize().width);
    await page.screenshot({ path: "test-results/mobile-" + name + ".png" });
  };
  const res = await page.goto(url);
  console.log("Page", res.status(), page.url());
  await page.waitForSelector(".bill", { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await shot("home");
  for (const width of [320, 360, 430, 390]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await expect(page.locator(".bill-actions button").first()).toBeInViewport();
    await shot("home-" + width);
  }
  await tap(/Take the slot/);
  await tap(/Run rehearsal/);
  await page.clock.install();
  await tap("Finish weekly turn");
  const choices = page.locator(".decision-card");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await expect
      .poll(() =>
        page.getByRole("dialog").evaluate((e) => e.scrollWidth - e.clientWidth),
      )
      .toBeLessThanOrEqual(1);
    await shot("show-" + width);
    expect((await choices.first().boundingBox()).width).toBeGreaterThan(
      width - 60,
    );
  }
  await tap(/Add Blue flight/);
  await tap(/Bring the party/);
  await tap("Take the stage");
  await page.clock.runFor(16000);
  await tap(/Get them involved/);
  await shot("cue");
  await tap("Cue the band");
  await page.clock.runFor(16000);
  await tap(/Stick the landing/);
  await tap("Bring it home");
  await tap("Skip to result");
  await expect(page.locator(".show-results")).toBeVisible();
  await shot("result");
  await tap("Back to week events");
  await tap("Start next week");
  await page.reload();
  await expect(page.locator(".week-label")).toContainText("WEEK 02");
  await tap("Open manager settings");
  await page.locator(".classic-link").tap();
  await expect(page.locator("#homeSummary")).toBeVisible();
  await shot("classic");
  await page.goto(url);
  await expect(page.locator(".week-label")).toContainText("WEEK 02");
  expect(errors).toEqual([]);
  console.log(
    "Touch play, week 2 reload, classic and return passed",
    await page.locator("script[type=module]").getAttribute("src"),
  );
} finally {
  await browser.close();
}
