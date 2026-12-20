import { memo, useMemo, useId, type CSSProperties } from "react";
import "./gig-stage.css";
import type { Member } from "../game/engine";

type GigStageProps = {
  members: readonly Member[];
  energy?: number;
  playing?: boolean;
  mode?: "festival" | "rehearsal";
  progress?: number;
  compact?: boolean;
  spotlight?: string;
  crowdReaction?: "quiet" | "clapping" | "cheering";
};

type Instrument =
  "surdo" | "caixa" | "repinique" | "tamborim" | "agogo" | "chocalho";
type Musician = {
  id?: string;
  name?: string;
  x: number;
  y: number;
  scale: number;
  instrument: Instrument;
  skin: string;
  shirt: string;
  hair: string;
  hairstyle: "curls" | "crop" | "bob" | "bun" | "cap";
  accessory?: "glasses" | "earrings" | "beard";
};

const ink = "#263429";
const cream = "#fff2d4";
const clamp = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

// Larger drums at the back, staggered between the smaller front-row instruments.
const musicians: Musician[] = [
  {
    x: 269,
    y: 215,
    scale: 0.94,
    instrument: "surdo",
    skin: "#d99b73",
    shirt: "#cdec81",
    hair: "#3a283c",
    hairstyle: "cap",
  },
  {
    x: 389,
    y: 210,
    scale: 0.94,
    instrument: "repinique",
    skin: "#e4ad89",
    shirt: "#b9a3e8",
    hair: "#824535",
    hairstyle: "cap",
    accessory: "beard",
  },
  {
    x: 509,
    y: 215,
    scale: 0.94,
    instrument: "surdo",
    skin: "#bd805f",
    shirt: "#ffcf7e",
    hair: "#4a2939",
    hairstyle: "bun",
    accessory: "earrings",
  },
  {
    x: 629,
    y: 220,
    scale: 0.94,
    instrument: "repinique",
    skin: "#edba96",
    shirt: "#b9a3e8",
    hair: "#593138",
    hairstyle: "crop",
    accessory: "beard",
  },
  {
    x: 209,
    y: 285,
    scale: 1.02,
    instrument: "agogo",
    skin: "#8f543e",
    shirt: "#ffb6bd",
    hair: "#392440",
    hairstyle: "bun",
    accessory: "earrings",
  },
  {
    x: 329,
    y: 279,
    scale: 1.02,
    instrument: "tamborim",
    skin: "#ce906b",
    shirt: "#cdec81",
    hair: "#57353e",
    hairstyle: "curls",
    accessory: "glasses",
  },
  {
    x: 449,
    y: 276,
    scale: 1.03,
    instrument: "caixa",
    skin: "#87513c",
    shirt: "#ffb6bd",
    hair: "#24233b",
    hairstyle: "curls",
    accessory: "glasses",
  },
  {
    x: 569,
    y: 280,
    scale: 1.02,
    instrument: "chocalho",
    skin: "#744638",
    shirt: "#ffcf7e",
    hair: "#24233b",
    hairstyle: "crop",
  },
  {
    x: 689,
    y: 287,
    scale: 0.99,
    instrument: "tamborim",
    skin: "#ad7456",
    shirt: "#ffb6bd",
    hair: "#29263c",
    hairstyle: "bob",
    accessory: "earrings",
  },
];

// Reuse the artwork, giving each member a stable appearance and their own instrument.
function arrangeBand(members: readonly Member[]): Musician[] {
  const people = members
    .map((member) => {
      const hash = Array.from(member.id).reduce(
        (n, c) => (n * 31 + c.charCodeAt(0)) >>> 0,
        0,
      );
      const instrument: Instrument = [
        "Primeira",
        "Segunda",
        "Terceira",
      ].includes(member.instrument)
        ? "surdo"
        : (member.instrument.toLowerCase() as Instrument);
      return {
        ...musicians[hash % musicians.length],
        id: member.id,
        name: member.name,
        instrument,
      };
    })
    .sort(
      (a, b) =>
        Number(b.instrument === "surdo") - Number(a.instrument === "surdo"),
    );
  // Two spacious rows for a normal band; extra rows and smaller figures as it grows.
  const columns = Math.max(1, Math.ceil(Math.sqrt(people.length * 2)));
  const rows = Math.ceil(people.length / columns);
  const scale = Math.min(1.02, 7 / columns, 2.7 / Math.max(1, rows));
  return people.map((person, index) => {
    const row = Math.floor(index / columns);
    const count = Math.min(columns, people.length - row * columns);
    const spacing = Math.min(120, 640 / columns);
    return {
      ...person,
      scale,
      x: 450 + ((index % columns) - (count - 1) / 2) * spacing,
      y: rows <= 1 ? 270 : 210 + row * (100 / (rows - 1)),
    };
  });
}

const audience = Array.from({ length: 31 }, (_, i) => ({
  x: 24 + ((i * 137) % 850),
  y: 435 + ((i * 19) % 59),
  scale: 0.66 + (i % 4) * 0.11,
  skin: ["#915a44", "#d99b73", "#b77b5c", "#edba96", "#734637"][i % 5],
  shirt: ["#cdec81", "#ffb6bd", "#b9a3e8", "#ffcf7e", "#f4e2c9", "#78b7ad"][
    i % 6
  ],
  variant: i % 3,
  delay: `${-i * 0.19}s`,
})).sort((a, b) => a.y - b.y);

function Hair({ person }: { person: Musician }) {
  if (person.hairstyle === "curls")
    return (
      <g fill={person.hair} stroke={ink} strokeWidth="1.4">
        {[
          [-16, -6],
          [-13, -16],
          [-4, -20],
          [6, -19],
          [15, -12],
          [17, -3],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="7" />
        ))}
        <path d="M-17-7Q-3-21 17-7L12-17-9-20Z" />
      </g>
    );
  if (person.hairstyle === "cap")
    return (
      <g stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
        <path d="M-18-4Q-21-25 0-23Q17-23 19-6Z" fill={person.shirt} />
        <path d="M-19-5Q4-13 27-6L28-1Q6-5-18 1Z" fill={cream} />
        <path d="M-2-22Q5-15 3-10" fill="none" opacity=".3" />
      </g>
    );
  return (
    <g fill={person.hair} stroke={ink} strokeWidth="1.5">
      {person.hairstyle === "bun" && <circle cx="9" cy="-24" r="11" />}
      <path
        d={
          person.hairstyle === "bob"
            ? "M-18 13Q-28-24 0-24Q29-23 20 19L13 15 14-4Q1-4-5-13Q-10-5-16-3L-11 16Z"
            : "M-18 1Q-23-23 0-23Q23-23 19 2L12-8Q0-4-6-13Q-10-5-18 1Z"
        }
      />
      {person.hairstyle === "bun" && (
        <path
          d="M-8-19Q3-24 15-17"
          fill="none"
          stroke={person.shirt}
          strokeWidth="4"
        />
      )}
    </g>
  );
}

function Drum({
  type,
  color,
}: {
  type: "surdo" | "caixa" | "repinique";
  color: string;
}) {
  const bass = type === "surdo";
  const snare = type === "caixa";
  const width = bass ? 31 : snare ? 30 : 23;
  const top = bass ? 58 : 59;
  const bottom = bass ? 110 : snare ? 82 : 99;
  return (
    <g
      className={`gig-instrument gig-instrument--${type}`}
      stroke={ink}
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path
        d={`M-${width} ${top}V${bottom}Q0 ${bottom + 15} ${width} ${bottom}V${top}Z`}
        fill={color}
      />
      <path
        d={`M3 ${top + 5}V${bottom + 6}Q18 ${bottom + 5} ${width - 3} ${bottom - 1}V${top + 3}Z`}
        fill={ink}
        opacity=".12"
        stroke="none"
      />
      {[-0.76, -0.36, 0.36, 0.76].map((position) => (
        <path
          key={position}
          d={`M${width * position} ${top + 4}V${bottom + 3}`}
          stroke={cream}
          strokeWidth="2.5"
        />
      ))}
      <path
        d={`M-${width} ${bottom - 3}Q0 ${bottom + 10} ${width} ${bottom - 3}`}
        fill="none"
        stroke="#e9e2e7"
        strokeWidth="4"
      />
      <ellipse cy={top} rx={width} ry="10" fill={cream} strokeWidth="3" />
      <ellipse
        cy={top - 1}
        rx={width - 5}
        ry="6"
        fill="#e5d3b5"
        stroke="none"
      />
      <path
        d={`M-${width - 8} ${top - 2}Q0 ${top - 7} ${width - 8} ${top - 2}`}
        stroke="white"
        opacity=".75"
        fill="none"
        strokeWidth="2"
      />
      {bass && (
        <g transform="translate(0 88)" strokeWidth="1.5">
          <circle r="10" fill={cream} />
          <path d="M-5 1 0-6 5 1 0 6Z" fill={ink} />
        </g>
      )}
      {snare && (
        <path
          d="M-20 73 20 76M-20 77 20 72"
          fill="none"
          stroke="#f9eada"
          strokeWidth="1"
        />
      )}
    </g>
  );
}

function HandsAndInstrument({ person }: { person: Musician }) {
  const arm = {
    fill: "none",
    stroke: person.skin,
    strokeWidth: 10,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (person.instrument === "chocalho")
    return (
      <g className="gig-shaker">
        <path d="M-19 32-33 46-31 20M19 32 33 46 31 20" {...arm} />
        <g stroke={ink} strokeWidth="2" transform="rotate(-7 0 22)">
          <rect
            x="-36"
            y="3"
            width="72"
            height="27"
            rx="5"
            fill={person.shirt}
          />
          <rect x="-29" y="8" width="58" height="17" rx="1" fill="#614c72" />
          {[-21, -7, 7, 21].map((x) => (
            <g key={x}>
              <path d={`M${x} 7V26`} stroke={cream} strokeWidth="1" />
              <ellipse cx={x} cy="13" rx="6" ry="3" fill="#f5f0e6" />
              <ellipse cx={x} cy="21" rx="6" ry="3" fill="#c7c4d0" />
            </g>
          ))}
          <path
            d="M-34 9V24M34 9V24"
            stroke={person.skin}
            strokeWidth="8"
            strokeLinecap="round"
          />
        </g>
      </g>
    );
  if (person.instrument === "agogo")
    return (
      <>
        <path d="M-19 33-27 50-6 49" {...arm} />
        <g
          transform="rotate(-16 3 40)"
          stroke={ink}
          strokeWidth="2"
          strokeLinejoin="round"
        >
          <path
            d="M-6 48V25Q-6 16 7 18L17 34"
            fill="none"
            stroke="#b7c1d2"
            strokeWidth="4"
          />
          <path d="M-10 21-18 47Q-7 53 3 47L-2 21Z" fill="#f3c563" />
          <path d="M10 25 7 57Q18 63 30 55L18 22Z" fill="#e3ab4d" />
          <path d="M-17 46Q-7 43 2 47M8 55Q18 51 29 55" fill="none" />
        </g>
        <g className="gig-playing-arm gig-playing-arm--right">
          <path d="M19 32 32 44 22 17" {...arm} />
          <path
            d="M22 17 3 0"
            stroke={cream}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      </>
    );
  if (person.instrument === "tamborim")
    return (
      <>
        <path d="M-19 32-32 43-23 23" {...arm} />
        <g className="gig-tamborim" transform="rotate(-22 -19 23)">
          <ellipse
            cx="-19"
            cy="24"
            rx="17"
            ry="12"
            fill={person.shirt}
            stroke={ink}
            strokeWidth="2.5"
          />
          <ellipse
            cx="-19"
            cy="20"
            rx="17"
            ry="12"
            fill={cream}
            stroke={ink}
            strokeWidth="2.5"
          />
          <ellipse
            cx="-19"
            cy="20"
            rx="12"
            ry="8"
            fill="none"
            stroke="#d7bf9e"
          />
        </g>
        <g className="gig-playing-arm gig-playing-arm--right">
          <path d="M19 32 27 43 10 15" {...arm} />
          <path
            d="M10 15-6-5M10 15-2-8M10 15 2-8"
            stroke={cream}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </>
    );
  return (
    <>
      <Drum
        type={person.instrument}
        color={
          person.instrument === "surdo"
            ? "#db8177"
            : person.instrument === "caixa"
              ? "#bfc4d4"
              : "#dcb875"
        }
      />
      <g className="gig-playing-arm gig-playing-arm--left">
        <path d="M-20 32-35 44-27 20" {...arm} />
        <path
          d="M-27 22-12 48"
          stroke={cream}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {person.instrument === "surdo" && (
          <ellipse
            cx="-11"
            cy="47"
            rx="5.5"
            ry="7"
            fill={cream}
            stroke={ink}
            strokeWidth="1.5"
            transform="rotate(-30 -11 47)"
          />
        )}
      </g>
      <g className="gig-playing-arm gig-playing-arm--right">
        <path
          d={
            person.instrument === "surdo"
              ? "M20 33 38 50 20 58"
              : "M20 32 34 42 27 20"
          }
          {...arm}
        />
        {person.instrument !== "surdo" && (
          <path
            d="M27 22 12 49"
            stroke={cream}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}
      </g>
      <g
        className="gig-hit-marks"
        fill="none"
        stroke={cream}
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path d="M-9 43-3 36M3 44 9 40M-18 39-19 33" />
      </g>
    </>
  );
}

function Performer({ person, index }: { person: Musician; index: number }) {
  return (
    <g transform={`translate(${person.x} ${person.y}) scale(${person.scale})`}>
      <ellipse cy="128" rx="37" ry="8" fill="#1b1632" opacity=".24" />
      <g
        className="gig-performer"
        data-member-id={person.id}
        data-instrument={person.instrument}
        data-row={person.y < 250 ? "back" : "front"}
        style={
          {
            "--person-delay": `${-index * 0.17}s`,
            "--person-sway": index % 2 ? "2deg" : "-2deg",
          } as CSSProperties
        }
      >
        <title>
          {person.name} · {person.instrument}
        </title>
        <path
          d="M-15 75-18 113-25 125M15 75 18 113 25 125"
          stroke={ink}
          strokeWidth="13"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M-19 108-21 118M19 108 21 118"
          stroke={cream}
          strokeWidth="9"
        />
        <path
          d="M-30 120Q-36 126-30 129H-14V120ZM14 120V129H33Q37 123 27 120Z"
          fill={person.shirt}
          stroke={ink}
          strokeWidth="2"
        />
        <path
          d="M-16 22Q-29 29-27 42L-20 45-20 83Q0 90 20 83L20 45 27 42Q28 29 16 22Z"
          fill={person.shirt}
          stroke={ink}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M-11 27Q-3 60-9 80M13 31Q15 50 19 65"
          stroke={ink}
          opacity=".12"
          strokeWidth="3"
          fill="none"
        />
        <path d="M-17 24 14 76" stroke={ink} strokeWidth="7" />
        <path d="M-17 24 14 76" stroke={cream} strokeWidth="3" />
        <path
          d="M-6 15V25Q0 31 6 25V15"
          fill={person.skin}
          stroke={ink}
          strokeWidth="1.5"
        />
        <g className="gig-performer-head">
          {person.hairstyle === "bob" && (
            <path
              d="M-20-7Q-24 13-20 23H20Q26 8 20-9Z"
              fill={person.hair}
              stroke={ink}
              strokeWidth="2"
            />
          )}
          <circle cx="-18" cy="2" r="4.5" fill={person.skin} />
          <circle cx="18" cy="2" r="4.5" fill={person.skin} />
          <path
            d="M-18-7Q-17-22 0-22Q18-21 18-6V6Q16 23 0 25Q-17 22-18 6Z"
            fill={person.skin}
            stroke={ink}
            strokeWidth="1.8"
          />
          <path
            d="M9 2Q15 8 9 15"
            stroke="#713f38"
            strokeWidth="2"
            opacity=".2"
            fill="none"
          />
          <Hair person={person} />
          <path
            d="M-11-3-5-4M5-4 11-3"
            stroke={person.hair}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M-8 2V4M8 2V4"
            stroke={ink}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M0 4-2 9H1"
            fill="none"
            stroke="#754838"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {person.accessory === "beard" && (
            <path
              d="M-14 11Q-10 23 0 24Q12 22 15 10L8 14Q0 10-8 14Z"
              fill={person.hair}
            />
          )}
          <path
            d="M-6 14Q0 22 6 14Z"
            fill={cream}
            stroke={ink}
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {person.accessory === "glasses" && (
            <g fill="none" stroke={ink} strokeWidth="1.8">
              <rect x="-14" y="-1" width="11" height="9" rx="3" />
              <rect x="3" y="-1" width="11" height="9" rx="3" />
              <path d="M-3 2H3M-18 0-14 1M14 1 18 0" />
            </g>
          )}
          {person.accessory === "earrings" && (
            <g fill="none" stroke="#f9d473" strokeWidth="2.5">
              <circle cx="-19" cy="9" r="3" />
              <circle cx="19" cy="9" r="3" />
            </g>
          )}
        </g>
        <HandsAndInstrument person={person} />
      </g>
    </g>
  );
}

function Audience({ active, power }: { active: boolean; power: number }) {
  return (
    <g className="gig-crowd">
      {audience.map((person, i) => {
        const cheers = active && power >= 0.7 && i % 3 !== 0;
        const claps = active && power >= 0.4 && !cheers;
        return (
          <g
            key={person.x}
            transform={`translate(${person.x} ${person.y}) scale(${person.scale})`}
          >
            <g
              className={`gig-crowd-person ${cheers ? "gig-crowd-person--cheering" : claps ? "gig-crowd-person--clapping" : "gig-crowd-person--listening"}`}
              style={{ "--crowd-delay": person.delay } as CSSProperties}
            >
              <ellipse cy="33" rx="16" ry="5" fill={ink} opacity=".18" />
              <path
                d="M-8 3Q-15 9-13 32H13Q15 9 8 3Z"
                fill={person.shirt}
                stroke={ink}
                strokeWidth="1.5"
              />
              <path
                d="M-7 31-8 43M7 31 8 43"
                stroke={ink}
                strokeWidth="6"
                strokeLinecap="round"
              />
              <g className="gig-crowd-arm gig-crowd-arm--left">
                <path
                  d={
                    cheers
                      ? "M-11 11-24-3-19-19"
                      : claps
                        ? "M-11 11-18 1-3-8"
                        : "M-11 11-15 24-10 29"
                  }
                  fill="none"
                  stroke={person.skin}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {cheers && (
                  <path
                    d="M-19-19-23-25M-19-19-16-26"
                    stroke={person.skin}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                )}
              </g>
              <g className="gig-crowd-arm gig-crowd-arm--right">
                <path
                  d={
                    cheers
                      ? "M11 11 23-3 20-19"
                      : claps
                        ? "M11 11 18 1 3-8"
                        : "M11 11 15 24 10 29"
                  }
                  fill="none"
                  stroke={person.skin}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {cheers && (
                  <path
                    d="M20-19 16-26M20-19 24-25"
                    stroke={person.skin}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                )}
              </g>
              <circle
                cy="-4"
                r="10"
                fill={person.skin}
                stroke={ink}
                strokeWidth="1.4"
              />
              <path
                d={
                  person.variant === 0
                    ? "M-10-2Q-16-19 0-18Q15-18 10 0L5-7-3-4-7-8Z"
                    : person.variant === 1
                      ? "M-10-2Q-15-20 0-17Q15-20 10-2Q2-9-10-2Z"
                      : "M-10 0Q-13-18 0-17Q14-17 10 0L7 4Q3-5-6-3L-7 4Z"
                }
                fill={ink}
              />
              {claps && (
                <path
                  className="gig-clap-spark"
                  d="M-6-21-9-26M0-23V-29M6-21 9-26"
                  stroke={cream}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}

const Player = memo(Performer);

function GigStage({
  members,
  energy = 65,
  playing = true,
  mode = "festival",
  progress = 0,
  compact = false,
  spotlight,
  crowdReaction,
}: GigStageProps) {
  const performers = useMemo(() => arrangeBand(members), [members]);
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const power = clamp(energy) / 100;
  const festival = mode === "festival";
  const crowdPower = crowdReaction
    ? crowdReaction === "cheering"
      ? 0.9
      : crowdReaction === "clapping"
        ? 0.55
        : 0.2
    : power;
  const reaction =
    crowdPower >= 0.88
      ? "encore"
      : crowdPower >= 0.7
        ? "cheering"
        : crowdPower >= 0.4
          ? "clapping"
          : "listening";
  const crowdLabel =
    reaction === "encore"
      ? "The crowd is going wild"
      : reaction === "cheering"
        ? "Hands up, spirits high"
        : reaction === "clapping"
          ? "Clapping along"
          : "Finding the groove";
  const sceneStyle = {
    "--gig-energy": power,
    "--gig-beat": `${1.35 - power * 0.4}s`,
    "--gig-spotlight": spotlight || "#eed38e",
  } as CSSProperties;
  return (
    <div
      className={`gig-stage gig-stage--${mode} gig-stage--${reaction} ${playing ? "" : "gig-stage--paused"} ${compact ? "gig-stage--compact" : ""}`}
      style={sceneStyle}
    >
      <svg
        className="gig-stage__svg"
        viewBox="0 0 900 510"
        role="img"
        aria-labelledby={`${id}-title ${id}-desc`}
        preserveAspectRatio="xMidYMid meet"
      >
        <title id={`${id}-title`}>
          {festival
            ? "Samba Social at a Scottish twilight festival"
            : "Samba Social rehearsal stage"}
        </title>
        <desc id={`${id}-desc`}>
          {performers.length} band members with their instruments beneath
          glowing festival lights.{" "}
          {festival
            ? `${playing ? crowdLabel : "The crowd waits for the band"}.`
            : "The band practices together on an intimate wooden stage."}
        </desc>
        <defs>
          <linearGradient id={`${id}-sky`} x2="0" y2="1">
            <stop stopColor="#435e55" />
            <stop offset=".65" stopColor="#b8c9a0" />
            <stop offset="1" stopColor="#efce92" />
          </linearGradient>
          <linearGradient id={`${id}-deck`} x2="0" y2="1">
            <stop stopColor="#a08b60" />
            <stop offset="1" stopColor="#655837" />
          </linearGradient>
          <linearGradient id={`${id}-front`} x2="0" y2="1">
            <stop stopColor="#43513b" />
            <stop offset="1" stopColor="#243629" />
          </linearGradient>
          <linearGradient id={`${id}-beam`} x2="0" y2="1">
            <stop stopColor="var(--gig-spotlight)" stopOpacity=".36" />
            <stop offset="1" stopColor="var(--gig-spotlight)" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${id}-sun`}>
            <stop stopColor="#fff0c0" stopOpacity=".8" />
            <stop offset="1" stopColor="#ffd4ba" stopOpacity="0" />
          </radialGradient>
          <pattern
            id={`${id}-grille`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <rect width="6" height="6" fill="#2a233e" />
            <circle cx="3" cy="3" r=".8" fill="#736582" />
          </pattern>
        </defs>
        <rect width="900" height="510" fill={`url(#${id}-sky)`} />
        <circle
          className="gig-sky-glow"
          cx="752"
          cy="129"
          r="121"
          fill={`url(#${id}-sun)`}
        />
        <circle cx="752" cy="129" r="28" fill="#ffebc2" />
        <g fill="#f8e9e1" opacity=".35">
          <path d="M43 92Q70 62 94 83Q122 68 151 99H43Z" />
          <path d="M652 47Q680 24 705 44Q723 29 753 56H652Z" />
        </g>
        <path
          d="M0 236Q90 151 210 226T435 220T671 220T900 187V351H0Z"
          fill="#78956d"
        />
        <path
          d="M0 280Q145 209 252 261T501 254T723 246T900 230V371H0Z"
          fill="#4f714f"
        />
        <g fill="#38563c">
          <path d="M0 325V275H27V245H35V239H50V245H59V275H75V309H98V287H113V271H121V287H138V327ZM770 329V291H785V255H796V232H804V256H819V282H843V262H860V293H880V269H900V350Z" />
          <path d="M0 343Q178 306 321 337T634 329T900 306V510H0Z" />
        </g>
        <path
          d="M0 437Q170 395 363 427T690 420T900 409V510H0Z"
          fill="#293e2d"
        />
        {festival && (
          <image
            className="gig-stage__park"
            href="/art/gig-park.webp"
            width="900"
            height="510"
            preserveAspectRatio="xMidYMid slice"
          />
        )}
        <g className="gig-bunting" stroke={ink} strokeWidth="2.3">
          <path d="M0 28Q450 141 900 28" fill="none" />
          {Array.from({ length: 17 }, (_, i) => {
            const x = 18 + i * 53;
            const y = 31 + 53 * (1 - ((x - 450) / 450) ** 2);
            return (
              <path
                key={x}
                d={`M${x} ${y}l16 27 17-21Z`}
                fill={["#ffb6bd", "#cdec81", "#ffcf7e", "#b9a3e8"][i % 4]}
              />
            );
          })}
        </g>
        <g
          className="gig-stage-rig"
          stroke={ink}
          strokeWidth="3"
          strokeLinejoin="round"
        >
          <path
            d="M135 317V125Q450 60 765 125V317"
            fill="none"
            stroke="#334836"
            strokeWidth="9"
          />
          <path
            d="M143 317V131Q450 69 757 131V317"
            fill="none"
            stroke="#a7b083"
            strokeWidth="2"
          />
          <path
            d="M182 123 270 339H123ZM718 123 780 339H626Z"
            fill={`url(#${id}-beam)`}
            stroke="none"
            className="gig-spotlight-beam"
            opacity={0.35 + power * 0.6}
          />
          <path
            d="M252 125Q450 93 648 125L637 175Q450 151 263 175Z"
            fill={cream}
          />
          <path
            d="M265 137Q450 107 636 137"
            stroke="#cdec81"
            strokeWidth="5"
            fill="none"
          />
          <text
            x="450"
            y="151"
            textAnchor="middle"
            fill="#344734"
            fontFamily="Outfit Variable, system-ui, sans-serif"
            fontSize="29"
            fontWeight="850"
            letterSpacing="3"
            stroke="none"
          >
            SAMBA SOCIAL
          </text>
          <path d="M376 173H524L515 195H385Z" fill="#36513a" strokeWidth="2" />
          <text
            x="450"
            y="188"
            textAnchor="middle"
            fill={cream}
            fontFamily="DM Sans Variable, system-ui, sans-serif"
            fontSize="10"
            fontWeight="800"
            letterSpacing="3"
            stroke="none"
          >
            {festival ? "GOOD PEOPLE. BIG RHYTHM." : "THE REHEARSAL ROOM"}
          </text>
        </g>
        <g className="gig-bulbs">
          {[167, 222, 680, 735].map((x, i) => (
            <g
              key={x}
              style={{ "--bulb-delay": `${-i * 0.5}s` } as CSSProperties}
            >
              <path
                d={`M${x} ${i % 2 ? 118 : 128}v16`}
                stroke={ink}
                strokeWidth="2"
              />
              <circle
                className="gig-bulb-halo"
                cx={x}
                cy={i % 2 ? 139 : 149}
                r="17"
                fill="#ffda8b"
                opacity=".15"
              />
              <circle
                cx={x}
                cy={i % 2 ? 139 : 149}
                r="6"
                fill="#ffe1a2"
                stroke="#b27e70"
                strokeWidth="1.5"
              />
            </g>
          ))}
        </g>
        <g
          className="gig-stage-architecture"
          stroke={ink}
          strokeWidth="2.5"
          strokeLinejoin="round"
        >
          <path d="M151 307H749L830 415H70Z" fill={`url(#${id}-deck)`} />
          <g opacity=".2" stroke={cream} strokeWidth="1">
            <path d="M130 337H772M107 369H795M86 396H816M280 308 252 415M450 308V415M620 308 648 415" />
          </g>
          <path d="M70 415H830V443H70Z" fill={`url(#${id}-front)`} />
          <path d="M76 418H824" stroke="#cfb271" strokeWidth="4" />
          <path d="M323 443H577L590 455H310Z" fill="#89734e" />
          <path d="M310 455H590V464H310Z" fill="#293e2d" />
          <g fill="#f7d093" stroke="none">
            {Array.from({ length: 19 }, (_, i) => (
              <circle key={i} cx={91 + i * 40} cy="432" r="2.8" />
            ))}
          </g>
        </g>
        <g className="gig-speakers" stroke={ink} strokeWidth="2.5">
          {[107, 750].map((x) => (
            <g key={x} transform={`translate(${x} 264)`}>
              <path d="M0 2 12-5H49V129H0Z" fill="#4e3e5f" />
              <rect
                x="0"
                y="2"
                width="40"
                height="130"
                rx="5"
                fill={`url(#${id}-grille)`}
              />
              <path d="M7 11H33V29H7Z" fill="#181828" />
              <g
                className="gig-speaker-cones"
                fill="#453953"
                stroke="#81708e"
                strokeWidth="2"
              >
                <circle cx="20" cy="61" r="15" />
                <circle cx="20" cy="102" r="15" />
              </g>
              <g fill="#262033" stroke="none">
                <circle cx="20" cy="61" r="6" />
                <circle cx="20" cy="102" r="6" />
              </g>
              <path d="M13 124H27" stroke="#cdec81" strokeWidth="3" />
            </g>
          ))}
        </g>
        <g className="gig-performers">
          {performers.map((person, i) => (
            <Player key={person.id} person={person} index={i} />
          ))}
        </g>
        <g className="gig-monitors" fill="#30273e" stroke={ink} strokeWidth="2">
          <path d="M160 400 211 396 228 412H164Z" />
          <path d="M685 396 735 400 731 412H666Z" />
          <path d="M172 402 205 400M689 400 723 403" stroke="#81708e" />
        </g>
        <g
          className="gig-music-notes"
          fill="none"
          stroke="#fff1cf"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity={playing ? 0.25 + power * 0.65 : 0}
        >
          <path d="M179 242V223L189 220V238M727 241V221L737 223M300 190V177L309 175" />
          <g fill="#fff1cf" stroke="none">
            <ellipse
              cx="175"
              cy="243"
              rx="5"
              ry="3"
              transform="rotate(-20 175 243)"
            />
            <ellipse
              cx="185"
              cy="240"
              rx="5"
              ry="3"
              transform="rotate(-20 185 240)"
            />
            <ellipse cx="723" cy="242" rx="5" ry="3" />
            <ellipse cx="296" cy="191" rx="4" ry="3" />
          </g>
        </g>
        {festival ? (
          <Audience active={playing} power={crowdPower} />
        ) : (
          <g className="gig-rehearsal-props" stroke={ink} strokeWidth="2">
            <path d="M58 445H127V466H58Z" fill="#d8ac7d" />
            <path d="M67 442V451M117 442V451M64 459H121" fill="none" />
            <rect
              x="789"
              y="434"
              width="16"
              height="31"
              rx="5"
              fill="#9fccbf"
            />
            <path d="M793 432H801V439H793Z" fill={cream} />
            <path d="M747 450H775L771 467H751Z" fill={cream} />
            <path d="M775 454Q787 452 782 461H773" fill="none" />
          </g>
        )}
        {festival && crowdPower >= 0.7 && (
          <g
            className="gig-cheer-marks"
            fill="none"
            stroke="#fff0be"
            strokeWidth="2.8"
            strokeLinecap="round"
            opacity={playing ? 1 : 0}
          >
            <path d="M105 420 100 412M116 417 116 407M127 420 132 412M769 423 764 415M780 420V410M791 423 796 415" />
          </g>
        )}
        {festival && crowdPower >= 0.88 && (
          <g className="gig-confetti" opacity={playing ? 1 : 0}>
            {Array.from({ length: 22 }, (_, i) => (
              <path
                key={i}
                d={`M${91 + ((i * 139) % 720)} ${170 + ((i * 47) % 255)}l${i % 2 ? 3 : -3} 7`}
                stroke={["#cdec81", "#ffb6bd", "#ffcf7e", "#fff2d4"][i % 4]}
                strokeWidth="4"
                strokeLinecap="round"
                style={{ "--confetti-delay": `${-i * 0.16}s` } as CSSProperties}
              />
            ))}
          </g>
        )}
        <rect
          width="900"
          height="510"
          fill="#ffeeb0"
          opacity={power * 0.025 + (clamp(progress) / 100) * 0.025}
          pointerEvents="none"
        />
      </svg>
      {festival && (
        <div className="gig-stage__crowd-caption" aria-hidden="true">
          <span className="gig-stage__crowd-icon">
            {reaction === "encore" ? "✦" : reaction === "cheering" ? "✧" : "♫"}
          </span>
          {playing ? crowdLabel : "Ready when you are"}
          <span className="gig-stage__crowd-bars">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      )}
    </div>
  );
}

export default memo(GigStage);
