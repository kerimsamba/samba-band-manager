import { expect, test } from "@playwright/test";
import type { useGigAudio } from "../src/components/useGigAudio";

type GigAudioOptions = Parameters<typeof useGigAudio>[0];
type AudioHarnessWindow = typeof window & {
  gigAudioResult: ReturnType<typeof useGigAudio>;
  gigAudioMetrics: { starts: number[][]; stops: number; closes: number };
  gigAudioHarness: {
    render: (patch: Partial<GigAudioOptions>) => void;
    getPlaybackOffset: () => number;
    unmount: () => void;
  };
};

// An eight-second quiet test tone, served from memory. No music assets or
// external services are needed to exercise actual browser audio decoding.
function createTestWav(): Buffer {
  const sampleRate = 8000;
  const sampleCount = sampleRate * 8;
  const wav = Buffer.alloc(44 + sampleCount * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + sampleCount * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(sampleCount * 2, 40);
  for (let i = 0; i < sampleCount; i += 1)
    wav.writeInt16LE(
      Math.sin((i / sampleRate) * 440 * Math.PI * 2) * 1200,
      44 + i * 2,
    );
  return wav;
}

test("gig audio follows the clock and cleans up one-shot audience feedback", async ({
  page,
}) => {
  test.setTimeout(15_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/gig-test-valid.wav", (route) =>
    route.fulfill({ contentType: "audio/wav", body: createTestWav() }),
  );
  await page.route("**/gig-test-missing.wav", (route) =>
    route.fulfill({ status: 404, body: "missing" }),
  );
  await page.goto("/");

  // The dev server exposes the production hook. Mount it only inside this
  // disposable browser page; production UI does not need a test-only route.
  await page.evaluate(async () => {
    const audioWindow = window as AudioHarnessWindow;
    const reactPath = "/node_modules/.vite/deps/react.js";
    const domPath = "/node_modules/.vite/deps/react-dom_client.js";
    const hookPath = "/src/components/useGigAudio.ts";
    const reactModule = await import(reactPath);
    const React = reactModule.default ?? reactModule;
    const domModule = await import(domPath);
    const { createRoot } = domModule.default ?? domModule;
    const { useGigAudio, AUDIENCE_AUDIO } = await import(hookPath);
    AUDIENCE_AUDIO.clapping = null;
    AUDIENCE_AUDIO.cheering = null;
    audioWindow.gigAudioMetrics = { starts: [], stops: 0, closes: 0 };
    let clipClock: {
      context: AudioContext;
      startedAt: number;
      offset: number;
    } | null = null;
    const originalCreateSource = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function (this: AudioContext) {
      const context = this;
      const source = originalCreateSource.call(context);
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);
      source.start = (...args) => {
        audioWindow.gigAudioMetrics.starts.push(
          args.map((value) => value ?? 0),
        );
        if ((args[2] ?? 0) > 1)
          clipClock = {
            context,
            startedAt: args[0] ?? context.currentTime,
            offset: args[1] ?? 0,
          };
        return start(...args);
      };
      source.stop = (...args) => {
        audioWindow.gigAudioMetrics.stops += 1;
        return stop(...args);
      };
      return source;
    };
    const originalClose = AudioContext.prototype.close;
    AudioContext.prototype.close = function (this: AudioContext) {
      audioWindow.gigAudioMetrics.closes += 1;
      return originalClose.call(this);
    };
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;top:10px;left:50%;z-index:2147483647;background:white";
    document.body.append(host);
    const root = createRoot(host);
    let options: GigAudioOptions = {
      enabled: false,
      playing: false,
      tune: {
        id: "one",
        audioSrc: "/gig-test-valid.wav",
        durationSeconds: 6,
      },
      offsetSeconds: 0,
      energy: 60,
      reaction: null,
      cheeringEnabled: false,
    };
    function Harness() {
      const result = useGigAudio(options);
      audioWindow.gigAudioResult = result;
      return React.createElement(
        "button",
        {
          id: "gig-audio-test-enable",
          onClick: () => {
            // A real button click preserves browser user activation.
            void result.unlockAudio();
            options = { ...options, enabled: true, playing: true };
            root.render(React.createElement(Harness));
          },
        },
        result.status,
      );
    }
    audioWindow.gigAudioHarness = {
      render: (patch) => {
        options = { ...options, ...patch };
        root.render(React.createElement(Harness));
      },
      getPlaybackOffset: () =>
        clipClock
          ? clipClock.offset +
            clipClock.context.currentTime -
            clipClock.startedAt
          : 0,
      unmount: () => root.unmount(),
    };
    root.render(React.createElement(Harness));
  });

  const button = page.locator("#gig-audio-test-enable");
  const starts = () =>
    page.evaluate(
      () => (window as AudioHarnessWindow).gigAudioMetrics.starts.length,
    );
  const render = (patch: Partial<GigAudioOptions>) =>
    page.evaluate(
      (patch) => (window as AudioHarnessWindow).gigAudioHarness.render(patch),
      patch,
    );

  await test.step("sound stays off until a user gesture", async () => {
    await expect(button).toHaveText("off");
    expect(await starts()).toBe(0);
    await button.click();
    await expect(button).toHaveText("playing");
    expect(await starts()).toBe(1);
  });

  await test.step("clock frames do not restart the real clip", async () => {
    for (let frame = 0; frame < 3; frame += 1) {
      await page.waitForTimeout(100);
      await page.evaluate(() => {
        const { gigAudioHarness } = window as AudioHarnessWindow;
        gigAudioHarness.render({
          offsetSeconds: gigAudioHarness.getPlaybackOffset(),
        });
      });
    }
    expect(await starts()).toBe(1);
  });

  await test.step("pause, resume and seeking follow the tune offset", async () => {
    await render({ playing: false, offsetSeconds: 0.3 });
    await expect(button).toHaveText("off");
    expect(
      await page.evaluate(
        () => (window as AudioHarnessWindow).gigAudioMetrics.stops,
      ),
    ).toBe(1);
    await button.click();
    await expect.poll(starts).toBe(2);
    expect(
      await page.evaluate(
        () => (window as AudioHarnessWindow).gigAudioMetrics.starts.at(-1)?.[1],
      ),
    ).toBe(0.3);
    await render({ offsetSeconds: 2 });
    await expect.poll(starts).toBe(3);
    expect(
      await page.evaluate(
        () => (window as AudioHarnessWindow).gigAudioMetrics.starts.at(-1)?.[1],
      ),
    ).toBe(2);
  });

  await test.step("tune changes restart at zero and missing audio falls back", async () => {
    await render({
      tune: {
        id: "two",
        audioSrc: "/gig-test-valid.wav",
        durationSeconds: 6,
      },
      offsetSeconds: 0,
    });
    await expect.poll(starts).toBe(4);
    expect(
      await page.evaluate(
        () => (window as AudioHarnessWindow).gigAudioMetrics.starts.at(-1)?.[1],
      ),
    ).toBe(0);
    await render({
      tune: {
        id: "missing",
        audioSrc: "/gig-test-missing.wav",
        durationSeconds: 6,
      },
    });
    await expect(button).toHaveText("error");
    await expect.poll(starts).toBeGreaterThan(4);
  });

  await test.step("audience responses play once and muted results stay consumed", async () => {
    await render({ playing: false, reaction: "clapping" });
    await expect(button).toHaveText("off");
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as AudioHarnessWindow).gigAudioMetrics.starts.filter(
              (args) => args[2] === 0.065,
            ).length,
        ),
      )
      .toBe(18);
    const afterClaps = await starts();
    await render({ energy: 90 });
    await page.waitForTimeout(100);
    expect(await starts()).toBe(afterClaps);
    await render({ enabled: false });
    await page.waitForTimeout(50);
    await render({ enabled: true });
    await page.waitForTimeout(100);
    expect(await starts()).toBe(afterClaps);
    await render({ enabled: false, reaction: null });
    await page.waitForTimeout(50);
    await render({ reaction: "cheering" });
    await page.waitForTimeout(50);
    await render({ enabled: true });
    await page.waitForTimeout(100);
    expect(await starts()).toBe(afterClaps);
  });

  await test.step("unmount closes both contexts without browser errors", async () => {
    await page.evaluate(() =>
      (window as AudioHarnessWindow).gigAudioHarness.unmount(),
    );
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as AudioHarnessWindow).gigAudioMetrics.closes,
        ),
      )
      .toBe(2);
    expect(errors).toEqual([]);
  });
});

test("gig waits for a supplied clip before advancing its music clock", async ({
  page,
}) => {
  let releaseClip: (() => void) | undefined;
  await page.route("**/gig-test-loading.wav", async (route) => {
    await new Promise<void>((resolve) => {
      releaseClip = resolve;
    });
    await route.fulfill({ contentType: "audio/wav", body: createTestWav() });
  });
  await page.goto("/");
  await page.evaluate(async () => {
    const path = "/src/game/repertoire.ts";
    const { TUNES } = await import(path);
    TUNES[0].audioSrc = "/gig-test-loading.wav";
  });
  await page
    .getByRole("button", { name: "Finish weekly turn", exact: true })
    .click();
  await page.getByRole("button", { name: "Enable samba percussion" }).click();
  await page
    .getByRole("button", { name: "Take the stage", exact: true })
    .click();
  await expect(page.locator(".now-playing")).toContainText("Loading clip");
  // Leave the local response pending across several 100ms clock ticks.
  await page.waitForTimeout(650);
  const progress = () =>
    page.evaluate(
      () => JSON.parse(sessionStorage.getItem("sambaSocial_v2_live")!).progress,
    );
  expect(await progress()).toBe(0);
  expect(releaseClip).toBeDefined();
  releaseClip!();
  await expect(page.locator(".now-playing")).toContainText("Audio clip");
  await expect.poll(progress).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
