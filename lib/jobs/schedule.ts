// When each daily job is due for a household, in the household's own time zone.
// Pure functions, so the rules can be tested without a clock or a database.
// The tick runs every 10 to 15 minutes; each job is due for a window, not an
// instant, and the messages table makes sure it only happens once.

import { addDays, todayIn, weekdayOf } from "@/lib/planner/dates";
import { timeToMinutes } from "@/lib/whatsapp/templates";

export type LocalClock = { date: string; minutes: number; weekday: number };

export function localClock(timeZone: string, now: Date): LocalClock {
  const date = todayIn(timeZone, now);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return { date, minutes: h * 60 + m, weekday: weekdayOf(date) };
}

export type HouseholdTimes = { family_message_time: string; lock_time: string };

// 9 PM family message for tomorrow: from the message time until the lock.
// After the lock it's too late to ask, so a missed run sends nothing.
export function familyMessageDue(clock: LocalClock, h: HouseholdTimes): { due: boolean; planDate: string } {
  const from = timeToMinutes(h.family_message_time);
  const until = timeToMinutes(h.lock_time);
  return { due: clock.minutes >= from && clock.minutes < until, planDate: addDays(clock.date, 1) };
}

// Silence means yes (rule 2). After the lock time, tomorrow's draft is confirmed.
// Today's plan is always past its lock, so a draft left over from a missed run
// is confirmed too.
export function datesToLock(clock: LocalClock, h: HouseholdTimes): string[] {
  const dates = [clock.date];
  if (clock.minutes >= timeToMinutes(h.lock_time)) dates.push(addDays(clock.date, 1));
  return dates;
}

export type CookTimes = {
  arrival_time: string;
  lead_minutes: number;
  days_off: number[];
  meals: string[];
  consent_given_at: string | null;
  opted_out_at: string | null;
};

// When the cook's message goes out: arrival minus lead time (default 3 hours).
export function cookSendMinutes(c: Pick<CookTimes, "arrival_time" | "lead_minutes">): number {
  return Math.max(0, timeToMinutes(c.arrival_time) - c.lead_minutes);
}

export type CookDue = { due: false; why: string } | { due: true; planDate: string };

// The cook's message for today's dinner: from her send time until she arrives.
// Never to a cook who hasn't said yes, has said no, or has the day off.
export function cookMessageDue(clock: LocalClock, c: CookTimes): CookDue {
  if (!c.meals.includes("dinner")) return { due: false, why: "not_dinner" };
  if (!c.consent_given_at) return { due: false, why: "no_consent" };
  if (c.opted_out_at) return { due: false, why: "opted_out" };
  if (c.days_off.includes(clock.weekday)) return { due: false, why: "day_off" };
  const from = cookSendMinutes(c);
  const until = Math.max(from + 15, timeToMinutes(c.arrival_time));
  if (clock.minutes < from || clock.minutes >= until) return { due: false, why: "not_time" };
  return { due: true, planDate: clock.date };
}
