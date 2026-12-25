import { useState } from "react";
import { TERRAIN } from "../game/data";
import { gigChoices, type Run } from "../game/run";
import { photoOf } from "../photos";
import { Icon } from "./bits";
import { TerrainIcon } from "./terrain";

/** The next gig, as photographs. Two streets to choose between, or one very big one. */
export function Choose({ run, onPick, onBack }: { run: Run; onPick: (id: string) => void; onBack: () => void }) {
  const gigs = gigChoices(run.stage);
  const [going, setGoing] = useState(false);
  return (
    <main className={`choose n${gigs.length}`}>
      {gigs.map((g) => (
        <button
          key={g.id}
          className="gig-card"
          disabled={going}
          onClick={() => {
            setGoing(true);
            onPick(g.id);
          }}
        >
          <img src={photoOf(g.id)} alt="" draggable={false} />
          <span className="gig-info">
            <span className="when">{g.when}</span>
            <strong>{g.name}</strong>
            <span className="blurb">{g.blurb}</span>
            <span className="stretches">
              {g.route.map((t, i) => (
                <span key={i}>
                  <TerrainIcon terrain={t} size={20} /> {TERRAIN[t].name}
                </span>
              ))}
            </span>
            <span className="pay">
              £{g.fee} fee, up to £{Math.round(g.hat * 1.4 * (run.kit.includes("bucket") ? 1.4 : 1))} in the hat
            </span>
            <span className="go">
              Play {g.name} <Icon name="arrow" />
            </span>
          </span>
        </button>
      ))}
      <button className="glass back" onClick={onBack}>
        Back to the hall
      </button>
    </main>
  );
}
