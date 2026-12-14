import { z } from "zod";
import type { Weather, WeatherKind } from "@/lib/planner/types";

// OpenWeather 5-day / 3-hour forecast, looked up by Indian PIN code.
// https://openweathermap.org/forecast5

const forecastSchema = z.object({
  city: z.object({ timezone: z.number() }), // seconds from UTC
  list: z.array(
    z.object({
      dt: z.number(),
      main: z.object({ temp: z.number(), temp_max: z.number().optional() }),
      weather: z.array(z.object({ main: z.string() })),
      pop: z.number().optional(), // chance of rain, 0..1
    }),
  ),
});
export type Forecast = z.infer<typeof forecastSchema>;

const RAIN = new Set(["Rain", "Drizzle", "Thunderstorm"]);

// Thresholds from docs/PRODUCT_SPEC.md: heat above 38°C, cold below 12°C.
export function classify(entries: Forecast["list"]): Weather | null {
  if (entries.length === 0) return null;
  const maxTempC = Math.max(...entries.map((e) => e.main.temp_max ?? e.main.temp));
  const rainy = entries.some((e) => e.weather.some((w) => RAIN.has(w.main)) || (e.pop ?? 0) >= 0.5);
  const kind: WeatherKind = rainy ? "rain" : maxTempC > 38 ? "hot" : maxTempC < 12 ? "cold" : "normal";
  return { kind, maxTempC: Math.round(maxTempC) };
}

// Forecast entries for the evening (4 PM to 10 PM local) of `date` (YYYY-MM-DD).
export function eveningOf(forecast: Forecast, date: string): Forecast["list"] {
  return forecast.list.filter((e) => {
    const local = new Date((e.dt + forecast.city.timezone) * 1000);
    const day = local.toISOString().slice(0, 10);
    const hour = local.getUTCHours();
    return day === date && hour >= 16 && hour <= 22;
  });
}

// Weather for the evening of `date`, or null when there is no key, no PIN or the
// lookup fails. Never blocks planning for more than a few seconds.
export async function eveningWeather(pinCode: string | null, date: string): Promise<Weather | null> {
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key || !pinCode || !/^[1-9]\d{5}$/.test(pinCode)) return null;
  try {
    const url = `https://api.openweathermap.org/data/2.5/forecast?zip=${pinCode},IN&units=metric&appid=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
    if (!res.ok) return null;
    const parsed = forecastSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    return classify(eveningOf(parsed.data, date));
  } catch {
    return null;
  }
}
