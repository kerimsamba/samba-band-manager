import { useEffect, useState } from "react";
import type { Loop } from "../audio/music";
import { engine } from "../engine";
import { LEVELS, MAX_LEVEL } from "../game/data";
import { Dialog, Icon } from "./bits";

/** Hear every arrangement, and try a recording in place of a stand-in. */
export function MusicDesk({ onClose }: { onClose: () => void }) {
  const { music } = engine;
  const [loops, setLoops] = useState<(Loop | null)[]>(Array(MAX_LEVEL).fill(null));
  const [playing, setPlaying] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState<number | null>(null);
  const put = (loop: Loop) => setLoops((all) => all.map((l, i) => (i === loop.level - 1 ? loop : l)));

  useEffect(() => {
    let here = true;
    void music.unlock().then(async () => {
      if (here) music.setRoom("street");
      for (let level = 1; level <= MAX_LEVEL && here; level++) {
        const loop = await music.load(level);
        if (here) put(loop);
      }
    });
    // A file dropped just off target would otherwise open in place of the game.
    const stay = (e: DragEvent) => e.preventDefault();
    addEventListener("dragover", stay);
    addEventListener("drop", stay);
    return () => {
      here = false;
      removeEventListener("dragover", stay);
      removeEventListener("drop", stay);
    };
  }, [music]);

  const play = (level: number | null) => {
    setPlaying(level);
    music.jam(level);
  };
  const tryFile = async (level: number, file: File | undefined) => {
    if (!file) return;
    try {
      await music.unlock();
      const loop = await music.fromFile(level, file.name, await file.arrayBuffer());
      music.replace(loop);
      put(loop);
      play(level);
      setMessage(`${file.name} is on ${LEVELS[level - 1].name} until you close the page.`);
    } catch (e) {
      setMessage(e instanceof Error && e.name !== "EncodingError" ? e.message : `${file.name} isn't audio this browser can play.`);
    }
  };
  return (
    <Dialog title="Music desk" onClose={onClose} wide>
      <p>
        Six arrangements, eight bars each. The band moves up a step as it gets better. Drop a recording on any of them to hear it in the
        game.
      </p>
      <ol className="desk">
        {LEVELS.map((l, i) => {
          const loop = loops[i];
          const level = i + 1;
          const on = playing === level;
          return (
            <li
              key={l.name}
              className={target === level ? "dropping" : ""}
              onDragOver={(e) => {
                e.preventDefault();
                setTarget(level);
              }}
              onDragLeave={() => setTarget(null)}
              onDrop={(e) => {
                e.preventDefault();
                setTarget(null);
                void tryFile(level, e.dataTransfer.files[0]);
              }}
            >
              <button
                className="round"
                aria-label={on ? `Stop ${l.name}` : `Play ${l.name}`}
                disabled={!loop}
                onClick={() => play(on ? null : level)}
              >
                <Icon name={on ? "stop" : "play"} />
              </button>
              <div>
                <h3>
                  {level}. {l.name}
                </h3>
                <p>{loop ? `${loop.source === "recording" ? loop.name : "Computer stand-in"}, ${loop.bpm} bpm` : "Loading"}</p>
              </div>
              <label className="file">
                Try a file
                <input type="file" accept="audio/*" onChange={(e) => void tryFile(level, e.target.files?.[0])} />
              </label>
            </li>
          );
        })}
      </ol>
      <p role="status" className="help">
        {message || "To keep a recording for good, put it in src/music with its number first, such as 3-street-groove-112bpm.mp3."}
      </p>
    </Dialog>
  );
}
