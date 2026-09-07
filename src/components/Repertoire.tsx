import { Check, Disc3, LockKeyhole, Music2 } from "lucide-react";
import type { Member } from "../game/engine";
import {
  assessSetlist,
  getBandAbility,
  getSetlistDuration,
  getUnlockedTunes,
  MAX_SETLIST,
  MIN_SETLIST,
  TUNES,
} from "../game/repertoire";
import { cx } from "../game/format";
import "./repertoire.css";

export default function Repertoire({
  week,
  members,
  selected,
  onChange,
}: {
  week: number;
  members: Member[];
  selected?: string[];
  onChange?: (ids: string[]) => void;
}) {
  const unlocked = getUnlockedTunes(week);
  const ability = getBandAbility(members);
  const assessment =
    (selected?.length ?? 0) >= MIN_SETLIST
      ? assessSetlist(selected!, ability)
      : null;
  const next = TUNES.find((t) => t.unlockWeek > week);
  const tunes = selected ? unlocked : TUNES;
  return (
    <section
      className={cx("repertoire", !!selected && "setlist-picker")}
      aria-label={selected ? "Gig setlist" : "Tune library"}
    >
      <div className="repertoire-heading">
        <div>
          <span className="eyebrow purple-text">
            {selected ? "YOUR SETLIST" : "THE RECORD BOX"}
          </span>
          <h3>
            {selected
              ? "What are we playing?"
              : "More tunes. More possibilities."}
          </h3>
        </div>
        <span className="repertoire-count">
          <Disc3 size={17} />
          {unlocked.length} / {TUNES.length} unlocked
        </span>
      </div>
      <p className="repertoire-intro">
        {selected
          ? "Choose two or three tunes, in playing order. Match the arrangements to your players."
          : "New arrangements arrive through the year. Rehearse to build the skill to play them well."}
      </p>
      {selected && (
        <span className="record-browse-hint">
          Swipe to browse the record box →
        </span>
      )}
      <div className="repertoire-grid">
        {tunes.map((tune) => {
          const locked = tune.unlockWeek > week;
          const index = selected?.indexOf(tune.id) ?? -1;
          const chosen = index >= 0;
          const stretch = tune.difficulty > ability;
          const content = (
            <>
              <span
                className="record-sleeve"
                style={{ background: tune.color }}
                aria-hidden="true"
              >
                <span className="record-disc">
                  <i />
                </span>
                <span className="sleeve-number">
                  {String(TUNES.indexOf(tune) + 1).padStart(2, "0")}
                </span>
                {locked ? (
                  <LockKeyhole size={18} />
                ) : chosen ? (
                  <span className="record-order">{index + 1}</span>
                ) : (
                  <Music2 size={18} />
                )}
              </span>
              <span className="record-copy">
                <strong>{tune.band}</strong>
                <small>{tune.title}</small>
                <span className="record-facts">
                  <span>Difficulty {tune.difficulty}</span>
                  <span>{tune.durationSeconds}s</span>
                </span>
                <span
                  className={cx("record-fit", !locked && stretch && "stretch")}
                >
                  {locked
                    ? `Unlocks week ${tune.unlockWeek}`
                    : stretch
                      ? `${Math.ceil(tune.difficulty - ability)} above band skill`
                      : "Within reach"}
                  {chosen && <Check size={13} />}
                </span>
              </span>
            </>
          );
          return onChange && selected ? (
            <button
              type="button"
              className={cx("record-card", chosen && "selected")}
              key={tune.id}
              aria-label={`${tune.band}, difficulty ${tune.difficulty}`}
              aria-pressed={chosen}
              disabled={!chosen && selected.length >= MAX_SETLIST}
              onClick={() =>
                onChange(
                  chosen
                    ? selected.filter((id) => id !== tune.id)
                    : [...selected, tune.id],
                )
              }
            >
              {content}
            </button>
          ) : (
            <article
              className={cx("record-card", locked && "locked")}
              key={tune.id}
            >
              {content}
            </article>
          );
        })}
      </div>
      {selected && (
        <div
          className={cx("setlist-summary", !!assessment?.skillGap && "stretch")}
          aria-live="polite"
        >
          <strong>
            {selected.length} / {MAX_SETLIST} tunes ·{" "}
            {getSetlistDuration(selected)} seconds
          </strong>
          <span>
            {selected.length < MIN_SETLIST
              ? "Add at least two tunes to take the stage."
              : `Band skill ${Math.round(ability)} · ${assessment?.label ?? "Choose your tunes"}`}
          </span>
          {!!assessment?.skillGap && (
            <small>
              These arrangements stretch the band. Expect a lower score and a
              morale penalty if the players who turn up cannot handle them.
            </small>
          )}
        </div>
      )}
      <div className="repertoire-footnote">
        <span>
          {next
            ? `Next record opens in week ${next.unlockWeek}: ${next.band}.`
            : "The whole record box is open."}
        </span>
        <small>
          Band-name placeholders · synthetic preview audio. Difficulty belongs
          to the game arrangement.
        </small>
      </div>
    </section>
  );
}
