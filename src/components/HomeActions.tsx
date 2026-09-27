import { useState, type CSSProperties } from "react";
import {
  ArrowRight,
  AudioLines,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  Coffee,
  Drum,
  Flag,
  House,
  LockKeyhole,
  MapPin,
  Play,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import type { GameState } from "../game/engine";
import { isPlanning, weeklyCost } from "../game/engine";
import { money } from "../game/format";
import "./band-hq.css";

type Building = "rehearsal" | "band" | "kit" | "gigs";
const buildings = [
  { id: "rehearsal", name: "Rehearsal hall", icon: Drum, x: 50, y: 27 },
  { id: "band", name: "Clubhouse", icon: House, x: 24, y: 49 },
  { id: "kit", name: "Kit shed", icon: Wallet, x: 80, y: 53 },
  { id: "gigs", name: "Gig board", icon: Flag, x: 75, y: 79 },
] as const;
const focuses = [
  {
    id: "groove",
    name: "Groove",
    icon: AudioLines,
    detail: "Build skill",
    effect: "+2 active player skill · −8 energy",
  },
  {
    id: "showmanship",
    name: "Showmanship",
    icon: Sparkles,
    detail: "Lift spirits",
    effect: "+4 band morale · −8 energy",
  },
  {
    id: "rest",
    name: "Rest",
    icon: Coffee,
    detail: "Recover energy",
    effect: "+10 player energy · +2 band morale",
  },
] as const;

export default function HomeActions({
  game,
  onNavigate,
  onAdvance,
  onHelp,
  onRehearsal,
  onRunRehearsal,
}: {
  game: GameState;
  onNavigate: (page: string) => void;
  onAdvance: () => void;
  onHelp: () => void;
  onRehearsal?: (focus: GameState["rehearsal"]) => void;
  onRunRehearsal?: () => void;
}) {
  const [selected, setSelected] = useState<Building>("rehearsal");
  const planning = isPlanning(game);
  const due = game.gigs.filter((gig) => gig.booked && gig.week <= game.week);
  const rehearsed = game.rehearsedWeek === game.week;
  const offers = game.gigs.filter((gig) => !gig.booked).length;
  const active = game.members.filter((member) => member.status === "active");
  const played = game.history.filter((gig) => gig.week === game.week).length;
  const current = buildings.find((building) => building.id === selected)!;
  const CurrentIcon = current.icon;
  const canRehearse =
    planning && !game.gameOver && !rehearsed && game.bank >= 80;
  const focusLocked = !planning || !!game.gameOver || rehearsed;
  const status = game.gameOver
    ? "Season complete"
    : planning
      ? "Planning"
      : due.length
        ? "Gig events"
        : "Week complete";
  const rehearsalNote = game.gameOver
    ? "Your season is complete. Explore the headquarters and your band’s story."
    : rehearsed
      ? "Session complete. Your next rehearsal opens next week."
      : !planning
        ? "Plans are locked for this week. Rehearsals open next week."
        : game.bank < 80
          ? "You need £80 in the band fund to hire the hall."
          : "One session this week · Hall and tutor: £80";
  const buildingDetails = {
    rehearsal: rehearsed ? "Session complete" : "Train the band",
    band: `${active.length} active players`,
    kit: `Kit level ${game.upgrades.kit} / 3`,
    gigs: due.length ? `${due.length} due this week` : `${offers} invitations`,
  };

  return (
    <section className="home-actions band-hq" aria-labelledby="band-hq-title">
      <div className="hq-map-heading">
        <div>
          <span className="hq-eyebrow">YOUR HOME BASE</span>
          <h2 id="band-hq-title">Band headquarters</h2>
        </div>
        <button
          className="hq-guide"
          onClick={onHelp}
          aria-label="Open game guide"
        >
          <CircleHelp size={18} />
          <span>How to play</span>
        </button>
      </div>
      <div className="hq-map" role="group" aria-label="Headquarters buildings">
        <img
          className="hq-map-art"
          src="/art/band-hq.webp"
          alt=""
          width="1448"
          height="1086"
          fetchPriority="high"
          draggable="false"
        />
        <div className="hq-map-shade" aria-hidden="true" />
        <div className="hq-map-status">
          <span className="hq-status-light" />
          Week {game.week} <span>·</span> {status}
        </div>
        <span className="hq-map-compass" aria-hidden="true">
          N<span>✧</span>
        </span>
        {buildings.map((building) => (
          <button
            key={building.id}
            className={`hq-building hq-building-${building.id}${selected === building.id ? " is-selected" : ""}`}
            style={
              {
                "--map-x": `${building.x}%`,
                "--map-y": `${building.y}%`,
              } as CSSProperties
            }
            onClick={() => setSelected(building.id)}
            aria-pressed={selected === building.id}
            aria-controls="hq-command-panel"
            aria-label={`Select ${building.name}`}
          >
            <span className="hq-building-ring" aria-hidden="true" />
            <span className="hq-building-name">
              <building.icon size={15} aria-hidden="true" />
              {building.name}
              {selected === building.id ? (
                <span className="hq-selected-dot" aria-hidden="true" />
              ) : null}
            </span>
            <span className="hq-building-detail">
              {buildingDetails[building.id]}
            </span>
          </button>
        ))}
        <div className="hq-map-caption" aria-hidden="true">
          <MapPin size={12} /> Glasgow · Scotland
        </div>
      </div>
      <div
        className="hq-command-panel"
        id="hq-command-panel"
        role="region"
        aria-labelledby="hq-command-title"
      >
        <div className="hq-command-heading">
          <span className="hq-command-icon" aria-hidden="true">
            <CurrentIcon size={25} strokeWidth={1.5} />
          </span>
          <div>
            <span className="hq-eyebrow">SELECTED BUILDING</span>
            <h3 id="hq-command-title">{current.name}</h3>
          </div>
          <span className="hq-command-badge">
            {selected === "rehearsal"
              ? rehearsed
                ? "Done this week"
                : "1 session / week"
              : selected === "band"
                ? `${game.members.length} members`
                : selected === "kit"
                  ? money(game.bank)
                  : `${offers} open`}
          </span>
        </div>
        {selected === "rehearsal" ? (
          <div className="hq-building-commands">
            <p className="hq-command-description">
              Great shows start here. Choose what the band works on.
            </p>
            <div
              className="hq-focuses"
              role="group"
              aria-label="Rehearsal focus"
            >
              {focuses.map((focus) => (
                <button
                  key={focus.id}
                  className={`hq-focus${game.rehearsal === focus.id ? " is-selected" : ""}`}
                  aria-pressed={game.rehearsal === focus.id}
                  disabled={focusLocked || !onRehearsal}
                  onClick={() => onRehearsal?.(focus.id)}
                  aria-label={focus.name}
                >
                  <focus.icon size={23} strokeWidth={1.6} />
                  <strong>{focus.name}</strong>
                  <span>{focus.detail}</span>
                  {game.rehearsal === focus.id ? (
                    <Check className="hq-focus-check" size={12} />
                  ) : null}
                </button>
              ))}
            </div>
            <p className="hq-focus-effect" aria-live="polite">
              {focuses.find((focus) => focus.id === game.rehearsal)?.effect}
            </p>
            <div className="hq-rehearse-row">
              <button
                className="hq-action hq-action-primary"
                disabled={!canRehearse || !onRunRehearsal}
                onClick={onRunRehearsal}
                aria-label={
                  rehearsed ? "Session complete" : "Run rehearsal · £80"
                }
              >
                {rehearsed ? <Check size={18} /> : <Drum size={18} />}
                {rehearsed ? "Session complete" : "Rehearse · £80"}
              </button>
              <button
                className="hq-text-action"
                onClick={() => onNavigate("rehearsal")}
                aria-label="Rehearse"
              >
                Rehearsal room <ChevronRight size={16} />
              </button>
            </div>
            <p className="hq-action-note" aria-live="polite">
              {rehearsalNote}
            </p>
          </div>
        ) : selected === "band" ? (
          <div className="hq-building-commands">
            <p className="hq-command-description">
              Your people make the sound. Recruit new players and train the next
              generation of the band.
            </p>
            <div className="hq-roster-preview" aria-label="Band availability">
              <div className="hq-player-tokens" aria-hidden="true">
                {game.members.slice(0, 6).map((member) => (
                  <span key={member.id} style={{ background: member.color }}>
                    {member.name.charAt(0)}
                  </span>
                ))}
              </div>
              <div>
                <strong>{active.length} ready to play</strong>
                <span>
                  {
                    game.members.filter(
                      (member) => member.status === "training",
                    ).length
                  }{" "}
                  in training ·{" "}
                  {
                    game.members.filter((member) => member.status === "injured")
                      .length
                  }{" "}
                  recovering
                </span>
              </div>
            </div>
            <button
              className="hq-action hq-action-primary"
              onClick={() => onNavigate("band")}
            >
              <Users size={18} /> Manage band <ArrowRight size={17} />
            </button>
            <p className="hq-action-note">
              Recruit, cross-train and meet every player.
            </p>
          </div>
        ) : selected === "kit" ? (
          <div className="hq-building-commands">
            <p className="hq-command-description">
              Keep the drums sounding good and the wheels turning. A little
              investment goes a long way.
            </p>
            <div className="hq-upgrade-preview" aria-label="Current upgrades">
              {(["kit", "transport", "promotion"] as const).map((upgrade) => (
                <div key={upgrade}>
                  <span>{upgrade}</span>
                  <strong>
                    Level {game.upgrades[upgrade]} <small>/ 3</small>
                  </strong>
                  <span className="hq-upgrade-pips" aria-hidden="true">
                    {[1, 2, 3].map((level) => (
                      <i
                        key={level}
                        className={
                          game.upgrades[upgrade] >= level ? "is-filled" : ""
                        }
                      />
                    ))}
                  </span>
                </div>
              ))}
            </div>
            <button
              className="hq-action hq-action-primary"
              onClick={() => onNavigate("finances")}
            >
              <Wallet size={18} /> Manage funds <ArrowRight size={17} />
            </button>
            <p className="hq-action-note">
              {money(weeklyCost(game))} upkeep when the week closes.
            </p>
          </div>
        ) : (
          <div className="hq-building-commands">
            <p className="hq-command-description">
              Find your next crowd. Choose a booking, set the repertoire and
              give them something to dance to.
            </p>
            {due.length ? (
              <div className="hq-next-gig">
                <CalendarDays size={24} aria-hidden="true" />
                <div>
                  <span>UP NEXT THIS WEEK</span>
                  <strong>{due[0].name}</strong>
                  <small>
                    {due[0].day} · {due[0].location}
                  </small>
                </div>
                <span className="hq-gig-fee">{money(due[0].fee)}</span>
              </div>
            ) : (
              <div className="hq-next-gig">
                <Flag size={24} aria-hidden="true" />
                <div>
                  <strong>No gigs due this week</strong>
                  <small>{offers} open invitations to explore.</small>
                </div>
              </div>
            )}
            <div className="hq-gig-actions">
              <button
                className="hq-action hq-action-primary"
                onClick={() => onNavigate("offers")}
              >
                <CalendarDays size={18} /> Book gigs
              </button>
              <button
                className="hq-action hq-action-secondary"
                onClick={() => onNavigate("week")}
              >
                <Play size={17} /> View this week
              </button>
            </div>
            <p className="hq-action-note">
              {played} {played === 1 ? "show" : "shows"} played this week ·{" "}
              {due.length} {due.length === 1 ? "gig" : "gigs"} remaining.
            </p>
          </div>
        )}
      </div>
      <div className="hq-turn-footer">
        <div className="hq-turn-copy">
          <span className="hq-eyebrow">
            {game.gameOver ? "YOUR SEASON" : `WEEK ${game.week}`}
          </span>
          <strong>
            {game.gameOver
              ? "What a journey."
              : planning
                ? due[0]?.name || "Ready when you are."
                : due.length
                  ? due[0].name
                  : "Take a breath. Then go again."}
          </strong>
          <span>
            {game.gameOver
              ? "Explore the band report below."
              : planning
                ? due.length
                  ? `Finish planning to play ${due.length} booked ${due.length === 1 ? "gig" : "gigs"}.`
                  : `${money(weeklyCost(game))} upkeep · then week ${game.week + 1}`
                : due.length
                  ? "Plans locked · take the band on stage."
                  : `${money(weeklyCost(game))} upkeep · recover energy & progress training`}
          </span>
          {played > 0 && (
            <span>
              {played} {played === 1 ? "show" : "shows"} played this week
            </span>
          )}
        </div>
        <button
          className="hq-advance"
          onClick={onAdvance}
          disabled={!!game.gameOver}
          aria-label={
            game.gameOver
              ? "Season complete"
              : planning
                ? "Finish weekly turn"
                : due.length
                  ? "Play next gig"
                  : "Start next week"
          }
        >
          {game.gameOver ? (
            <LockKeyhole size={20} />
          ) : due.length && !planning ? (
            <Play size={20} fill="currentColor" />
          ) : (
            <ArrowRight size={22} />
          )}
          {game.gameOver
            ? "Season complete"
            : planning
              ? "Finish weekly turn"
              : due.length
                ? "Play next gig"
                : "Start next week"}
        </button>
      </div>
    </section>
  );
}
