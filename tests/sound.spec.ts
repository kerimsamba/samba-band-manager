import { expect, test, type Page } from "@playwright/test";
import type { Engine } from "../src/engine";

/** These use the browser's real audio clock, so there is no ?speed here. */
declare const engine: Engine;
type Inside = { virtual: object | null; ctx: AudioContext };

const start = (page: Page) => page.getByRole("button", { name: "Start the season" });
const call = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });

test("sound that was blocked at first comes back on a later click", async ({ page }) => {
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    Object.assign(window, { blocked: true });
    // A blocked context stays suspended and its promise never settles.
    AudioContext.prototype.resume = function () {
      if (!(window as unknown as { blocked: boolean }).blocked) return resume.call(this);
      void this.suspend();
      return new Promise(() => {});
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Music desk" }).click();
  await page.waitForFunction(() => !!(engine.music as unknown as Inside).virtual);
  await page.getByRole("button", { name: "Close" }).click();
  await page.evaluate(() => Object.assign(window, { blocked: false }));
  await start(page).click();
  await expect(call(page, "Hold it")).toBeVisible();
  const state = await page.evaluate(() => {
    const { virtual, ctx } = engine.music as unknown as Inside;
    return { silent: !!virtual, state: ctx.state };
  });
  expect(state).toEqual({ silent: false, state: "running" });
});

test("a file tried while its slot is still loading is kept", async ({ page }) => {
  await page.goto("/");
  await start(page).waitFor();
  const kept = await page.evaluate(async () => {
    const { music } = engine;
    await music.unlock();
    const mine = { ...(await music.load(1)), level: 5, name: "mine.mp3" };
    // Put it in place before the stand-in for level 5 has had a chance to arrive.
    const loading = music.load(5);
    music.replace(mine);
    await loading;
    return [music.best(5)!.name, (await music.load(5)).name];
  });
  expect(kept).toEqual(["mine.mp3", "mine.mp3"]);
});

test("leaving in the middle of a break takes its claps along", async ({ page }) => {
  await page.addInitScript(() => {
    const live = new Map<AudioBufferSourceNode, number>();
    Object.assign(window, { live });
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
      live.set(this, when);
      return start.call(this, when, ...rest);
    };
    AudioBufferSourceNode.prototype.stop = function (when = 0) {
      live.delete(this);
      return stop.call(this, when);
    };
  });
  await page.goto("/");
  await start(page).click();
  await call(page, "Break").click();
  await page.waitForFunction(() => engine.session?.stage === "playing");
  const waiting = () =>
    page.evaluate(() => {
      const { live } = window as unknown as { live: Map<AudioBufferSourceNode, number> };
      return [...live].filter(([source, when]) => when > source.context.currentTime).length;
    });
  expect(await waiting()).toBeGreaterThan(8);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Leave for the title screen" }).click();
  await expect(page.getByRole("button", { name: "Carry on at gig 1" })).toBeVisible();
  expect(await waiting()).toBe(0);
});

test("pausing again before the sound has come back stays paused", async ({ page }) => {
  await page.goto("/");
  await start(page).click();
  await expect(call(page, "Hold it")).toBeVisible();
  const after = await page.evaluate(async () => {
    engine.pause();
    const back = engine.resume();
    engine.pause();
    await back;
    await new Promise((r) => setTimeout(r, 200));
    return { paused: engine.paused, state: (engine.music as unknown as Inside).ctx.state };
  });
  expect(after).toEqual({ paused: true, state: "suspended" });
});

test("leaving straight after the last beat keeps the result", async ({ page }) => {
  await page.goto("/?speed=1");
  await start(page).click();
  await call(page, "Hold it").click();
  await page.waitForFunction(() => engine.session?.stage === "playing");
  await page.evaluate(() => {
    const clock = (engine.music as unknown as { virtual: { at: number } }).virtual;
    return new Promise<void>((done) => {
      const skip = () => {
        if (engine.session!.stage === "done") return done();
        clock.at += 1;
        requestAnimationFrame(skip);
      };
      skip();
    });
  });
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  // Look straight away: the result screen replaces this menu a moment later.
  const offered = await page.getByRole("dialog").getByRole("button").allTextContents();
  expect(offered).toContain("Back to the street");
  expect(offered).not.toContain("Start this gig again");
  await page.getByRole("button", { name: "Leave for the title screen" }).click();
  await expect(page.getByRole("button", { name: "Carry on at gig 2" })).toBeVisible();
  await page.getByRole("button", { name: "Carry on at gig 2" }).click();
  await expect(page.getByRole("button", { name: "Choose the next gig" })).toBeVisible();
});
