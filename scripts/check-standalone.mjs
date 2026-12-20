import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

// No server, no network and no access to the player's actual browser profile.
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
    offline: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (req) => errors.push(req.url().slice(0, 120)));
  const click = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  await page.goto(pathToFileURL("Samba Social.html").href);
  await page.waitForSelector(".bill");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1376, 768, 320, 390]) {
    await page.setViewportSize({ width, height: width > 760 ? 900 : 844 });
    await expect(page.locator(".bill-actions button").first()).toBeInViewport();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await page.screenshot({ path: `test-results/home-${width}.png` });
  }
  await click(/Take the slot/);
  await click(/Run rehearsal/);
  await click("Gigs & calendar");
  await expect(page.locator(".gig-request").first()).toContainText(
    "Blue flight",
  );
  await page.screenshot({ path: "test-results/diary-phone.png" });
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.screenshot({ path: "test-results/diary.png" });
  await click("Clubhouse");
  await page.clock.install();
  await click("Finish weekly turn");
  await click(/Add Blue flight/);
  await page.screenshot({ path: "test-results/stage.png" });
  await click("Take the stage");
  await page.clock.runFor(16000);
  await click(/Get them involved/);
  await click("Cue the band");
  await page.clock.runFor(16000);
  await click("Bring it home");
  await click("Skip to result");
  await expect(page.locator(".show-results")).toBeVisible();
  await page.screenshot({ path: "test-results/encore.png" });
  const save = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("sambaSocial_v2")));
  const result = (await save()).history[0];
  expect(result.setlist).toContain("portela");
  if (result.success) expect(result.highlights[0]).toContain("20 extra fans");
  await click("Back to week events");
  await click("Start next week");
  await page.reload();
  await expect(page.locator(".week-label")).toContainText("WEEK 02");
  expect((await save()).history).toEqual([result]);
  expect(errors).toEqual([]);
  console.log(
    "Offline week, gig and reload passed.",
    result.outcome,
    result.highlights[0],
  );
} finally {
  await browser.close();
}
