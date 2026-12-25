/** Eight panels, eight bars. Seen from above, like everyone else sees them in Glasgow. */
import { useEffect, useRef } from "react";
import { engine } from "../engine";

const INKS = ["#ff2f62", "#ffc21f", "#12b886", "#1c9ff0"];
const point = (i: number, r: number) => {
  const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
  return `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
};
/** Panels bow inwards a little between the ribs, as fabric does. */
const panel = (i: number) => `M50 50 L${point(i, 47)} Q${point(i + 0.5, 39.5)} ${point(i + 1, 47)} Z`;

export function UmbrellaClock({ progress }: { progress: () => number }) {
  const ref = useRef<SVGSVGElement>(null);
  const read = useRef(progress);
  read.current = progress;
  useEffect(
    () =>
      engine.everyFrame(() => {
        const svg = ref.current;
        if (!svg) return;
        const at = read.current() * 8;
        svg.querySelectorAll<SVGPathElement>("[data-fill]").forEach((p, i) => {
          p.style.opacity = String(Math.max(0, Math.min(1, at - i)));
        });
      }),
    [],
  );
  return (
    <svg ref={ref} className="umbrella" viewBox="0 0 100 100" aria-hidden="true">
      {INKS.concat(INKS).map((ink, i) => (
        <g key={i}>
          <path d={panel(i)} className="panel" />
          <path d={panel(i)} data-fill fill={ink} />
        </g>
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M50 50 L${point(i, 48)}`} className="rib" />
      ))}
    </svg>
  );
}
export function UmbrellaMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="umbrella" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {INKS.concat(INKS).map((ink, i) => (
        <path key={i} d={panel(i)} fill={ink} />
      ))}
    </svg>
  );
}
