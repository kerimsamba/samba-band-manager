/** The band's places on the hall floor. Drag someone to a new spot, or use the arrow keys. */
import { useEffect, useRef, useState } from "react";
import { engine } from "../engine";
import { bandPower, COLS, colOf, playerAt, powerOf, rowOf } from "../game/band";
import { SECTION_INFO } from "../game/data";
import { capacity, swap, type Run } from "../game/run";

interface Props {
  run: Run;
  selected: number | null;
  onSelect: (id: number | null) => void;
  onSwap: (a: number, b: number) => void;
}
const place = (row: number, col: number) => `row ${row + 1}, place ${col + 1}`;

export function Formation({ run, selected, onSelect, onSwap }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ slot: number; x: number; y: number; moved: boolean } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const slots = capacity(run);

  useEffect(
    () =>
      engine.everyFrame(() => {
        const { stage } = engine;
        if (!stage || !box.current) return;
        for (const el of box.current.querySelectorAll<HTMLElement>("[data-slot]")) {
          const slot = Number(el.dataset.slot);
          const foot = stage.projectSlot(slot, 0);
          const head = stage.projectSlot(slot, 1.95);
          const beside = stage.projectSlot(colOf(slot) === COLS - 1 ? slot - 1 : slot + 1, 0);
          const width = Math.max(44, Math.abs(beside.x - foot.x) * 0.94);
          const height = Math.max(44, foot.y - head.y + 18);
          el.style.width = `${width}px`;
          el.style.height = `${height}px`;
          el.style.transform = `translate(${foot.x - width / 2}px, ${foot.y + 18 - height}px)`;
        }
      }),
    [],
  );

  /** The floor marking nearest a point on screen. */
  const nearest = (x: number, y: number) => {
    let best: number | null = null;
    let distance = 110;
    for (let slot = 0; slot < slots; slot++) {
      const p = engine.stage?.projectSlot(slot, 0.7);
      const d = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
      if (d < distance) [best, distance] = [slot, d];
    }
    return best;
  };
  const gain = from !== null && over !== null && over !== from ? bandPower(swap(run, from, over)) - bandPower(run) : null;

  const end = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (d && !cancelled) {
      if (!d.moved) onSelect(playerAt(run, d.slot)?.id ?? null);
      else if (over !== null && over !== d.slot) onSwap(d.slot, over);
    }
    setFrom(null);
    setOver(null);
  };
  return (
    <div className="formation" ref={box} role="group" aria-label="Formation, front row first">
      {Array.from({ length: slots }, (_, slot) => {
        const player = playerAt(run, slot);
        const row = rowOf(slot);
        const col = colOf(slot);
        const state = `${player && selected === player.id ? " selected" : ""}${over === slot && from !== slot ? " over" : ""}${from === slot ? " lifted" : ""}`;
        return (
          <button
            key={slot}
            data-slot={slot}
            className={`spot${player ? "" : " empty"}${state}`}
            style={{ zIndex: 10 - row, "--c": player ? SECTION_INFO[player.section].color : "#8a93a0" } as React.CSSProperties}
            aria-pressed={player ? selected === player.id : undefined}
            aria-label={
              player
                ? `${player.name}, ${SECTION_INFO[player.section].name}, power ${powerOf(run, player)}, ${place(row, col)}. Arrow keys move them.`
                : `Empty, ${place(row, col)}`
            }
            onPointerDown={(e) => {
              if (!player || !e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { slot, x: e.clientX, y: e.clientY, moved: false };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
                d.moved = true;
                setFrom(d.slot);
              }
              if (!d.moved) return;
              if (ghost.current) ghost.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -130%)`;
              setOver(nearest(e.clientX, e.clientY));
            }}
            onPointerUp={() => end(false)}
            onPointerCancel={() => end(true)}
            onClick={(e) => e.detail === 0 && onSelect(player?.id ?? null)}
            onKeyDown={(e) => {
              const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key];
              if (!step || !player) return;
              e.preventDefault();
              const to = (row + step[0]) * COLS + col + step[1];
              if (col + step[1] < 0 || col + step[1] >= COLS || to < 0 || to >= slots) return;
              onSwap(slot, to);
              box.current?.querySelector<HTMLElement>(`[data-slot="${to}"]`)?.focus();
            }}
          >
            {player ? (
              <span className="tagline">
                <em>{player.name}</em>
                <b>{powerOf(run, player)}</b>
              </span>
            ) : (
              <span className="tagline">Free</span>
            )}
          </button>
        );
      })}
      <div className="ghost" ref={ghost} hidden={from === null}>
        {from !== null && playerAt(run, from)?.name}
        {gain !== null && (
          <b className={gain > 0 ? "up" : gain < 0 ? "down" : ""}>
            {gain === 0 ? "same power" : `${gain > 0 ? "+" : "−"}${Math.abs(gain)} power`}
          </b>
        )}
      </div>
    </div>
  );
}
