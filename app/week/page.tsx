import Link from "next/link";
import { redirect } from "next/navigation";
import { t, type Locale } from "@/lib/i18n";
import { longDate } from "@/lib/planner/dates";
import { ensurePlan, loadPlanData, todayFor, tomorrowFor, weekFor } from "@/lib/planner/service";
import { createClient } from "@/lib/supabase/server";

type Key = Parameters<typeof t<"week">>[2];

// The week: today and the next 6 dinners, one line each. Tap a day to see or
// change it. Missing days are drafted here, in date order, so each draft sees
// the days before it and the week doesn't repeat itself.
export default async function WeekPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const locale: Locale = "en";
  const m = (key: Key) => t(locale, "week", key);
  const data = await loadPlanData(supabase);
  if (!data || data.members.length === 0) redirect("/");

  const today = todayFor(data.household);
  const tomorrow = tomorrowFor(data.household);
  const days = [];
  for (const date of weekFor(data.household)) {
    const plan = await ensurePlan(supabase, data, date, { draft: date > tomorrow });
    const dish = plan?.dish_id ? data.dishes.find((d) => d.id === plan.dish_id) : undefined;
    days.push({ date, plan, dish });
  }

  const status = (s: string | undefined) =>
    s === "confirmed" ? m("statusConfirmed") : s === "changed" ? m("statusChanged") : s === "skipped" ? m("statusSkipped") : m("statusDraft");
  const dayName = (date: string) =>
    date === today ? t(locale, "plan", "dayTonight") : date === tomorrow ? t(locale, "plan", "dayTomorrow") : null;

  return (
    <main className="screen">
      <header className="topbar">
        <Link href="/" className="link-button">
          {m("back")}
        </Link>
      </header>
      <p className="eyebrow">{m("eyebrow")}</p>
      <h1 className="headline">{m("headline")}</h1>
      <p className="lede">{m("lede")}</p>

      <ol className="week-list">
        {days.map(({ date, plan, dish }) => (
          <li key={date}>
            <Link href={`/?date=${date}`} className="week-day">
              <span className="week-date">
                {dayName(date) ? `${dayName(date)} · ` : ""}
                {longDate(date)}
              </span>
              <span className="week-dish">
                {plan?.status === "skipped" ? m("statusSkipped") : dish ? dish.name_en : m("noPlan")}
              </span>
              {dish && plan?.status !== "skipped" && (
                <span className="week-meta" lang="hi">
                  {dish.name_hi}
                </span>
              )}
              <span className={`week-status week-status-${plan?.status ?? "none"}`}>{status(plan?.status)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
