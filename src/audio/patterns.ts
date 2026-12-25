import type { Section } from "../game/data";

/**
 * Sixteenth-note patterns over one bar of four, shared by the stand-in synth and
 * the players' arms. 0 is a rest; higher is harder. The figures are common
 * batucada parts: surdos answering each other, telecoteco on the tamborims.
 */
export const PATTERNS = {
  segunda: [8, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0],
  primeira: [0, 0, 0, 0, 9, 0, 0, 0, 0, 0, 0, 0, 9, 0, 0, 0],
  terceira: [0, 0, 0, 6, 0, 0, 5, 7, 0, 0, 0, 6, 0, 0, 5, 8],
  caixa: [9, 3, 3, 8, 3, 3, 8, 3, 9, 3, 3, 8, 3, 3, 8, 4],
  repinique: [8, 0, 3, 7, 0, 3, 7, 0, 8, 0, 3, 7, 6, 0, 7, 3],
  tamborim: [8, 0, 7, 0, 8, 7, 0, 8, 0, 7, 0, 8, 0, 7, 8, 0],
  carreteiro: [9, 3, 4, 7, 9, 3, 4, 7, 9, 3, 4, 7, 9, 3, 4, 7],
  /** Positive is the high bell, negative the low one. */
  agogo: [8, 0, 7, 0, -8, -7, 0, 8, 0, 7, 0, -8, -6, 0, -8, 0],
  chocalho: [8, 3, 4, 7, 8, 3, 4, 7, 8, 3, 4, 7, 8, 3, 4, 7],
  cuica: [0, 0, 6, 0, 0, 8, 0, -5, 0, 0, 7, 0, 0, -8, 0, 6],
} as const;
export const ARM_PATTERN: Record<Section, readonly number[]> = {
  surdo: PATTERNS.primeira,
  caixa: PATTERNS.caixa,
  repinique: PATTERNS.repinique,
  tamborim: PATTERNS.tamborim,
  agogo: PATTERNS.agogo,
  chocalho: PATTERNS.chocalho,
};

/** Samba sixteenths aren't even: the third and fourth lean forward. */
export const SWING = [0, 0.245, 0.468, 0.718] as const;
export const stepTime = (step: number, beat: number) => (Math.floor(step / 4) + SWING[((step % 4) + 4) % 4]) * beat;
