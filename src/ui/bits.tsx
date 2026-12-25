import { useEffect, useRef, type ReactNode } from "react";
import { SECTION_INFO, type Section } from "../game/data";

const paths = {
  sound:
    "M4 9v6h4l5 4V5L8 9H4Zm12.500 3a4 4 0 0 0-2-3.460v6.920a4 4 0 0 0 2-3.460ZM14.500 4.300v2.100a6 6 0 0 1 0 11.200v2.100a8 8 0 0 0 0-15.400Z",
  mute: "M4 9v6h4l5 4V5L8 9H4Zm16.500.900L19.100 8.500 17 10.600l-2.100-2.100-1.400 1.400 2.100 2.100-2.100 2.100 1.400 1.400 2.100-2.100 2.100 2.100 1.400-1.400-2.100-2.100 2.100-2.100Z",
  pause: "M7 5h3.500v14H7V5Zm6.500 0H17v14h-3.500V5Z",
  play: "M8 5v14l11-7L8 5Z",
  stop: "M6 6h12v12H6z",
  star: "m12 3 2.700 5.700 6.300.800-4.600 4.300 1.200 6.200-5.600-3-5.600 3 1.200-6.200L3 9.500l6.300-.800L12 3Z",
  arrow: "M13.200 5.500 11.800 7l4 4H4v2h11.800l-4 4 1.400 1.500 6.500-6.500-6.500-6.500Z",
  close:
    "m6.400 5 5.600 5.600L17.600 5 19 6.400 13.400 12l5.600 5.600-1.400 1.400-5.600-5.600L6.400 19 5 17.600l5.600-5.600L5 6.400 6.400 5Z",
  up: "M12 5l7 7-1.400 1.400L13 8.800V19h-2V8.800l-4.600 4.600L5 12l7-7Z",
} as const;
export function Icon({ name, size = 24 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={paths[name]} />
    </svg>
  );
}
export function Stars({ count, size = 22 }: { count: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${count} out of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <span key={n} className={n <= count ? "on" : ""}>
          <Icon name="star" size={size} />
        </span>
      ))}
    </span>
  );
}
export const Dot = ({ section }: { section: Section }) => (
  <i className="dot" style={{ background: SECTION_INFO[section].color }} aria-hidden="true" />
);
export const Pips = ({ skill }: { skill: number }) => (
  <span className="pips" role="img" aria-label={`Skill ${skill} of 5`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <i key={n} className={n <= skill ? "on" : ""} />
    ))}
  </span>
);

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "sheet wide" : "sheet"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <header>
          <h2>{title}</h2>
          <button className="round" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
