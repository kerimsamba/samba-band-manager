import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  Drum,
  Disc3,
  Hand,
  Heart,
  MapPin,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { GameState, Gig, GigResult } from "../game/engine";
import { getGigAttendance } from "../game/engine";
import { cx, money, SAVE_KEY } from "../game/format";
import Dialog from "./Dialog";
import GigStage from "./GigStage";
import { Meter, Tag } from "./ui";
import { useGigAudio } from "./useGigAudio";
import Repertoire from "./Repertoire";
import "./live-gig.css";
import {
  assessSetlist,
  getBandAbility,
  getDefaultSetlist,
  getSetlistDuration,
  MIN_SETLIST,
  TUNES,
  validateSetlist,
} from "../game/repertoire";
import { crowdRequest, type ShowPlan as Choices } from "../game/requests";
export default function LiveGig({
  gig,
  game,
  sound,
  setSound,
  onClose,
  onResolve,
}: {
  gig: Gig;
  game: GameState;
  sound: boolean;
  setSound: (v: boolean) => void;
  onClose: () => void;
  onResolve: (choices: Choices) => GigResult;
}) {
  const [stageMembers] = useState(() => getGigAttendance(game, gig).attendees);
  const startingEnergy = stageMembers.length
    ? Math.round(
        stageMembers.reduce((total, member) => total + member.energy, 0) /
          stageMembers.length,
      )
    : 0;
  const draftKey = `${SAVE_KEY}_live`;
  const [draft] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (saved?.choices && !saved.choices.setlist)
        saved.choices.setlist = getDefaultSetlist(game.week);
      if (saved?.choices) validateSetlist(saved.choices.setlist, game.week);
      if (
        saved?.gigId === gig.id &&
        saved.seed === game.seed &&
        saved.week === game.week &&
        typeof saved.started === "boolean" &&
        typeof saved.decisionPending === "boolean" &&
        Number.isFinite(saved.progress) &&
        saved.progress >= 0 &&
        saved.progress < 100 &&
        [0, 1, 2].includes(saved.checkpoint) &&
        ["steady", "bold", "party"].includes(saved.choices?.approach) &&
        ["tighten", "solo", "crowd"].includes(saved.choices?.cue) &&
        ["classic", "encore"].includes(saved.choices?.finale)
      )
        return saved as {
          progress: number;
          started: boolean;
          decisionPending: boolean;
          checkpoint: number;
          choices: Choices;
        };
    } catch {
      /* Private browsing may disable session storage. */
    }
    return null;
  });
  const [progress, setProgress] = useState(draft?.progress || 0);
  const [decisionPending, setDecisionPending] = useState(
    draft?.decisionPending || false,
  );
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(draft?.started || false);
  const [cheeringEnabled, setCheeringEnabled] = useState(true);
  const [checkpoint, setCheckpoint] = useState(draft?.checkpoint || 0);
  const [choices, setChoices] = useState<Choices>(
    draft?.choices || {
      approach: "steady",
      cue: "tighten",
      finale: "classic",
      setlist: getDefaultSetlist(game.week),
    },
  );
  const [result, setResult] = useState<GigResult | null>(null);
  const [error, setError] = useState("");
  const resolved = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const decisionRef = useRef<HTMLDivElement>(null);
  const setlistRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (running || result)
      stageRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
    else if (decisionPending && window.innerWidth < 960)
      decisionRef.current?.scrollIntoView({
        behavior: "instant",
        block: "nearest",
      });
  }, [running, result, decisionPending]);
  useEffect(() => {
    try {
      if (result) sessionStorage.removeItem(draftKey);
      else
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            gigId: gig.id,
            seed: game.seed,
            week: game.week,
            progress,
            started,
            decisionPending,
            checkpoint,
            choices,
          }),
        );
    } catch {
      /* The game remains playable without draft storage. */
    }
  }, [progress, started, decisionPending, checkpoint, choices, result]);
  const choiceMode = !started
    ? "approach"
    : decisionPending && checkpoint === 1
      ? "cue"
      : decisionPending && checkpoint === 2
        ? "finale"
        : null;
  const duration = getSetlistDuration(choices.setlist);
  const elapsed = (progress / 100) * duration;
  let tuneStart = 0;
  let currentTune = TUNES.find((t) => t.id === choices.setlist[0]) ?? null;
  for (const id of choices.setlist) {
    const tune = TUNES.find((t) => t.id === id);
    if (!tune) continue;
    currentTune = tune;
    if (elapsed < tuneStart + tune.durationSeconds) break;
    if (id !== choices.setlist[choices.setlist.length - 1])
      tuneStart += tune.durationSeconds;
  }
  const assessment =
    choices.setlist.length >= MIN_SETLIST
      ? assessSetlist(choices.setlist, getBandAbility(stageMembers))
      : null;
  const energy = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        game.morale * 0.55 +
          progress * 0.35 +
          (choices.approach === "party" ? 20 : 10) -
          (assessment?.scorePenalty ?? 0),
      ),
    ),
  );
  const {
    supported,
    status: audioStatus,
    unlockAudio,
  } = useGigAudio({
    enabled: sound,
    playing: running,
    energy,
    tune: currentTune,
    offsetSeconds: Math.max(0, elapsed - tuneStart),
    reaction: result?.crowdReaction ?? null,
    cheeringEnabled,
  });
  const finish = () => {
    if (resolved.current) return;
    resolved.current = true;
    setRunning(false);
    try {
      setResult(onResolve(choices));
      setProgress(100);
    } catch (e) {
      resolved.current = false;
      setError(e instanceof Error ? e.message : "Unable to finish this show.");
    }
  };
  useEffect(() => {
    // Loading time is not music time: keep each excerpt's opening intact.
    if (!running || audioStatus === "loading") return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const seconds = Math.min((now - last) / 1000, 0.5);
      last = now;
      setProgress((p) =>
        Math.min(100, p + (seconds / Math.max(20, duration)) * 100),
      );
    }, 100);
    return () => clearInterval(timer);
  }, [running, duration, audioStatus]);
  useEffect(() => {
    if (progress >= 100 && !result) finish();
    else if (progress >= 66 && checkpoint < 2) {
      setRunning(false);
      setCheckpoint(2);
      setDecisionPending(true);
    } else if (progress >= 32 && checkpoint < 1) {
      setRunning(false);
      setCheckpoint(1);
      setDecisionPending(true);
    }
  }, [progress]);
  const request = crowdRequest(gig);
  const included = choices.setlist.includes(request.tune.id);
  const requestLocked = started && !included;
  const decisionSets = {
    approach: [
      {
        id: "steady",
        title: "Find the pocket",
        text: "Safe opening. Costs 10 energy.",
        icon: AudioLines,
      },
      {
        id: "bold",
        title: "Go all out",
        text: "Needs 64 skill and 55 energy. Costs 19 energy.",
        icon: Zap,
      },
      {
        id: "party",
        title: "Bring the party",
        text: "High spirit helps. Costs 14 energy.",
        icon: Sparkles,
      },
    ],
    cue: [
      {
        id: "tighten",
        title: "Bring it together",
        text: "Tighten the rhythm and steady the band.",
        icon: AudioLines,
      },
      {
        id: "solo",
        title: "Give them a solo",
        text: "Needs a player with 75 skill and band energy above 40.",
        icon: Drum,
      },
      {
        id: "crowd",
        title: "Get them involved",
        text: "Call and response. Make it everyone’s show.",
        icon: Users,
      },
    ],
    finale: [
      {
        id: "classic",
        title: "Stick the landing",
        text: "Finish tight. Save a little energy for tomorrow.",
        icon: ShieldCheck,
      },
      {
        id: "encore",
        title: "One more tune!",
        text: "Needs 60 starting energy. Costs 11 extra.",
        icon: FlameIcon,
      },
    ],
  };
  return (
    <Dialog title={result ? "That’s a wrap!" : gig.name} onClose={onClose} wide>
      <div
        className={cx(
          "live-gig",
          running && "live-gig--running",
          !started && !result && "soundcheck",
        )}
      >
        <div className="live-meta">
          <span>
            <MapPin size={14} />
            {gig.location}
          </span>
          <Tag tone="purple">
            {result
              ? "SHOW COMPLETE"
              : !started
                ? "SOUNDCHECK"
                : running
                  ? "LIVE ON STAGE"
                  : decisionPending
                    ? "YOUR CALL, MAESTRO"
                    : "PAUSED"}
          </Tag>
        </div>
        <div className="live-resources" aria-label="Band status">
          <div>
            <Users size={17} aria-hidden="true" />
            <strong>{stageMembers.length}</strong>
            <span>Players</span>
          </div>
          <div>
            <Heart size={17} aria-hidden="true" />
            <strong>
              {Math.round(game.morale)}
              <small>%</small>
            </strong>
            <span>Band spirit</span>
          </div>
          <div>
            <Zap size={17} aria-hidden="true" />
            <strong>
              {startingEnergy}
              <small>%</small>
            </strong>
            <span>Start energy</span>
          </div>
        </div>
        <div className="live-stage" ref={stageRef}>
          <GigStage
            members={stageMembers}
            energy={result ? result.score : energy}
            playing={running || !!result}
            progress={Math.floor(progress / 5) * 5}
            crowdReaction={result?.crowdReaction}
          />
          <div className="live-overlay-badge">
            <span className={cx("live-dot", running && "red")} />
            {result
              ? result.outcome.toUpperCase()
              : running
                ? "LIVE"
                : decisionPending
                  ? "YOUR CALL"
                  : started
                    ? "PAUSED"
                    : "BACKSTAGE"}
          </div>
          {result && (
            <div className="result-score">
              <strong>{result.score}</strong>
              <span>SHOW RATING</span>
            </div>
          )}
        </div>
        {result ? (
          <div className="show-results">
            <h2>
              {result.outcome} · {result.score}/100
            </h2>
            <p>
              {result.name} · {result.attendance} players
            </p>
            <div className="result-stats">
              <div>
                <Wallet />
                <strong>{money(result.pay - result.cost)}</strong>
                <small>Net gig income</small>
              </div>
              <div>
                <Star />
                <strong>
                  {result.repDelta >= 0 ? "+" : ""}
                  {result.repDelta}
                </strong>
                <small>Reputation</small>
              </div>
              <div>
                <Heart />
                <strong>
                  {result.fansDelta >= 0 ? "+" : ""}
                  {result.fansDelta}
                </strong>
                <small>New fans</small>
              </div>
            </div>
            <div className="audience-reaction" role="status">
              <Hand size={18} />
              {result.crowdReaction === "cheering"
                ? "Applause and cheers from the crowd"
                : result.crowdReaction === "clapping"
                  ? "The audience gives you a warm round of applause"
                  : "A few polite claps; the crowd stays quiet"}
            </div>
            {result.moraleDelta !== undefined && (
              <p className="small">
                Band morale {result.moraleDelta >= 0 ? "+" : ""}
                {result.moraleDelta} · Arrangement difficulty{" "}
                {result.repertoireDifficulty} · Playing ability{" "}
                {result.bandAbility}
              </p>
            )}
            <div className="highlights">
              {result.highlights.map((h, i) => (
                <p key={i}>
                  <Sparkles size={15} />
                  {h}
                </p>
              ))}
            </div>
            <button className="button primary full" onClick={onClose}>
              Back to week events <ArrowRight size={17} />
            </button>
          </div>
        ) : (
          <>
            <div className="now-playing">
              <Disc3 size={25} />
              <div>
                <strong>
                  {started
                    ? (currentTune?.band ?? "Choose your setlist")
                    : "Ready in the record box"}
                </strong>
                <small>
                  {started
                    ? `${currentTune?.title ?? ""} · ${audioStatus === "error" ? "Clip unavailable · synthetic preview" : !currentTune?.audioSrc ? "Synthetic preview" : audioStatus === "loading" ? "Loading clip" : running ? "Audio clip" : "Audio clip · paused"}`
                    : choices.setlist
                        .map((id) => TUNES.find((t) => t.id === id)?.band)
                        .join(" → ")}
                </small>
              </div>
              {started ? (
                <span className="clip-duration">
                  {Math.floor(elapsed)} / {duration}s
                </span>
              ) : (
                <button
                  className="live-setlist-link"
                  onClick={() =>
                    setlistRef.current?.scrollIntoView({
                      block: "start",
                      behavior: "instant",
                    })
                  }
                >
                  Edit setlist <ChevronRight size={14} />
                </button>
              )}
            </div>
            <div
              className="live-timeline"
              aria-label={`Show progress: ${Math.round(progress)} percent`}
            >
              <Meter value={progress} />
              <ol className="live-chapters">
                {["Opening", "Breakdown", "Finale"].map((chapter, index) => (
                  <li
                    key={chapter}
                    className={cx(
                      checkpoint === index && "current",
                      checkpoint > index && "complete",
                    )}
                    aria-current={checkpoint === index ? "step" : undefined}
                  >
                    <span>
                      {checkpoint > index ? <Check size={10} /> : index + 1}
                    </span>
                    {chapter}
                  </li>
                ))}
              </ol>
            </div>
            <div className="live-transport">
              <button
                className="icon-button"
                aria-label={
                  sound ? "Mute samba percussion" : "Enable samba percussion"
                }
                onClick={() => {
                  if (!sound) void unlockAudio();
                  setSound(!sound);
                }}
                disabled={!supported}
              >
                {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
              </button>
              <span className="sound-label">
                {sound ? "Sound on" : "Sound off"}
              </span>
              {started && (
                <button
                  className="live-pause-button"
                  aria-label={running ? "Pause show" : "Resume show"}
                  onClick={() => {
                    if (!running && sound) void unlockAudio();
                    setRunning((v) => !v);
                  }}
                  disabled={!running && choiceMode !== null}
                >
                  {running ? <Pause size={18} /> : <Play size={18} />}
                  {running ? "Pause" : "Resume"}
                </button>
              )}
            </div>
            {!started || (!running && choiceMode) ? (
              <div className="conducting" ref={decisionRef}>
                <div className="conducting-heading">
                  <span className="eyebrow purple-text">
                    {!started
                      ? "01 / SET THE FEEL"
                      : checkpoint === 1
                        ? "02 / READ THE ROOM"
                        : "03 / MAKE IT MEMORABLE"}
                  </span>
                  <h3>
                    {!started
                      ? "How are we playing this?"
                      : checkpoint === 1
                        ? "The groove is rolling. What’s your call?"
                        : "One last call. How do you finish?"}
                  </h3>
                  <div className="request" aria-live="polite">
                    <strong>
                      <Sparkles size={15} /> Crowd request · +{request.bonus}{" "}
                      fans on success
                    </strong>
                    <p>
                      {requestLocked ? (
                        "The requested tune isn’t in this set."
                      ) : (
                        <>
                          <span className="request-quote">
                            “{request.line}” <br />
                          </span>
                          {included ? "✓" : "○"} {request.tune.title} ·{" "}
                          {choices[request.step] === request.pick ? "✓" : "○"}{" "}
                          {request.call}
                        </>
                      )}
                    </p>
                    {!started &&
                      !included &&
                      (choices.setlist.length < 3 ? (
                        <button
                          onClick={() =>
                            setChoices((c) => ({
                              ...c,
                              setlist: [...c.setlist, request.tune.id],
                            }))
                          }
                        >
                          Add {request.tune.title} · difficulty{" "}
                          {request.tune.difficulty}
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            setlistRef.current?.scrollIntoView({
                              block: "start",
                            })
                          }
                        >
                          Swap a tune to fit {request.tune.title}
                        </button>
                      ))}
                    {!started && assessment && assessment.skillGap > 0 && (
                      <p>
                        Setlist risk · {assessment.label}, −
                        {assessment.scorePenalty} estimated points
                      </p>
                    )}
                  </div>
                </div>
                <div
                  className="decision-grid"
                  role="group"
                  aria-label="Conducting choices"
                >
                  {decisionSets[choiceMode || "approach"].map((option) => (
                    <button
                      aria-pressed={
                        choices[choiceMode || "approach"] === option.id
                      }
                      className={cx(
                        "decision-card",
                        choices[choiceMode || "approach"] === option.id &&
                          "selected",
                      )}
                      key={option.id}
                      onClick={() =>
                        setChoices((c) => ({
                          ...c,
                          [choiceMode || "approach"]: option.id,
                        }))
                      }
                    >
                      <option.icon size={23} />
                      <strong>{option.title}</strong>
                      <small>{option.text}</small>
                      {choices[choiceMode || "approach"] === option.id && (
                        <span className="decision-check">
                          <Check size={12} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <button
                  className="button primary full"
                  disabled={choices.setlist.length < MIN_SETLIST}
                  onClick={() => {
                    if (sound) void unlockAudio();
                    setStarted(true);
                    setDecisionPending(false);
                    setRunning(true);
                  }}
                >
                  <Play size={16} />
                  {!started
                    ? "Take the stage"
                    : checkpoint === 1
                      ? "Cue the band"
                      : "Bring it home"}
                </button>
              </div>
            ) : (
              <div className="performance-commentary">
                <span className="equalizer" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <div>
                  <strong>
                    {progress < 32
                      ? "The surdos kick in. Heads start nodding."
                      : progress < 66
                        ? choices.cue === "solo"
                          ? "A solo rises over the rhythm. The band gives it space."
                          : choices.cue === "crowd"
                            ? "Your call. Their response. The whole park finds the beat."
                            : "The rhythm section locks in. One band, one heartbeat."
                        : choices.finale === "encore"
                          ? "One more tune. Every last drop of energy."
                          : "Eyes on the leader. One final break. Make it count."}
                  </strong>
                  <p>
                    {running
                      ? "Watch the show. Your next conducting moment is coming up."
                      : "The show is paused. Resume when you’re ready."}
                  </p>
                </div>
              </div>
            )}
            {!started && (
              <div className="live-setlist" ref={setlistRef}>
                <Repertoire
                  week={game.week}
                  members={stageMembers}
                  selected={choices.setlist}
                  onChange={(setlist) => setChoices((c) => ({ ...c, setlist }))}
                />
              </div>
            )}
            <div className="audience-controls">
              <span>
                Applause follows the show rating{!sound && " · sound is off"}
              </span>
              <label>
                <input
                  type="checkbox"
                  checked={cheeringEnabled}
                  onChange={(e) => setCheeringEnabled(e.target.checked)}
                />
                Cheering audio
              </label>
            </div>
            <div className="live-bottom">
              <small>
                Close to pause; reopen gig day to resume. Decisions affect the
                final result.
              </small>
              {started && (
                <button className="text-button" onClick={finish}>
                  Skip to result <ChevronRight size={14} />
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="error-text">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
function FlameIcon({ size = 24 }: { size?: number }) {
  return <Zap size={size} />;
}
