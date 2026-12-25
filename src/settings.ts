const KEY = "sambaBandManager_settings";
export interface Settings {
  autoWhistle: boolean;
  /** Tips already seen. */
  seen: string[];
}
export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { autoWhistle: s.autoWhistle === true, seen: Array.isArray(s.seen) ? s.seen.filter((x: unknown) => typeof x === "string") : [] };
  } catch {
    return { autoWhistle: false, seen: [] };
  }
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* It still applies until the page closes. */
  }
}
