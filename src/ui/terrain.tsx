import type { Terrain } from "../game/data";

const shapes: Record<Terrain, string> = {
  open: "M9 3h6l5 18H4L9 3Zm2.200 2-.3 3h2.200l-.3-3h-1.600Zm-.6 6-.4 3.500h3.600l-.4-3.500h-2.800Zm-.7 6.500-.3 2h4.800l-.3-2H9.900Z",
  windows: "M4 3h16v18H4V3Zm3 3v4h4V6H7Zm6 0v4h4V6h-4Zm-6 7v4h4v-4H7Zm6 0v4h4v-4h-4Z",
  bridge: "M2 6h20v14h-4v-2a6 6 0 0 0-12 0v2H2V6Z",
  square: "M12 2l3 4-3 4-3-4 3-4Zm0 12 3 4-3 4-3-4 3-4ZM6 8l3 4-3 4-3-4 3-4Zm12 0 3 4-3 4-3-4 3-4Z",
  hill: "M2 20 13 5l9 15H2Z",
  rain: "M7 13a4.500 4.500 0 0 1 .6-8.900A5.500 5.500 0 0 1 18 6.500 3.500 3.500 0 0 1 17.500 13H7Zm.5 2h2l-1.500 6h-2L7.500 15Zm4.500 0h2l-1.500 6h-2l1.500-6Zm4.500 0h2L17 21h-2l1.500-6Z",
};
export const TerrainIcon = ({ terrain, size = 22 }: { terrain: Terrain; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path fill="currentColor" fillRule="evenodd" d={shapes[terrain]} />
  </svg>
);
