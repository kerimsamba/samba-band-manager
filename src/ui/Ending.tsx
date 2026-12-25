import { useRef } from "react";
import { gigById, STAGES } from "../game/data";
import { ending, totalPeople, totalStars, type Run } from "../game/run";
import { photoOf } from "../photos";
import { Stars } from "./bits";
import { useInset } from "./useInset";

export function Ending({ run, onAgain, onTitle }: { run: Run; onAgain: () => void; onTitle: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useInset(panel);
  const { title, text } = ending(run);
  return (
    <main>
      <section className="result ending card" ref={panel} aria-labelledby="ending">
        <h1 id="ending">{title}</h1>
        <p className="lead">{text}</p>
        <dl className="facts">
          <div>
            <dt>Stars</dt>
            <dd>
              {totalStars(run)} of {STAGES * 3}
            </dd>
          </div>
          <div>
            <dt>People out dancing</dt>
            <dd>{totalPeople(run).toLocaleString("en-GB")}</dd>
          </div>
          <div>
            <dt>In the band</dt>
            <dd>{run.players.length}</dd>
          </div>
        </dl>
        <ol className="album">
          {run.outcomes.map((o) => (
            <li key={o.gig}>
              <img src={photoOf(o.gig)} alt="" />
              <span>{gigById(o.gig).name}</span>
              <Stars count={o.stars} size={16} />
            </li>
          ))}
        </ol>
        <div className="row">
          <button className="primary big" onClick={onAgain}>
            Play another season
          </button>
          <button className="quiet big" onClick={onTitle}>
            Title screen
          </button>
        </div>
      </section>
    </main>
  );
}
