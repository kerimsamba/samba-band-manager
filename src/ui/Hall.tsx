import { useEffect, useRef, useState } from "react";
import { engine } from "../engine";
import { bandLevel, bandPoints, bandPower, driftChance, LEVEL_AT, MAX_SKILL, powerParts } from "../game/band";
import { KIT, LEVELS, MAX_LEVEL, SECTION_INFO, STAGES, TRAITS } from "../game/data";
import { EVENTS, type Option } from "../game/events";
import { answer, buyKit, capacity, freeSlot, hire, letGo, swap, train, trainCost, type Run } from "../game/run";
import { Dot, Icon, Pips } from "./bits";
import { Formation } from "./Formation";
import { useInset } from "./useInset";

interface Props {
  run: Run;
  /** Try a change to the run. Says what went wrong if it can't be done. */
  act: (fn: (r: Run) => Run) => boolean;
  onReady: () => void;
  onPause: () => void;
}
export function Hall({ run, act, onReady, onPause }: Props) {
  const panel = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  useInset(panel);
  const slots = capacity(run);
  useEffect(() => {
    if (engine.stage) engine.stage.usable = slots;
  }, [slots]);
  const player = run.players.find((p) => p.id === selected);
  const level = bandLevel(run);
  useEffect(() => engine.music.jam(level), [level]);
  const points = bandPoints(run);
  const floor = LEVEL_AT[level - 1];
  const ceiling = level < MAX_LEVEL ? LEVEL_AT[level] : points;
  const event = run.event ? EVENTS[run.event] : null;
  const full = freeSlot(run) === null;

  return (
    <main className="hall">
      <Formation run={run} selected={selected} onSelect={setSelected} onSwap={(a, b) => act((r) => swap(r, a, b))} />
      <section className="panel" ref={panel} aria-label="Between gigs">
        <header className="panel-top">
          <div className="money">
            <b>£{run.cash}</b>
            <span>
              Gig {run.stage + 1} of {STAGES} next
            </span>
          </div>
          <div className="money">
            <b>{bandPower(run)}</b>
            <span>Band power</span>
          </div>
          <button className="round" onClick={onPause} aria-label="Pause and settings">
            <Icon name="pause" />
          </button>
        </header>

        <div className="panel-scroll">
          <section className="arrangement">
            <h2>You're playing “{LEVELS[level - 1].name}”</h2>
            <p>
              {level < MAX_LEVEL ? (
                <>
                  {ceiling - points} more {ceiling - points === 1 ? "point" : "points"} for <b>“{LEVELS[level].name}”</b>. Every skill point
                  counts one, every kind of drum counts two.
                </>
              ) : (
                <>{LEVELS[level - 1].text}. There's nothing left to unlock.</>
              )}
            </p>
            <span className="steps" aria-hidden="true">
              {LEVELS.map((l, i) => (
                <i key={l.name}>
                  <b
                    style={{
                      width: `${i < level - 1 ? 100 : i === level - 1 ? (level === MAX_LEVEL ? 100 : ((points - floor) / (ceiling - floor)) * 100) : 0}%`,
                    }}
                  />
                </i>
              ))}
            </span>
          </section>

          {player ? (
            <section className="who" style={{ "--c": SECTION_INFO[player.section].color } as React.CSSProperties}>
              <header>
                <div>
                  <h2>{player.name}</h2>
                  <p>
                    <Dot section={player.section} /> {SECTION_INFO[player.section].name} <Pips skill={player.skill} />
                  </p>
                </div>
                <button className="round" onClick={() => setSelected(null)} aria-label="Close player">
                  <Icon name="close" />
                </button>
              </header>
              <ul className="parts">
                {powerParts(run, player).map((p) => (
                  <li key={p.label}>
                    <span>{p.label}</span>
                    <b>+{p.value}</b>
                  </li>
                ))}
                <li>
                  <span>Chance of losing the beat</span>
                  <b>{Math.round(driftChance(run, player) * 100)}%</b>
                </li>
              </ul>
              <p className="rule">
                {SECTION_INFO[player.section].rule}.
                {player.trait && (
                  <>
                    {" "}
                    <b>{TRAITS[player.trait].name}:</b> {TRAITS[player.trait].text.toLowerCase()}.
                  </>
                )}
              </p>
              <div className="row">
                <button
                  className="primary"
                  disabled={player.skill >= MAX_SKILL || run.trained.includes(player.id) || run.cash < trainCost(player)}
                  onClick={() => act((r) => train(r, player.id)) && engine.music.fx("coin", 0, 0.7)}
                >
                  {player.skill >= MAX_SKILL
                    ? "Nothing left to teach"
                    : run.trained.includes(player.id)
                      ? "Lesson done"
                      : `Lesson, £${trainCost(player)}`}
                </button>
                <button
                  className="quiet"
                  onClick={() => {
                    if (act((r) => letGo(r, player.id))) setSelected(null);
                  }}
                >
                  Let them go
                </button>
              </div>
            </section>
          ) : (
            <p className="help">Drag players to rearrange them. Tap one to see what they bring, or to pay for a lesson.</p>
          )}

          {event && (
            <section className="event">
              <h2>{event.title}</h2>
              <p>{event.text}</p>
              {run.eventReply !== null ? (
                <p className="reply" role="status">
                  {run.eventReply}
                </p>
              ) : (
                <div className="choices">
                  {event.options.map((o: Option, i) => (
                    <button key={o.label} onClick={() => act((r) => answer(r, i as 0 | 1))} disabled={!!o.cost && o.cost > run.cash}>
                      <b>{o.label}</b>
                      <span>{o.effect}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          <section>
            <h2>Looking for a band</h2>
            {full && <p className="help">Every spot is taken. Let someone go to make room.</p>}
            {!run.recruits.length && <p className="help">Everyone who turned up has joined.</p>}
            <ul className="recruits">
              {run.recruits.map((p) => (
                <li key={p.id} style={{ "--c": SECTION_INFO[p.section].color } as React.CSSProperties}>
                  <div className="about">
                    <h3>
                      {p.name} <Pips skill={p.skill} />
                    </h3>
                    <p>
                      <b>{SECTION_INFO[p.section].name}.</b> {SECTION_INFO[p.section].rule}.
                      {p.trait && (
                        <>
                          {" "}
                          <b>{TRAITS[p.trait].name}:</b> {TRAITS[p.trait].text.toLowerCase()}.
                        </>
                      )}
                    </p>
                    {!run.players.some((x) => x.section === p.section) && <span className="tag good">New sound</span>}
                  </div>
                  <button
                    className="price"
                    disabled={full || run.cash < p.cost}
                    aria-label={`Hire ${p.name} for £${p.cost}`}
                    onClick={() => {
                      if (act((r) => hire(r, p.id))) {
                        engine.music.fx("coin", 0, 0.7);
                        setSelected(p.id);
                      }
                    }}
                  >
                    £{p.cost}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {!!run.shelf.length && (
            <section>
              <h2>Second-hand kit</h2>
              <ul className="recruits">
                {run.shelf.map((k) => (
                  <li key={k}>
                    <div className="about">
                      <h3>{KIT[k].name}</h3>
                      <p>{KIT[k].text}.</p>
                    </div>
                    <button
                      className="price"
                      disabled={run.cash < KIT[k].cost}
                      aria-label={`Buy ${KIT[k].name} for £${KIT[k].cost}`}
                      onClick={() => act((r) => buyKit(r, k)) && engine.music.fx("coin", 0, 0.7)}
                    >
                      £{KIT[k].cost}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!!run.kit.length && <p className="help">You own: {run.kit.map((k) => KIT[k].name.toLowerCase()).join(", ")}.</p>}
        </div>

        <footer className="panel-foot">
          <button className="primary big" onClick={onReady}>
            {run.stage === STAGES - 1 ? "Head for the Clyde" : "Choose the next gig"} <Icon name="arrow" />
          </button>
        </footer>
      </section>
    </main>
  );
}
