import Week, { type WeekProps } from "./Week";
import { useState, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Drum,
  Flag,
  House,
  MapPin,
  Play,
  Users,
  Wallet,
} from "lucide-react";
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
export default function HomeActions(props: WeekProps) {
  const { game, onNavigate } = props;
  const [selected, setSelected] = useState<Building>("rehearsal");
  const planning = isPlanning(game);
  const due = game.gigs.filter((gig) => gig.booked && gig.week <= game.week);
  const rehearsed = game.rehearsedWeek === game.week;
  const offers = game.gigs.filter((gig) => !gig.booked).length;
  const active = game.members.filter((member) => member.status === "active");
  const played = game.history.filter((gig) => gig.week === game.week).length;
  const current = buildings.find((building) => building.id === selected)!;
  const CurrentIcon = current.icon;
  const status = game.gameOver
    ? "Season complete"
    : planning
      ? "Planning"
      : due.length
        ? "Gig events"
        : "Week complete";
  const buildingDetails = {
    rehearsal: rehearsed ? "Session complete" : "Train the band",
    band: `${active.length} active players`,
    kit: `Kit level ${game.upgrades.kit} / 3`,
    gigs: due.length ? `${due.length} due this week` : `${offers} invitations`,
  };

  return (
    <div className="home-actions">
      <Week {...props} />
      <section className="band-hq" aria-labelledby="band-hq-title">
        <div className="hq-map-heading">
          <div>
            <span className="hq-eyebrow">YOUR HOME BASE</span>
            <h2 id="band-hq-title">Band headquarters</h2>
          </div>
        </div>
        <div
          className="hq-map"
          role="group"
          aria-label="Headquarters buildings"
        >
          <img
            className="hq-map-art"
            src="/art/band-hq.webp"
            alt=""
            width="1448"
            height="1086"
            loading="lazy"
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
                {rehearsed
                  ? "The band’s done for this week."
                  : "Practise a tune or rest before the next show."}
              </p>
              <button
                className="hq-action hq-action-primary"
                onClick={() => onNavigate("rehearsal")}
              >
                <Drum size={18} />
                Open rehearsal room <ArrowRight size={18} />
              </button>
              <button
                className="hq-text-action"
                onClick={() =>
                  document
                    .getElementById("practice")
                    ?.scrollIntoView({ block: "center" })
                }
              >
                Weekly focus <ChevronRight size={18} />
              </button>
            </div>
          ) : selected === "band" ? (
            <div className="hq-building-commands">
              <p className="hq-command-description">
                Your people make the sound. Recruit new players and train the
                next generation of the band.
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
                      game.members.filter(
                        (member) => member.status === "injured",
                      ).length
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
      </section>
    </div>
  );
}
