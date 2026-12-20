import { expect, test } from "@playwright/test";

test("mobile: HQ selection is free and rehearsal changes the saved band once", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your band HQ" }),
  ).toBeVisible();
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("sambaSocial_v2")!));
  const before = await saved();
  for (const place of [
    "Clubhouse",
    "Kit shed",
    "Gig board",
    "Rehearsal hall",
  ]) {
    const building = page.getByRole("button", {
      name: `Select ${place}`,
      exact: true,
    });
    await building.click();
    await expect(building).toHaveAttribute("aria-pressed", "true");
    expect(await saved()).toEqual(before);
  }
  await page.getByRole("button", { name: /^Showmanship/ }).click();
  expect((await saved()).rehearsal).toBe("showmanship");
  await page.getByRole("button", { name: /Run rehearsal/ }).click();
  await expect(
    page.getByRole("button", { name: "Session complete", exact: true }),
  ).toBeDisabled();
  const rehearsed = await saved();
  expect(rehearsed.bank).toBe(before.bank - 80);
  expect(rehearsed.rehearsedWeek).toBe(before.week);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Session complete", exact: true }),
  ).toBeDisabled();
  expect((await saved()).bank).toBe(rehearsed.bank);
});

test("mobile: HQ buildings open the working band and finance screens", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Select Clubhouse", exact: true })
    .click();
  await page.getByRole("button", { name: "Manage band", exact: true }).click();
  await expect(page.locator(".roster-row:not(.roster-header)")).toHaveCount(30);
  await page.getByRole("button", { name: "Clubhouse", exact: true }).click();
  await page
    .getByRole("button", { name: "Select Kit shed", exact: true })
    .click();
  await page.getByRole("button", { name: "Manage funds", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Keep the good times funded." }),
  ).toBeVisible();
});

test("mobile: map controls fit 320px and preserve keyboard selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/");
  for (const place of [
    "Rehearsal hall",
    "Clubhouse",
    "Kit shed",
    "Gig board",
  ]) {
    const building = page.getByRole("button", {
      name: `Select ${place}`,
      exact: true,
    });
    await building.focus();
    await page.keyboard.press("Enter");
    await expect(building).toHaveAttribute("aria-pressed", "true");
    const box = await building.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await expect(page.locator(".band-report .gig-hero")).toHaveCount(0);
  const guide = await page
    .getByRole("button", { name: "Open game guide", exact: true })
    .boundingBox();
  expect(guide!.width).toBeGreaterThanOrEqual(44);
  await page.locator(".band-report > summary").click();
  await expect(page.locator(".band-report .gig-hero")).toBeVisible();
});

test("desktop HQ keeps selected-building commands beside the map", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  const map = await page.locator(".hq-map").boundingBox();
  const panel = await page.locator(".hq-command-panel").boundingBox();
  expect(panel!.x).toBeGreaterThanOrEqual(map!.x + map!.width - 1);
  expect(Math.abs(panel!.y - map!.y)).toBeLessThan(2);
  const run = await page
    .getByRole("button", { name: /Run rehearsal/ })
    .boundingBox();
  expect(run!.y + run!.height).toBeLessThan(1000);
  await page.screenshot({ path: testInfo.outputPath("hq-desktop.png") });
});

test("mobile: reply to the band, book from the diary and take a crowd request", async ({
  page,
}) => {
  await page.goto("/");
  const play = page.getByRole("button", { name: "Finish weekly turn" });
  await expect(play).toBeInViewport();
  await page.getByRole("button", { name: /Take the slot/ }).click();
  await expect(page.locator(".chat-result")).toContainText("+25 fans");
  await page.locator(".booking button").first().click();
  await page.reload();
  await expect(page.locator(".booking button").first()).toHaveText("Booked");
  await expect(page.locator(".chat-result")).toContainText("Take the slot");
  await play.click();
  await page.getByRole("button", { name: /Add Blue flight/ }).click();
  await expect(page.locator(".request")).toContainText("✓ Blue flight");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Play next gig" }).click();
  await expect(page.locator(".request")).toContainText("✓ Blue flight");
});
