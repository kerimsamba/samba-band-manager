import { useCallback, useEffect, useRef, useState } from "react";
import { engine } from "./engine";
import { bandLevel, type Band } from "./game/band";
import { SECTIONS } from "./game/data";
import { reach } from "./game/live";
import { chooseGig, finishGig, gigChoices, newRun, type Run } from "./game/run";
import { photoOf } from "./photos";
import { loadRun, saveRun } from "./game/save";
import { GigSession, type Moment } from "./session";
import { loadSettings, saveSettings, type Settings } from "./settings";
import { Choose } from "./ui/Choose";
import { Ending } from "./ui/Ending";
import { GigHud } from "./ui/GigHud";
import { Hall } from "./ui/Hall";
import { MusicDesk } from "./ui/MusicDesk";
import { Pause } from "./ui/Pause";
import { Result } from "./ui/Result";
import { Title } from "./ui/Title";
import { loadAssets } from "./world/assets";

type Screen = "loading" | "title" | "gig" | "result" | "hall" | "choose" | "ending" | "broken";

/** The band you might have one day, for the title screen. */
function dreamBand(): Band {
  const order = [3, 2, 2, 3, 1, 0, 0, 1, 4, 5, 5, 4, 1, 0, 0, 1];
  const players = order.map((s, i) => ({ id: i + 1, name: "", section: SECTIONS[s], skill: 5, trait: null, look: 37 + i * 431 }));
  return { players, slots: players.map((p) => p.id), kit: [] };
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [screen, setScreen] = useState<Screen>("loading");
  const [run, setRun] = useState<Run | null>(loadRun);
  const [session, setSession] = useState<GigSession | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [dialog, setDialog] = useState<"pause" | "desk" | null>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const watchers = useRef(new Set<(m: Moment) => void>());
  const watch = useCallback((fn: (m: Moment) => void) => {
    watchers.current.add(fn);
    return () => void watchers.current.delete(fn);
  }, []);

  const showTitle = useCallback(() => {
    engine.session?.leave();
    engine.session = null;
    engine.music.jam(null);
    engine.stage?.setInset({});
    engine.stage?.title(dreamBand());
    setSession(null);
    setScreen("title");
  }, []);

  useEffect(() => {
    let stop = () => {};
    let here = true;
    // Shop signs are painted with the same typeface, so wait for it, but not for long.
    const font = document.fonts.load("700 42px 'Archivo Variable'").catch(() => {});
    const type = Promise.race([font, new Promise((r) => setTimeout(r, 2500))]);
    Promise.all([loadAssets(), type])
      .then(([assets]) => {
        if (!here || !canvas.current) return;
        stop = engine.start(canvas.current, assets);
        showTitle();
      })
      .catch((e) => {
        if (!here) return;
        console.error(e);
        setScreen("broken");
      });
    return () => {
      here = false;
      stop();
    };
  }, [showTitle]);

  const keep = useCallback((next: Run) => {
    setRun(next);
    if (!saveRun(next)) setNotice({ text: "This browser won't save your season, so finish it in one go." });
  }, []);

  const startGig = useCallback(
    (r: Run) => {
      const { music, stage } = engine;
      engine.session?.leave();
      const s = new GigSession(r, music);
      s.autoWhistle = settings.autoWhistle;
      s.onMoment = (m) => {
        stage?.moment(m);
        for (const fn of watchers.current) fn(m);
        if (m.kind !== "finish") return;
        // Save at once, then let the last hit ring out before counting the money.
        const done = finishGig(r, s.live);
        keep(done);
        setTimeout(() => {
          if (engine.session !== s) return;
          engine.session = null;
          stage?.result(reach(s.live));
          music.setRoom("hall");
          music.jam(bandLevel(done));
          setSession(null);
          setScreen("result");
        }, 2600 / music.speed);
      };
      engine.session = s;
      music.setRoom("street");
      stage?.gig(s, r);
      setSession(s);
      setScreen("gig");
    },
    [keep, settings.autoWhistle],
  );
  const showHall = useCallback((r: Run) => {
    // Fetch the photographs now, so choosing a gig never opens on a blank page.
    for (const g of gigChoices(r.stage)) new Image().src = photoOf(g.id);
    engine.music.setRoom("hall");
    engine.music.jam(bandLevel(r));
    engine.stage?.hallScene(r);
    setScreen("hall");
  }, []);
  const showEnding = useCallback((r: Run) => {
    engine.music.setRoom("street");
    engine.music.jam(bandLevel(r));
    engine.stage?.ending(r, r.outcomes.at(-1)?.reach ?? []);
    setScreen("ending");
  }, []);
  const enter = useCallback(
    async (r: Run) => {
      await engine.music.unlock();
      // The first loop has to exist before the first call can be counted in.
      await engine.music.load(bandLevel(r));
      keep(r);
      if (r.phase === "street") startGig(r);
      else if (r.phase === "hall") showHall(r);
      else showEnding(r);
    },
    [keep, startGig, showHall, showEnding],
  );
  const openDesk = () => {
    // Has to happen inside the click, or some browsers keep the sound off.
    void engine.music.unlock();
    setDialog("desk");
  };
  const newSeason = () => void enter(newRun(crypto.getRandomValues(new Uint32Array(1))[0]));

  const act = useCallback(
    (fn: (r: Run) => Run) => {
      if (!run) return false;
      try {
        const next = fn(run);
        keep(next);
        engine.stage?.setBand(next);
        return true;
      } catch (e) {
        setNotice({ text: e instanceof Error ? e.message : "That didn't work." });
        return false;
      }
    },
    [run, keep],
  );

  // Hold everything while the menu is open, the tab is hidden or the phone is ringing.
  const pause = useCallback(() => setDialog((d) => d ?? "pause"), []);
  const inGig = screen === "gig";
  useEffect(() => {
    if (inGig && dialog) engine.pause();
    else void engine.resume();
  }, [inGig, dialog]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden && engine.session) pause();
      if (engine.session) return;
      if (document.hidden) engine.pause();
      else void engine.resume();
    };
    engine.music.onInterrupted = () => engine.session && pause();
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [pause]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  const change = useCallback((s: Partial<Settings>) => {
    setSettings((old) => {
      const next = { ...old, ...s };
      saveSettings(next);
      return next;
    });
  }, []);
  const onSeen = useCallback((tip: string) => {
    setSettings((old) => {
      if (old.seen.includes(tip)) return old;
      const next = { ...old, seen: [...old.seen, tip] };
      saveSettings(next);
      return next;
    });
  }, []);

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" className={screen === "choose" ? "behind" : ""} />
      {screen === "title" && <Title saved={run} onStart={newSeason} onContinue={() => run && void enter(run)} onDesk={openDesk} />}
      {screen === "gig" && session && (
        <GigHud key={session.id} session={session} seen={settings.seen} onSeen={onSeen} onPause={pause} watch={watch} />
      )}
      {screen === "result" && run && <Result run={run} onNext={() => (run.phase === "over" ? showEnding(run) : showHall(run))} />}
      {screen === "hall" && run && <Hall run={run} act={act} onReady={() => setScreen("choose")} onPause={pause} />}
      {screen === "choose" && run && (
        <Choose
          run={run}
          onBack={() => setScreen("hall")}
          onPick={(id) => {
            const sound = engine.music.unlock();
            // Give the button a frame to react before the street is built.
            requestAnimationFrame(() =>
              setTimeout(async () => {
                await sound;
                const next = chooseGig(run, id);
                keep(next);
                startGig(next);
              }),
            );
          }}
        />
      )}
      {screen === "ending" && run && <Ending run={run} onAgain={newSeason} onTitle={showTitle} />}
      {screen === "broken" && (
        <main className="broken card">
          <h1>This needs 3D graphics</h1>
          <p>The browser has WebGL switched off or can't run it. Turn on hardware acceleration in its settings, or try another browser.</p>
        </main>
      )}

      {dialog === "pause" && (
        <Pause
          inGig={inGig}
          gigOver={run?.phase !== "street"}
          autoWhistle={settings.autoWhistle}
          onAutoWhistle={(autoWhistle) => {
            change({ autoWhistle });
            if (session) session.autoWhistle = autoWhistle;
          }}
          onClose={() => setDialog(null)}
          onDesk={openDesk}
          onRestart={() => {
            setDialog(null);
            void engine.resume().then(() => run?.phase === "street" && startGig(run));
          }}
          onQuit={() => {
            setDialog(null);
            void engine.resume().then(showTitle);
          }}
        />
      )}
      {dialog === "desk" && (
        <MusicDesk
          onClose={() => {
            setDialog(null);
            if (screen === "hall" && run) {
              engine.music.setRoom("hall");
              engine.music.jam(bandLevel(run));
            } else engine.music.jam(null);
          }}
        />
      )}
      {notice && (
        <p className="notice" role="alert">
          {notice.text}
        </p>
      )}
    </>
  );
}
