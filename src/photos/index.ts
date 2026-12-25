const files = import.meta.glob<string>("./*.webp", { query: "?url", import: "default", eager: true });
export const photoOf = (gig: string) => files[`./${gig}.webp`];
