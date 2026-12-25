import { useState } from "react";
import { engine } from "../engine";
import { Dialog } from "./bits";

interface Props {
  inGig: boolean;
  /** The last beat has been played and the result is saved. */
  gigOver: boolean;
  autoWhistle: boolean;
  onAutoWhistle: (on: boolean) => void;
  onClose: () => void;
  onRestart: () => void;
  onDesk: () => void;
  onQuit: () => void;
}
export function Pause({ inGig, gigOver, autoWhistle, onAutoWhistle, onClose, onRestart, onDesk, onQuit }: Props) {
  const [muted, setMuted] = useState(engine.music.muted);
  return (
    <Dialog title={inGig ? "Paused" : "Settings"} onClose={onClose}>
      <label className="switch">
        <input
          type="checkbox"
          checked={!muted}
          onChange={(e) => {
            engine.music.setMuted(!e.target.checked);
            setMuted(!e.target.checked);
          }}
        />
        <span>Sound</span>
      </label>
      <label className="switch">
        <input type="checkbox" checked={autoWhistle} onChange={(e) => onAutoWhistle(e.target.checked)} />
        <span>
          Land breaks for me
          <small>For playing without sound, or without reflexes. Never scores a perfect.</small>
        </span>
      </label>
      <p className="keys">
        <kbd>1</kbd> to <kbd>4</kbd> pick a call. <kbd>Space</kbd> cues a lost player or blows the whistle. <kbd>P</kbd> pauses.
      </p>
      <div className="stack">
        <button className="primary big" onClick={onClose} autoFocus>
          {inGig ? "Back to the street" : "Done"}
        </button>
        {inGig ? (
          !gigOver && (
            <button className="quiet" onClick={onRestart}>
              Start this gig again
            </button>
          )
        ) : (
          <button className="quiet" onClick={onDesk}>
            Music desk
          </button>
        )}
        <button className="quiet" onClick={onQuit}>
          Leave for the title screen
        </button>
      </div>
      {inGig && <p className="help">{gigOver ? "This gig is saved." : "Your season is saved up to the start of this gig."}</p>}
    </Dialog>
  );
}
