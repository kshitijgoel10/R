import Link from "next/link";
import { type Locale, t } from "@/lib/i18n";
import { longDate, weekdayOf } from "@/lib/planner/dates";
import { makePlates } from "@/lib/planner/plates";
import { ensurePlan, loadPlanData, tomorrowFor, todayFor, weekFor } from "@/lib/planner/service";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PlanControls } from "./plan-controls";

type Key = Parameters<typeof t<"plan">>[2];

// One day's dinner: tomorrow by default, or any day this week (`?date=`).
// Made the first time anyone opens it. Tonight and tomorrow get the full plan
// (Claude's pick, weather); later days a quick first draft.
export async function Tomorrow({
  supabase,
  locale,
  openChange,
  date: requested,
}: {
  supabase: SupabaseClient;
  locale: Locale;
  openChange: boolean;
  date?: string;
}) {
  const m = (key: Key, vars?: Record<string, string>) => t(locale, "plan", key, vars);
  const data = await loadPlanData(supabase);
  if (!data) return null;
  const tomorrow = tomorrowFor(data.household);
  const today = todayFor(data.household);
  if (requested === "today") requested = today;
  const date = requested && weekFor(data.household).includes(requested) ? requested : tomorrow;
  const plan = await ensurePlan(supabase, data, date, { draft: date > tomorrow });
  const dish = plan?.dish_id ? data.dishes.find((d) => d.id === plan.dish_id) : undefined;
  const day = date === today ? m("dayTonight") : date === tomorrow ? m("dayTomorrow") : null;
  const eyebrow = day ? m("eyebrow", { day, date: longDate(date) }) : longDate(date);

  if (!plan || !dish) {
    return (
      <>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="headline">{m("noPlanHeadline")}</h1>
        <p className="lede">{m("noPlanBody")}</p>
        <div className="bottom-actions">
          <Link href="/setup/essentials" className="button button-quiet button-link">
            {m("editFamily")}
          </Link>
        </div>
      </>
    );
  }

  const people = data.members
    .filter((p) => p.eats_dinner_at_home)
    .map((p) => ({ id: p.id, name: p.name }));

  if (plan.status === "skipped") {
    return (
      <>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="headline">{m("eatingOutHeadline")}</h1>
        <p className="lede">{m("eatingOutBody")}</p>
        <PlanControls
          locale={locale}
          planId={plan.id}
          status={plan.status}
          people={people}
          peopleOut={plan.people_out}
          guests={plan.guests}
          openChange={openChange}
        />
      </>
    );
  }

  const plates = makePlates(dish, {
    members: data.members,
    peopleOut: plan.people_out,
    guests: plan.guests,
    rules: data.rules,
    weekday: weekdayOf(date),
  });
  const toBuy = dish.ingredients.filter((i) => data.pantryOut.includes(i.toLowerCase()));

  return (
    <>
      <div className="photo-placeholder taste-photo" aria-hidden="true">
        <span lang="hi" className="taste-photo-name">
          {dish.name_hi}
        </span>
      </div>
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="headline">{dish.name_en}</h1>
      {plan.reason && <p className="lede">{plan.reason}</p>}

      <dl className="facts">
        <div>
          <dt>{m("factRoti")}</dt>
          <dd className={dish.has_roti ? undefined : "fact-text"}>{dish.has_roti ? plates.rotiTotal : m("riceInstead")}</dd>
        </div>
        <div>
          <dt>{m("factTime")}</dt>
          <dd>{dish.minutes ? m("minutes", { count: String(dish.minutes) }) : "–"}</dd>
        </div>
        <div>
          <dt>{m("factBuy")}</dt>
          <dd className={toBuy.length ? "fact-text" : undefined}>{toBuy.length ? toBuy.join(", ") : m("nothing")}</dd>
        </div>
      </dl>

      <section className="plates" aria-labelledby="plates-title">
        <h2 id="plates-title" className="visually-hidden">
          {m("platesTitle")}
        </h2>
        <ul>
          {plates.plates.map((p) => (
            <li key={p.memberId}>
              <span className="plate-name">{p.name}</span>
              <span className="plate-detail">
                {[p.roti !== null ? m("plateRoti", { count: String(p.roti) }) : m("plateNoRoti"), ...p.notes].join(" · ")}
              </span>
            </li>
          ))}
          {plan.guests > 0 && dish.has_roti && (
            <li>
              <span className="plate-detail">{m("guestsLine", { count: String(plan.guests) })}</span>
            </li>
          )}
        </ul>
      </section>

      <PlanControls
        locale={locale}
        planId={plan.id}
        status={plan.status}
        people={people}
        peopleOut={plan.people_out}
        guests={plan.guests}
        openChange={openChange}
      />
    </>
  );
}

export function PlanningPlaceholder({ locale }: { locale: Locale }) {
  return (
    <>
      <div className="photo-placeholder" aria-hidden="true" />
      <p className="eyebrow">&nbsp;</p>
      <h1 className="headline muted" role="status">
        {t(locale, "plan", "planning")}
      </h1>
    </>
  );
}
