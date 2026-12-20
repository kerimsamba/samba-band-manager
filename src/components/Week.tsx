import {
  ArrowRight,
  AudioLines,
  CalendarDays,
  Check,
  ChevronRight,
  Coffee,
  Drum,
  Heart,
  MapPin,
  MessageCircle,
  Play,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import type { GameState, Gig } from "../game/engine";
import {
  CHRISTMAS_BUSK_ID,
  getReadiness,
  isPlanning,
  weeklyCost,
} from "../game/engine";
import { crowdRequest, following } from "../game/requests";
import { effectText, storyFor, type Reply } from "../game/stories";
import { getBandAbility } from "../game/repertoire";
import { money } from "../game/format";
import { Avatar, Meter } from "./ui";

export interface WeekProps {
  game: GameState;
  onAdvance: () => void;
  onNavigate: (page: string) => void;
  onBook: (gig: Gig) => void;
  onReply: (reply: Reply) => void;
  onRehearsal: (focus: GameState["rehearsal"]) => void;
  onRunRehearsal: () => void;
}

const focuses = [
  {
    id: "groove",
    name: "Groove",
    icon: AudioLines,
    detail: "+2 skill",
    cost: "−8 energy · +2 spirit",
  },
  {
    id: "showmanship",
    name: "Showmanship",
    icon: Sparkles,
    detail: "+4 spirit",
    cost: "−8 energy",
  },
  {
    id: "rest",
    name: "Rest",
    icon: Coffee,
    detail: "+10 energy",
    cost: "+2 spirit",
  },
] as const;

function Practice({
  game,
  onNavigate,
  onRehearsal,
  onRunRehearsal,
}: WeekProps) {
  const active = game.members.filter((m) => m.status === "active");
  const energy = Math.round(
    active.reduce((sum, m) => sum + m.energy, 0) / Math.max(1, active.length),
  );
  const done = game.rehearsedWeek === game.week;
  const locked = done || !isPlanning(game) || !!game.gameOver;
  return (
    <section className="week-panel practice" id="practice">
      <div className="week-head">
        <h3>
          <Drum /> Rehearsal
        </h3>
        <button onClick={() => onNavigate("rehearsal")} aria-label="Rehearse">
          Tune library <ChevronRight />
        </button>
      </div>
      <div className="player-condition">
        <span>
          <AudioLines />
          Skill <b>{getBandAbility(active)}</b>
        </span>
        <span>
          <Zap />
          Energy <b>{energy}%</b>
        </span>
        <span>
          <Heart />
          Spirit <b>{game.morale}%</b>
        </span>
      </div>
      <div className="focus-options" role="group" aria-label="Rehearsal focus">
        {focuses.map((f) => (
          <button
            key={f.id}
            disabled={locked}
            aria-pressed={game.rehearsal === f.id}
            onClick={() => onRehearsal(f.id)}
          >
            <f.icon size={22} />
            {f.name}
            <small>{f.detail}</small>
          </button>
        ))}
      </div>
      <div className="practice-run">
        <span aria-live="polite">
          {done
            ? "Next session opens next week"
            : locked
              ? "Planning closed"
              : game.bank < 80
                ? "You need £80 to hire the hall"
                : focuses.find((f) => f.id === game.rehearsal)?.cost}
        </span>
        <button disabled={locked || game.bank < 80} onClick={onRunRehearsal}>
          {done ? (
            <>
              <Check size={16} /> Session complete
            </>
          ) : (
            "Run rehearsal · £80"
          )}
        </button>
      </div>
    </section>
  );
}

function Chat({ game, onReply, onNavigate }: WeekProps) {
  const story = storyFor(game.week);
  const member =
    game.members[
      (game.week + 1) % Math.max(1, Math.min(30, game.members.length))
    ];
  const recent = game.events.slice(0, 2);
  const answered = game.reply && story?.[game.reply];
  return (
    <section className="week-panel chat">
      <div className="week-head">
        <h3>
          <MessageCircle />
          Band chat
        </h3>
        <button
          onClick={() => onNavigate("news")}
          aria-label="Open band journal"
        >
          Journal <ChevronRight />
        </button>
      </div>
      {story && member && (isPlanning(game) || answered) && !game.gameOver ? (
        <>
          <div className="conversation">
            <Avatar member={member} />
            <div>
              <strong>{member.name}</strong> <small>{member.instrument}</small>
              <p>{answered ? answered.reply : story.text}</p>
            </div>
          </div>
          {answered ? (
            <p className="chat-result" role="status">
              <Check />
              {answered.label} · {effectText(answered.effect)}
            </p>
          ) : (
            <div className="replies">
              {(["a", "b"] as const).map((key) => {
                const { label, effect } = story[key];
                return (
                  <button
                    key={key}
                    onClick={() => onReply(key)}
                    disabled={
                      game.bank + (effect.bank ?? 0) < 0 ||
                      game.reputation + (effect.reputation ?? 0) <= 0
                    }
                  >
                    {label}
                    <small>{effectText(effect)}</small>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        recent.map((e) => (
          <div className="chat-item" key={e.id}>
            <strong>{e.title}</strong>
            <p>{e.text}</p>
          </div>
        ))
      )}
    </section>
  );
}

function Diary({ game, onBook, onNavigate }: WeekProps) {
  const gigs = game.gigs
    .filter(
      (g) =>
        g.week >= game.week &&
        (!g.booked || g.week > game.week) &&
        (g.id !== CHRISTMAS_BUSK_ID || game.week >= 49),
    )
    .sort((a, b) => a.week - b.week)
    .slice(0, 3);
  const { current, next } = following(game.fans);
  return (
    <>
      <section className="week-panel">
        <div className="week-head">
          <h3>
            <CalendarDays />
            Gig diary
          </h3>
          <button onClick={() => onNavigate("gigs")}>
            Calendar <ChevronRight />
          </button>
        </div>
        {gigs.length === 0 && <p>No more bookings on the horizon.</p>}
        {gigs.map((g) => {
          const clash = game.gigs.some(
            (other) =>
              other.booked && other.week === g.week && other.day === g.day,
          );
          return (
            <div className="booking" key={g.id}>
              <span>
                WK <b>{g.week}</b>
              </span>
              <div>
                <strong>{g.name}</strong>
                <small>
                  {g.day} · {g.location} · {money(g.fee)}
                </small>
              </div>
              <button
                aria-label={
                  g.booked
                    ? "Booked"
                    : clash
                      ? "Day taken"
                      : `Book ${g.name} week ${g.week}`
                }
                disabled={!isPlanning(game) || !!game.gameOver || clash}
                onClick={() => onBook(g)}
              >
                {g.booked
                  ? "Booked"
                  : clash
                    ? "Day taken"
                    : g.week === game.week
                      ? "Book now"
                      : "Book"}
              </button>
            </div>
          );
        })}
      </section>
      <section className="week-panel following">
        <div className="week-head">
          <h3>
            <Trophy />
            Your following
          </h3>
          <b>
            {game.successfulGigs} / {game.totalGigs} successful gigs
          </b>
        </div>
        <h2>{current.name}</h2>
        <span>
          {game.fans.toLocaleString("en-GB")} fans{" "}
          {current.share > 0 && `· +${current.share}% on the door`}
        </span>
        <Meter
          value={
            next
              ? (100 * (game.fans - current.fans)) / (next.fans - current.fans)
              : 100
          }
        />
        <p>
          {next
            ? `Reach ${next.fans.toLocaleString("en-GB")} fans to become ${next.name} and earn an extra ${next.share}% of the fee at successful shows.`
            : "Top billing. Keep 1,400 fans to hold on to your 20% bonus."}
        </p>
      </section>
    </>
  );
}

export default function Week(props: WeekProps) {
  const { game, onAdvance, onNavigate } = props;
  const planning = isPlanning(game);
  const due = game.gigs.filter((g) => g.booked && g.week <= game.week);
  const gig = due[0];
  const played = game.history.filter((g) => g.week === game.week);
  const ready = gig && getReadiness(game, gig);
  const request = gig && crowdRequest(gig);
  const pay = played.reduce((sum, g) => sum + g.pay - g.cost, 0);
  const offers = game.gigs.filter((g) => !g.booked && g.week === game.week);
  const label = planning
    ? "Finish weekly turn"
    : gig
      ? "Play next gig"
      : "Start next week";
  return (
    <>
      <section className="bill">
        <img src="/art/parade.jpg" alt="" fetchPriority="high" />
        <div className="bill-copy">
          <div className="bill-kicker">
            <span>
              <Ticket size={16} />
              {game.gameOver
                ? "Season over"
                : gig
                  ? "Next gig"
                  : planning
                    ? "Free week"
                    : "Week complete"}
            </span>
            {gig && !game.gameOver ? gig.day : `Week ${game.week}`}
            {due.length > 1 && !game.gameOver && ` · ${due.length} to play`}
          </div>
          <h2>
            {game.gameOver
              ? `${game.totalGigs} shows together`
              : gig?.name ||
                (planning ? "The diary’s open" : `${money(pay)} after travel`)}
          </h2>
          {game.gameOver ? (
            <p>
              {game.successfulGigs} successful shows · {game.fans} fans
            </p>
          ) : (
            <>
              {gig ? (
                <div className="bill-facts">
                  <span>
                    <MapPin />
                    {gig.location}
                  </span>
                  <span>
                    <Users />
                    {gig.capacity.toLocaleString("en-GB")}
                  </span>
                  <b>{money(gig.fee)} fee</b>
                </div>
              ) : (
                <p>
                  {planning
                    ? offers.length
                      ? `${offers.length} open ${offers.length === 1 ? "invitation expires" : "invitations expire"} this week. Book before advancing.`
                      : "Train the band or line up your next show."
                    : "Planning reopens next week."}{" "}
                  Upkeep {money(weeklyCost(game))}.
                </p>
              )}
              <div className="bill-actions">
                <button onClick={onAdvance} aria-label={label}>
                  {gig ? (
                    <Play size={17} fill="currentColor" />
                  ) : (
                    <ArrowRight size={19} />
                  )}
                  {gig && planning ? "Finish week & play" : label}
                </button>
                {gig ? (
                  <button
                    className="forecast"
                    onClick={() => onNavigate("week")}
                  >
                    <span>{ready.confidence}%</span> lineup chance{" "}
                    <ChevronRight size={15} />
                  </button>
                ) : (
                  planning && (
                    <button
                      className="forecast"
                      onClick={() => onNavigate("offers")}
                    >
                      Find a gig <ChevronRight size={15} />
                    </button>
                  )
                )}
              </div>
            </>
          )}
        </div>
      </section>
      {request && !game.gameOver && (
        <div className="crowd-strip">
          <Sparkles />
          <strong>Crowd request</strong>
          <span>
            Play <b>{request.tune.title}</b> and choose “{request.call}”
          </span>
          <b>+{request.bonus} fans on success</b>
        </div>
      )}
      {played.length > 0 && (
        <p className="week-recap">
          {played.length} {played.length === 1 ? "show" : "shows"} played this
          week · {played.map((g) => g.outcome).join(" · ")}
        </p>
      )}
      <div className="week-grid">
        <Chat {...props} />
        <Practice {...props} />
        <Diary {...props} />
      </div>
    </>
  );
}
