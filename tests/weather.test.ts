import { describe, expect, it } from "vitest";
import { classify, eveningOf, type Forecast } from "@/lib/weather";

const IST = 19800;
// 2026-12-15 18:30 IST = 13:00 UTC
const at = (isoUtc: string) => Date.parse(isoUtc) / 1000;
const entry = (isoUtc: string, temp: number, main = "Clear", pop = 0) => ({
  dt: at(isoUtc), main: { temp, temp_max: temp }, weather: [{ main }], pop,
});

describe("weather", () => {
  it("keeps only that day's evening, in local time", () => {
    const f: Forecast = {
      city: { timezone: IST },
      list: [
        entry("2026-12-15T06:30:00Z", 20), // 12:00 IST, too early
        entry("2026-12-15T12:30:00Z", 22), // 18:00 IST
        entry("2026-12-15T15:30:00Z", 18), // 21:00 IST
        entry("2026-12-16T12:30:00Z", 30), // next day
      ],
    };
    expect(eveningOf(f, "2026-12-15").map((e) => e.main.temp)).toEqual([22, 18]);
  });

  it("rain wins, then heat above 38, then cold below 12", () => {
    expect(classify([entry("2026-12-15T12:30:00Z", 40, "Rain")])?.kind).toBe("rain");
    expect(classify([entry("2026-12-15T12:30:00Z", 30, "Clouds", 0.6)])?.kind).toBe("rain");
    expect(classify([entry("2026-12-15T12:30:00Z", 39)])?.kind).toBe("hot");
    expect(classify([entry("2026-12-15T12:30:00Z", 11)])?.kind).toBe("cold");
    expect(classify([entry("2026-12-15T12:30:00Z", 25)])).toEqual({ kind: "normal", maxTempC: 25 });
    expect(classify([])).toBeNull();
  });
});
