import { useRef } from "react";
import { gigById, LEVELS, MAX_LEVEL, STAGES } from "../game/data";
import { bandLevel } from "../game/band";
import { STAR_AT } from "../game/live";
import type { Run } from "../game/run";
import { Stars } from "./bits";
import { useInset } from "./useInset";

const VERDICT = ["They'll come round", "A few new friends", "They were dancing", "Whole street, top to bottom"];

export function Result({ run, onNext }: { run: Run; onNext: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useInset(panel);
  const o = run.outcomes.at(-1)!;
  const level = bandLevel(run);
  const close = o.stars < 3 && STAR_AT[o.stars] - o.share < 0.06;
  return (
    <main>
      <section className="result card" ref={panel} aria-labelledby="verdict">
        <Stars count={o.stars} size={44} />
        <h1 id="verdict">{VERDICT[o.stars]}</h1>
        <p className="lead">
          You painted <b>{Math.round(o.share * 100)}%</b> of {gigById(o.gig).name}, and <b>{o.people.toLocaleString("en-GB")}</b> people
          came out for it.
        </p>
        <dl className="facts">
          <div>
            <dt>Earned</dt>
            <dd>£{o.cash}</dd>
          </div>
          <div>
            <dt>Players caught</dt>
            <dd>{o.caught}</dd>
          </div>
          <div>
            <dt>Perfect breaks</dt>
            <dd>{o.perfect}</dd>
          </div>
        </dl>
        {close ? (
          <p className="note">
            So close to {o.stars + 1 === 1 ? "a star" : `${o.stars + 1} stars`}. You needed {STAR_AT[o.stars] * 100}%.
          </p>
        ) : (
          run.stage < STAGES &&
          level < MAX_LEVEL && (
            <p className="note">
              The band can play “{LEVELS[level - 1].name}”. Make it bigger and better to unlock “{LEVELS[level].name}”.
            </p>
          )
        )}
        <button className="primary big" onClick={onNext} autoFocus>
          {run.stage >= STAGES ? "See how it ended" : "Back to the hall"}
        </button>
      </section>
    </main>
  );
}
