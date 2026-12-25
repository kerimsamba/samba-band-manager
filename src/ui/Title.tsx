import { useRef, useState } from "react";
import { STAGES } from "../game/data";
import type { Run } from "../game/run";

export function Title({
  saved,
  onStart,
  onContinue,
  onDesk,
}: {
  saved: Run | null;
  onStart: () => void;
  onContinue: () => void;
  onDesk: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const once = useRef(false);
  const go = (fn: () => void) => () => {
    if (once.current) return;
    once.current = true;
    setBusy(true);
    fn();
  };
  const canContinue = saved && saved.phase !== "over";
  return (
    <main className="title">
      <h1>
        Samba
        <br />
        Band
        <br />
        Manager
      </h1>
      <div className="title-foot">
        <p>Lead a samba band through grey Glasgow and colour it in. Six gigs, about fifteen minutes. Sound on.</p>
        <div className="row">
          {canContinue && (
            <button className="primary big" disabled={busy} onClick={go(onContinue)}>
              Carry on at gig {Math.min(STAGES, saved.stage + 1)}
            </button>
          )}
          <button className={canContinue ? "glass big" : "primary big"} disabled={busy} onClick={go(onStart)}>
            {canContinue ? "Start a new season" : "Start the season"}
          </button>
          <button className="glass big" disabled={busy} onClick={onDesk}>
            Music desk
          </button>
        </div>
      </div>
    </main>
  );
}
