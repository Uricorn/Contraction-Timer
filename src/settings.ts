/** Display preferences, remembered on the device. */

/** How clock times are written: the device's own format, or a fixed one. */
export type Clock = "system" | "12" | "24";
/** The colour of the buttons and the timer orb. */
export type Palette = "lavender" | "mint" | "rose" | "ocean";

export interface Settings {
  /** 12-hour times with AM/PM, 24-hour times, or whatever the device uses. */
  clock: Clock;
  /** The accent colour, kept apart from light or dark. */
  palette: Palette;
}

export const DEFAULT_SETTINGS: Settings = { clock: "system", palette: "lavender" };

export const KEY = "contraction-timer:settings:v1";

const isClock = (v: unknown): v is Clock => v === "system" || v === "12" || v === "24";
const isPalette = (v: unknown): v is Palette =>
  v === "lavender" || v === "mint" || v === "rose" || v === "ocean";

/** Defensively read stored settings: anything unreadable falls back to the default. */
export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_SETTINGS };
  const rec = parsed as Record<string, unknown>;
  return {
    clock: isClock(rec.clock) ? rec.clock : DEFAULT_SETTINGS.clock,
    palette: isPalette(rec.palette) ? rec.palette : DEFAULT_SETTINGS.palette,
  };
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage blocked or full: the choice still applies for this visit */
  }
}

/** `hour12` for Intl, or undefined to keep the device's own format. */
export function hour12Option(clock: Clock): boolean | undefined {
  return clock === "12" ? true : clock === "24" ? false : undefined;
}

/** The CSS reads data-palette for the accent colour, in light and dark alike. */
export function applyPalette(palette: Palette): void {
  document.documentElement.dataset.palette = palette;
}
