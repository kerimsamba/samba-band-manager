import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { engine } from "../engine";
import { CALL_IDS, CALLS, LEVELS, SECTION_INFO, TERRAIN, type CallId } from "../game/data";
import { breakWindow, canCall, crowdShare, drifting, planCall, STAR_AT, terrainAt, type Landing } from "../game/live";
import type { GigSession, Moment } from "../session";
import { Icon } from "./bits";
import { Markers } from "./markers";
import { TerrainIcon } from "./terrain";
import { UmbrellaClock } from "./Umbrella";
import { useInset } from "./useInset";

const LANDED: Record<Landing, string> = { perfect: "Right on the one!", good: "Everybody in!", miss: "Everybody fell in" };
/** Only mention keys to people who are likely to have them. */
const touch = matchMedia("(pointer: coarse)").matches;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

interface Props {
  session: GigSession;
  seen: string[];
  onSeen: (tip: string) => void;
  onPause: () => void;
  watch: (fn: (m: Moment) => void) => () => void;
}
export function GigHud({ session, seen, onSeen, onPause, watch }: Props) {
  useSyncExternalStore(session.subscribe, session.snapshot);
  const { live, stage } = session;
  const top = useRef<HTMLElement>(null);
  const dock = useRef<HTMLElement>(null);
  useInset(top, dock);

  const [banner, setBanner] = useState<{ id: number; text: string; small?: string; bad?: boolean } | null>(null);
  useEffect(() => {
    let id = 0;
    let landed = -Infinity;
    const say = (text: string, small?: string, bad?: boolean) => setBanner({ id: ++id, text, small, bad });
    return watch((m) => {
      if (m.kind === "phrase") {
        const { feature, phrase } = session.live;
        const plural = feature && SECTION_INFO[feature].plural;
        const name = plural ? `${plural[0].toUpperCase()}${plural.slice(1)}!` : CALLS[m.call].name;
        const place = TERRAIN[terrainAt(session.live, phrase)].name;
        // A break lands as the next call starts. The landing is the news, so it keeps the headline.
        if (performance.now() < landed + 1200) setBanner((b) => b && { ...b, small: `${name.replace("!", "")}, ${place.toLowerCase()}` });
        else say(name, place);
      }
      if (m.kind === "landing") {
        landed = performance.now();
        say(LANDED[m.landing], undefined, m.landing === "miss");
        onSeen("break");
      }
      if (m.kind === "level") say(LEVELS[m.level - 1].name, m.level > session.level ? undefined : LEVELS[m.level - 1].text);
      if (m.kind === "cue") onSeen("drift");
      if (m.kind === "finish") say("What a street!");
    });
  }, [watch, session, onSeen]);

  // The opening shot gives way as soon as anyone touches anything.
  useEffect(() => {
    const hurry = () => engine.stage?.hurry();
    addEventListener("pointerdown", hurry);
    addEventListener("keydown", hurry);
    return () => {
      removeEventListener("pointerdown", hurry);
      removeEventListener("keydown", hurry);
    };
  }, []);

  /** Markers stay between the top bar and the calls, where they can be tapped. */
  const roof = useCallback(() => top.current?.getBoundingClientRect().bottom ?? 0, []);
  const floor = useCallback(() => dock.current?.getBoundingClientRect().top ?? innerHeight, []);
  const last = live.phrase + 1 >= live.gig.route.length;
  const choose = (call: CallId) => {
    session.choose(call);
    if (session.live.next === call && stage === "playing") onSeen("next");
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) choose(CALL_IDS[n - 1]);
      else if (e.code === "Space" && (session.hushed || drifting(session.live).length)) {
        e.preventDefault();
        session.press();
      } else if (e.key === "Escape" || e.key.toLowerCase() === "p") onPause();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  const share = crowdShare(live);
  const prompt = usePrompt(session, seen);
  return (
    <main
      className="gig"
      style={{ "--ink-a": live.gig.inks[0], "--ink-b": live.gig.inks[1], "--ink-c": live.gig.inks[2] } as React.CSSProperties}
    >
      <header className="gig-top" ref={top}>
        <h1>{live.gig.name}</h1>
        <ol className="route" aria-label="The route">
          {live.gig.route.map((t, i) => {
            const full = live.points[i] / live.gig.par;
            return (
              <li
                key={i}
                className={i === live.phrase ? "here" : i < live.phrase ? "past" : ""}
                aria-current={i === live.phrase ? "step" : undefined}
              >
                <span className="bar">
                  <i style={{ height: `${Math.min(100, full * 100)}%` }} />
                  <TerrainIcon terrain={t} />
                </span>
                <span className="name">{TERRAIN[t].name}</span>
                {i <= live.phrase && <span className="sr">{Math.round(full * 100)}% painted</span>}
              </li>
            );
          })}
        </ol>
        <div className="score">
          <p>
            <b>{Math.round(share * 100)}%</b> painted
          </p>
          <span
            className="track"
            role="img"
            aria-label={`${Math.round(share * 100)} percent of the street painted. Stars at 50, 75 and 100.`}
          >
            <i style={{ width: `${Math.min(100, share * 100)}%` }} />
            {STAR_AT.map((s) => (
              <span key={s} className={share >= s ? "on" : ""} style={{ left: `${s * 100}%` }}>
                <Icon name="star" size={18} />
              </span>
            ))}
          </span>
        </div>
        <button className="round" onClick={onPause} aria-label="Pause">
          <Icon name="pause" />
        </button>
      </header>

      {stage === "ready" && (
        <p className="opening" aria-hidden="true">
          <strong>{live.gig.name}</strong>
          <span>{live.gig.when}</span>
        </p>
      )}
      {banner && !session.hushed && (
        <p key={banner.id} className={`banner${banner.bad ? " bad" : ""}`} role="status">
          <strong>{banner.text}</strong>
          {banner.small && <span>{banner.small}</span>}
        </p>
      )}
      {stage === "count" && <Count session={session} />}
      <LostPlayers session={session} roof={roof} floor={floor} />
      {session.hushed && <Whistle session={session} />}

      <footer className="dock" ref={dock}>
        <p className="prompt" aria-live="polite">
          {prompt}
        </p>
        <div className="dock-body">
          <div className="now">
            <UmbrellaClock progress={() => (session.stage === "done" ? 1 : session.progress())} />
            <div className="meters">
              <Meter name="Groove" value={live.groove} low={28} />
              <Meter name="Puff" value={live.puff} low={25} />
            </div>
          </div>
          {last ? (
            <p className="last">{stage === "done" ? "That's the whole street." : "Last stretch. Take a bow at the end of it."}</p>
          ) : (
            <div className="calls" role="group" aria-label={stage === "ready" ? "First call" : "Next call"}>
              {CALL_IDS.map((call, i) => (
                <Call key={call} session={session} call={call} hotkey={i + 1} onChoose={() => choose(call)} />
              ))}
            </div>
          )}
        </div>
      </footer>
    </main>
  );
}

function usePrompt(session: GigSession, seen: string[]): React.ReactNode {
  const { live, stage } = session;
  const lost = drifting(live)[0];
  const next = live.phrase + 1;
  if (stage === "ready") return <>Pick a call to set off. Each one lasts eight bars.</>;
  if (stage === "count") return <>Here we go.</>;
  if (stage === "done") return null;
  if (session.hushed) return <b>{touch ? "Tap anywhere" : "Press Space, or click anywhere,"} right on the one.</b>;
  if (lost && !seen.includes("drift")) {
    const name = live.band.players.find((p) => p.id === lost.player)?.name;
    return (
      <b>
        {name} has lost the beat. {touch ? "Tap them" : "Click them, or press Space,"} to bring them back.
      </b>
    );
  }
  if (live.pending && !seen.includes("break")) return <b>Break! Everyone stops for the last two bars, then you bring them back in.</b>;
  if (next >= live.gig.route.length) return null;
  if (!live.next && !seen.includes("next")) return <b>Now pick the next call. It lands when the umbrella fills up.</b>;
  const place = live.gig.route[next];
  if (live.puff < 25) return <b>They're puffed out. A feature lets everyone else catch their breath.</b>;
  return (
    <>
      <TerrainIcon terrain={place} size={20} /> <b>Next: {TERRAIN[place].name}.</b> {TERRAIN[place].tip}
    </>
  );
}

function Meter({ name, value, low }: { name: string; value: number; low: number }) {
  return (
    <div className={`meter${value < low ? " low" : ""}`}>
      <span>{name}</span>
      <span className="well" role="meter" aria-label={name} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${Math.min(100, value)}%` }} />
      </span>
      <b>{Math.round(value)}</b>
    </div>
  );
}

function Call({ session, call, hotkey, onChoose }: { session: GigSession; call: CallId; hotkey: number; onChoose: () => void }) {
  const { live, stage } = session;
  const plan = planCall(live, call, live.phrase + 1, live.call);
  const off = !canCall(live, call);
  const chosen = live.next === call;
  const tag = off ? "All featured" : plan.bonus ? "Made for this" : plan.stale ? "Same again" : plan.tired ? "Puffed out" : "";
  return (
    <button
      className={`call ${call}${chosen ? " chosen" : ""}`}
      aria-pressed={chosen}
      disabled={off || session.locked || stage === "done"}
      onClick={onChoose}
    >
      <span className="call-head">
        <strong>{CALLS[call].name}</strong>
        <kbd>{hotkey}</kbd>
      </span>
      <span className="call-text">
        {plan.feature ? `The ${SECTION_INFO[plan.feature].plural} shine, the rest breathe.` : CALLS[call].text}
      </span>
      <span className="call-numbers">
        <b>Paints {Math.round((plan.points / live.gig.par) * 100)}%</b>
        <span>
          {signed(plan.puff)} puff{plan.groove ? <>, {signed(plan.groove)} groove</> : null}
        </span>
      </span>
      {(tag || chosen) && <span className={`tag${plan.bonus && !off ? " good" : ""}`}>{chosen ? "Up next" : tag}</span>}
    </button>
  );
}

function Count({ session }: { session: GigSession }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const start = useMemo(() => engine.music.now(), []);
  useEffect(
    () =>
      engine.everyFrame(() => {
        // The count-in is four beats, after whatever was left of the bar.
        const at = session.startsAt;
        if (!ref.current || at === null) return;
        const beats = (at - engine.music.now()) / session.beatLength;
        ref.current.textContent = beats > 4 || beats <= 0 ? "" : String(5 - Math.ceil(beats));
      }),
    [session, start],
  );
  return <p className="count" ref={ref} aria-hidden="true" />;
}

function LostPlayers({ session, roof, floor }: { session: GigSession; roof: () => number; floor: () => number }) {
  const { live } = session;
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const markers = useMemo(() => new Markers(), []);
  const lost = drifting(live).sort((a, b) => a.at - b.at || a.player - b.player);
  const place = useCallback(() => {
    const marks = drifting(session.live)
      .sort((a, b) => a.at - b.at || a.player - b.player)
      .flatMap(({ player: id }) => {
        const at = engine.stage?.project(id, 2.05);
        return at ? [{ id, x: at.x, y: Math.max(roof() + 94, Math.min(innerHeight - 60, at.y)) }] : [];
      });
    for (const { id, x, y } of markers.place(marks, innerWidth, floor())) {
      const button = buttons.current.get(id);
      if (button) button.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
  }, [session, roof, floor, markers]);
  // A new marker has to be in the right place the first time it's seen.
  useLayoutEffect(place);
  useEffect(() => engine.everyFrame(place), [place]);
  return lost.map(({ player: id, at, until }) => {
    const player = live.band.players.find((p) => p.id === id)!;
    return (
      <button
        key={`${live.phrase}-${id}`}
        ref={(b) => {
          if (b) buttons.current.set(id, b);
          else buttons.current.delete(id);
        }}
        className="lost"
        style={{ "--c": SECTION_INFO[player.section].color, "--left": (until - live.tick) / (until - at) } as React.CSSProperties}
        onPointerDown={() => session.cue(id)}
        onClick={(e) => e.detail === 0 && session.cue(id)}
        aria-label={`${player.name} has lost the beat. Cue them.`}
      >
        <span>!</span>
        <em>{player.name}</em>
      </button>
    );
  });
}

/** Four beats of silence, a ring closing in, and one chance to bring everyone back. */
function Whistle({ session }: { session: GigSession }) {
  const ring = useRef<HTMLElement>(null);
  const word = useRef<HTMLElement>(null);
  const window = breakWindow(session.live);
  useEffect(
    () =>
      engine.everyFrame(() => {
        const left = session.untilTheOne();
        if (left === null || !ring.current || !word.current) return;
        const beats = left / session.beatLength;
        ring.current.style.transform = `scale(${1 + Math.max(-0.25, Math.min(4, beats)) * 0.45})`;
        ring.current.style.opacity = beats > 4 ? "0" : "1";
        word.current.textContent = beats > 4 ? "Wait" : beats > 0.35 ? String(5 - Math.ceil(beats)) : "One!";
      }),
    [session],
  );
  return (
    <button
      className="whistle"
      onPointerDown={() => session.press()}
      onClick={(e) => e.detail === 0 && session.press()}
      aria-label="Blow the whistle on the one"
      autoFocus
    >
      <span className="target" style={{ "--window": (window / session.beatLength) * 0.45 } as React.CSSProperties}>
        <i ref={ring} />
        <b ref={word}>Wait</b>
      </span>
    </button>
  );
}
