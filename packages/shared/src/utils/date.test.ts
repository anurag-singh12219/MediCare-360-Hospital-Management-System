import { describe, it, expect } from "vitest";
import { getIstDayRangeUtc, formatUtcToIstDate, formatUtcToIstTime } from "./date.js";

describe("Asia/Kolkata date helpers", () => {
  it("calculates correct UTC start and end for an IST day", () => {
    const { startUtc, endUtc } = getIstDayRangeUtc("2026-10-15");
    // 2026-10-15 00:00:00 IST is 2026-10-14 18:30:00 UTC
    expect(startUtc.toISOString()).toBe("2026-10-14T18:30:00.000Z");
    // 2026-10-15 23:59:59.999 IST is 2026-10-15 18:29:59.999 UTC
    expect(endUtc.toISOString()).toBe("2026-10-15T18:29:59.999Z");
  });

  it("formats UTC timestamp back to IST calendar date and time", () => {
    const date = new Date("2026-10-14T18:30:00.000Z");
    expect(formatUtcToIstDate(date)).toBe("2026-10-15");
    expect(formatUtcToIstTime(date)).toBe("00:00");

    const midday = new Date("2026-10-15T06:30:00.000Z"); // 12:00 IST
    expect(formatUtcToIstTime(midday)).toBe("12:00");
  });

  it("throws error on invalid date string", () => {
    expect(() => getIstDayRangeUtc("invalid-date")).toThrow("Invalid date format");
  });
});
