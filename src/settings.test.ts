import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, hour12Option, parseSettings } from "./settings";

describe("stored display settings", () => {
  it("falls back to the defaults for nothing or garbage", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("[]")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps the choices that were saved", () => {
    expect(parseSettings('{"clock":"24","palette":"mint"}')).toEqual({
      clock: "24",
      palette: "mint",
    });
  });

  it("ignores a time format the app does not offer", () => {
    expect(parseSettings('{"clock":"6"}').clock).toBe(DEFAULT_SETTINGS.clock);
    expect(parseSettings('{"clock":"12"}').clock).toBe("12");
  });

  it("ignores a colour the app does not offer", () => {
    expect(parseSettings('{"palette":"neon"}').palette).toBe(DEFAULT_SETTINGS.palette);
    expect(parseSettings('{"palette":"ocean"}').palette).toBe("ocean");
  });

  it("replaces only the fields that make no sense", () => {
    expect(parseSettings('{"clock":"beef","palette":"rose"}')).toEqual({
      ...DEFAULT_SETTINGS,
      palette: "rose",
    });
  });

  it("asks Intl for a fixed format only when one was chosen", () => {
    expect(hour12Option("12")).toBe(true);
    expect(hour12Option("24")).toBe(false);
    expect(hour12Option("system")).toBeUndefined();
  });
});
