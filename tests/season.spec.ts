import { expect, test, type Page } from "@playwright/test";
import type { Engine } from "../src/engine";

declare const engine: Engine;
/** Set SHOTS to a folder outside test-results to keep a picture of every screen. */
const snap = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  const project = test.info().project.name;
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${process.env.SHOTS}/${project}-${name}.png` });
};
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("sambaBandManager_v3") ?? "null"));

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  page.on("console", (m) => {
    if (m.type() === "error") throw new Error(`Console: ${m.text()}`);
  });
});
/** Opens the game with gigs running at many times normal speed. */
async function open(page: Page, speed: number, settings: object = { autoWhistle: true, seen: [] }) {
  await page.addInitScript((s) => {
    if (!localStorage.getItem("sambaBandManager_settings")) localStorage.setItem("sambaBandManager_settings", s);
  }, JSON.stringify(settings));
  await page.goto(`/?speed=${speed}`);
}
const call = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });

/** Plays the gig that is on screen by pressing whichever call paints the most. */
async function playGig(page: Page, shot?: string) {
  await expect(call(page, "Hold it")).toBeVisible();
  if (shot) await snap(page, `${shot}-ready`);
  await call(page, "Push").click();
  let last = -1;
  for (;;) {
    const now = await page.waitForFunction(
      (was) => {
        const s = engine.session;
        if (!s || s.stage === "done") return { over: true, phrase: 99 };
        return s.stage === "playing" && s.live.phrase > was ? { over: false, phrase: s.live.phrase } : null;
      },
      last,
      { polling: 20 },
    );
    const at = (await now.jsonValue())!;
    if (at.over) break;
    last = at.phrase;
    if (shot && last === 2) await snap(page, `${shot}-playing`);
    await page.evaluate(() => {
      const paints = [...document.querySelectorAll<HTMLButtonElement>(".call:not(:disabled)")].map((b) => ({
        b,
        n: Number(/Paints (\d+)/.exec(b.textContent!)![1]),
      }));
      paints.sort((x, y) => y.n - x.n)[0]?.b.click();
    });
  }
  await expect(page.locator(".result h1")).toBeVisible();
}

test("mobile: a whole season, from a wet Tuesday to the Clyde", async ({ page }) => {
  test.setTimeout(100_000);
  await open(page, 26);
  await page.getByRole("button", { name: "Start the season" }).click();
  for (let gig = 1; gig <= 6; gig++) {
    await playGig(page, gig === 1 || gig >= 4 ? `gig${gig}` : undefined);
    expect((await saved(page)).outcomes).toHaveLength(gig);
    if (gig === 6) break;
    await page.getByRole("button", { name: "Back to the hall" }).click();
    // Spend what there is, then see to the visitor.
    for (;;) {
      const before = await page.locator(".money b").first().textContent();
      const offer = page.locator(".price:not(:disabled)").first();
      if (!(await offer.count())) break;
      await offer.click();
      await expect(page.locator(".money b").first()).not.toHaveText(before!);
    }
    const choice = page.locator(".choices button:not(:disabled)").last();
    if (await choice.count()) {
      await choice.click();
      await expect(page.locator(".reply")).toBeVisible();
    }
    if (gig === 3 || gig === 5) await snap(page, `hall${gig}`);
    await page.getByRole("button", { name: /Choose the next gig|Head for the Clyde/ }).click();
    if (gig === 5) await snap(page, "clyde-card");
    await page.locator(".gig-card").last().click();
  }
  await snap(page, "result6");
  await page.getByRole("button", { name: "See how it ended" }).click();
  await expect(page.locator(".album li")).toHaveCount(6);
  await snap(page, "ending");
  await expect(page.getByRole("button", { name: "Play another season" })).toBeInViewport({ ratio: 1 });
  const run = await saved(page);
  expect(run.phase).toBe("over");
  expect(run.players.length).toBeGreaterThan(8);
  await page.getByRole("button", { name: "Play another season" }).click();
  await expect(page.locator(".gig-top h1")).toHaveText("Byres Road");
});

test("mobile: rearranging the band and coming back after a reload", async ({ page }) => {
  await open(page, 40);
  await page.getByRole("button", { name: "Start the season" }).click();
  await playGig(page);
  await page.getByRole("button", { name: "Back to the hall" }).click();
  const spot = (n: number) => page.locator(`[data-slot="${n}"]`);
  await expect(spot(3)).toHaveAccessibleName(/^Empty/);
  const name = (await spot(0).locator("em").textContent())!;
  // Drag from the first place to the empty fourth one.
  await page.waitForTimeout(600);
  const from = (await spot(0).boundingBox())!;
  const to = (await spot(3).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + from.height * 0.6, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height * 0.6, { steps: 6 });
  await expect(page.locator(".ghost")).toContainText("power");
  await page.mouse.up();
  await expect(spot(3)).toHaveAccessibleName(new RegExp(`^${name},`));
  // Then back one place with the keyboard, keeping hold of the same person.
  await spot(3).focus();
  await page.keyboard.press("ArrowUp");
  await expect(spot(7)).toBeFocused();
  await expect(spot(7)).toHaveAccessibleName(new RegExp(`^${name},`));
  await page.keyboard.press("Enter");
  await expect(page.locator(".who h2")).toHaveText(name);
  const before = await saved(page);
  await page.reload();
  await page.getByRole("button", { name: "Carry on at gig 2" }).click();
  await expect(spot(7)).toHaveAccessibleName(new RegExp(`^${name},`));
  expect(await saved(page)).toEqual(before);
});

test("mobile: a lost player can be brought back by tapping them", async ({ page }) => {
  await open(page, 2);
  await page.getByRole("button", { name: "Start the season" }).click();
  await call(page, "Push").click();
  await page.waitForFunction(() => engine.session?.stage === "playing");
  // Make sure somebody wanders, and stays lost long enough to be tapped.
  await page.evaluate(() => {
    const { live } = engine.session!;
    live.drifts = [{ player: live.band.players[2].id, at: 0, until: 32, cued: false }];
  });
  const lost = page.getByRole("button", { name: /has lost the beat/ });
  // Even on a sideways phone the marker stays clear of the top bar.
  const usual = page.viewportSize()!;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  const bar = (await page.locator(".gig-top").boundingBox())!;
  expect((await lost.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  await page.setViewportSize(usual);
  await page.waitForTimeout(400);
  const box = (await lost.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(48);
  expect(box.height).toBeGreaterThanOrEqual(48);
  await page.mouse.click(box.x + box.width / 2, box.y + 30);
  await expect(lost).toHaveCount(0);
  expect(await page.evaluate(() => engine.session!.live.caught)).toBe(1);
});

test("a break lands when Space is pressed on the one", async ({ page }) => {
  await open(page, 1, { autoWhistle: false, seen: [] });
  await page.getByRole("button", { name: "Start the season" }).click();
  await expect(call(page, "Break")).toBeVisible();
  await page.keyboard.press("3");
  // Skip to just before the silence, then do the last two bars for real.
  await page.waitForFunction(() => engine.session?.stage === "playing");
  await page.evaluate(() => {
    const clock = (engine.music as unknown as { virtual: { at: number } }).virtual;
    clock.at += engine.session!.untilTheOne()! - 3;
  });
  await expect(page.getByRole("button", { name: /whistle/i })).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const wait = () => {
          if ((engine.session!.untilTheOne() ?? 0) > 0.01) return requestAnimationFrame(wait);
          dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " " }));
          done();
        };
        wait();
      }),
  );
  await expect(page.locator(".banner")).toContainText(/one|in!/);
  expect(await page.evaluate(() => engine.session!.live.landings[0])).toMatch(/perfect|good/);
});

test("mobile: pausing stops the clock and the gig can be left", async ({ page }) => {
  await open(page, 3);
  await page.getByRole("button", { name: "Start the season" }).click();
  await call(page, "Hold it").click();
  await page.waitForFunction(() => (engine.session?.progress() ?? 0) > 0.2);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("dialog", { name: "Paused" })).toBeVisible();
  const at = await page.evaluate(() => engine.session!.progress());
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => engine.session!.progress())).toBeCloseTo(at, 5);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.waitForFunction((was) => engine.session!.progress() > was + 0.02, at);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Leave for the title screen" }).click();
  await expect(page.getByRole("button", { name: "Carry on at gig 1" })).toBeVisible();
});

test("mobile: nothing spills off the side of the screen", async ({ page }) => {
  await open(page, 40);
  const fits = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("main *, dialog *")]
        .filter((e) => e.offsetParent && !e.closest(".formation, .whistle, .stretches, svg, .lost, .banner, .track"))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 1 && (r.left < -1 || r.right > innerWidth + 1);
        })
        .map((e) => `${e.className || e.tagName}: ${e.textContent?.slice(0, 40)}`),
    );
  await page.getByRole("button", { name: "Music desk" }).click();
  await expect(page.locator(".desk li")).toHaveCount(6);
  expect(await fits()).toEqual([]);
  await snap(page, "desk");
  await page.getByRole("button", { name: "Close" }).click();
  expect(await fits()).toEqual([]);
  await page.getByRole("button", { name: "Start the season" }).click();
  await expect(call(page, "Hold it")).toBeVisible();
  // Sideways phones and upright tablets have layouts of their own.
  const usual = page.viewportSize()!;
  for (const size of [usual, { width: 844, height: 390 }, { width: 820, height: 1180 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(size);
    expect(await fits(), `${size.width} by ${size.height}`).toEqual([]);
    const cut = await page.evaluate(() => [...document.querySelectorAll(".call")].filter((c) => c.scrollWidth > c.clientWidth + 1).length);
    expect(cut, `cut-off calls at ${size.width} by ${size.height}`).toBe(0);
  }
  await page.setViewportSize(usual);
  await playGig(page);
  expect(await fits()).toEqual([]);
  await page.getByRole("button", { name: "Back to the hall" }).click();
  await page.locator('[data-slot="1"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".who")).toBeVisible();
  expect(await fits()).toEqual([]);
  await page.getByRole("button", { name: "Choose the next gig" }).click();
  await expect(page.locator(".gig-card")).toHaveCount(2);
  expect(await fits()).toEqual([]);
});

test("the first game is still there", async ({ request }) => {
  const page = await request.get("/classic/");
  expect(page.ok()).toBe(true);
  expect(await page.text()).toContain("<title>");
});
