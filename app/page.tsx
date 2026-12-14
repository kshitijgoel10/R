import Link from "next/link";
import { redirect } from "next/navigation";
import { getMyHousehold } from "@/lib/household";
import { t, type Locale } from "@/lib/i18n";
import { formatIndianMobile } from "@/lib/phone";
import { loadSetupSummary } from "@/lib/setup/data";
import { createClient } from "@/lib/supabase/server";
import { retryHousehold, signOut } from "./actions";

// Home (tomorrow). There is no planner yet (milestone 3), so this shows either
// the way into setup or, once the family is set up, a summary of it.
export default async function HomePage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const household = await getMyHousehold(supabase);
  const summary = household ? await loadSetupSummary(supabase) : null;
  const locale: Locale = "en";
  const m = (key: Parameters<typeof t<"home">>[2], vars?: Record<string, string>) =>
    t(locale, "home", key, vars);
  // Supabase stores the phone without the leading "+".
  const rawPhone = auth.user.phone ?? "";
  const phone = rawPhone ? formatIndianMobile(rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`) : "";

  return (
    <main className="screen">
      <header className="topbar">
        <span className="muted small">{phone && m("signedInAs", { phone })}</span>
        <form action={signOut}>
          <button type="submit" className="link-button">
            {m("signOut")}
          </button>
        </form>
      </header>

      <div className="photo-placeholder" aria-hidden="true">
        <svg viewBox="0 0 120 72" width="120" height="72">
          <path d="M10 20 h100 a50 38 0 0 1 -100 0 z" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M42 66 h36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>

      {summary ? (
        <>
          <p className="eyebrow">{m("readyEyebrow")}</p>
          <h1 className="headline">{m("readyHeadline")}</h1>
          <p className="lede">{m("readyBody")}</p>

          <dl className="facts">
            <div>
              <dt>{m("factPeople")}</dt>
              <dd>{summary.people}</dd>
            </div>
            <div>
              <dt>{m("factUsualRoti")}</dt>
              <dd>{summary.usualRoti}</dd>
            </div>
            <div>
              <dt>{m("factTaste")}</dt>
              <dd>{summary.tasteAnswered}</dd>
            </div>
          </dl>

          <div className="bottom-actions">
            <Link href="/setup/essentials" className="button button-quiet button-link">
              {m("editFamily")}
            </Link>
            <Link href="/setup/taste?from=home" className="link-button center">
              {m("redoTaste")}
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="eyebrow">{m("eyebrow")}</p>
          <h1 className="headline">{m("emptyHeadline")}</h1>
          <p className="lede">{m("emptyBody")}</p>

          <dl className="facts">
            <div>
              <dt>{m("factRoti")}</dt>
              <dd>–</dd>
            </div>
            <div>
              <dt>{m("factTime")}</dt>
              <dd>–</dd>
            </div>
            <div>
              <dt>{m("factBuy")}</dt>
              <dd>–</dd>
            </div>
          </dl>

          {!household && (
            <form action={retryHousehold} className="notice">
              <p>{m("householdMissing")}</p>
              <button type="submit" className="button button-quiet">
                {m("retry")}
              </button>
            </form>
          )}

          <div className="bottom-actions">
            {household ? (
              <Link href="/setup/taste" className="button button-link">
                {m("setUp")}
              </Link>
            ) : (
              <button type="button" className="button" disabled>
                {m("setUp")}
              </button>
            )}
            <p className="muted small center">{m("setUpHint")}</p>
          </div>
        </>
      )}
    </main>
  );
}
