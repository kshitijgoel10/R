import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { cookSendMinutes } from "@/lib/jobs/schedule";
import { appName } from "@/lib/env";
import { t, type Locale } from "@/lib/i18n";
import { formatIndianMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { senderNumber } from "@/lib/whatsapp";
import { spokenTime } from "@/lib/whatsapp/templates";
import { setNightlyMessage } from "./actions";

type Key = Parameters<typeof t<"whatsapp">>[2];

// WhatsApp settings: your own 9 PM message (opt-in), and connecting the cook.
// The cook must message us first (QR code or link), which opens WhatsApp's
// 24-hour window so the app can ask for her yes without a cold template.
export default async function WhatsAppPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const locale: Locale = "en";
  const app = appName();
  const m = (key: Key, vars?: Record<string, string>) => t(locale, "whatsapp", key, vars);

  const [{ data: me }, { data: cook }] = await Promise.all([
    supabase.from("app_users").select("phone, whatsapp_opt_in_at").eq("id", auth.user.id).maybeSingle(),
    supabase
      .from("cooks")
      .select("name, whatsapp_phone, arrival_time, lead_minutes, consent_given_at, opted_out_at")
      .limit(1)
      .maybeSingle(),
  ]);
  const optedIn = Boolean(me?.whatsapp_opt_in_at);
  const phone = me?.phone ? formatIndianMobile(`+${String(me.phone).replace(/\D/g, "")}`) : "";

  const sender = senderNumber();
  const helloLink = sender ? `https://wa.me/${sender}?text=${encodeURIComponent("नमस्ते")}` : null;
  const qr = helloLink
    ? await QRCode.toString(helloLink, { type: "svg", margin: 1, color: { dark: "#1C1A17", light: "#FAF7F2" } })
    : null;
  const cookLink =
    cook && helloLink
      ? `https://wa.me/${String(cook.whatsapp_phone).replace(/\D/g, "")}?text=${encodeURIComponent(
          m("cookLinkText", { name: cook.name, link: helloLink }),
        )}`
      : null;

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
      {!sender && <p className="notice">{m("notReady")}</p>}

      <section className="wa-section">
        <h2 className="section-title">{m("familyTitle")}</h2>
        <p>{optedIn ? m("familyOn", { app, phone }) : m("familyOff")}</p>
        <form action={setNightlyMessage}>
          <input type="hidden" name="on" value={optedIn ? "0" : "1"} />
          <button type="submit" className={optedIn ? "button button-quiet" : "button"}>
            {optedIn ? m("turnOff") : m("turnOn")}
          </button>
        </form>
        {!optedIn && <p className="muted small">{m("consentNote", { app })}</p>}
      </section>

      <section className="wa-section">
        <h2 className="section-title">{m("cookTitle")}</h2>
        {!cook ? (
          <p>{m("noCook")}</p>
        ) : cook.consent_given_at ? (
          <p>{m("cookConnected", { name: cook.name, time: spokenTime(cookSendMinutes(cook), "en") })}</p>
        ) : (
          <>
            <p>{cook.opted_out_at ? m("cookSaidNo", { name: cook.name }) : m("cookNotConnected", { name: cook.name })}</p>
            {qr && (
              <>
                <div className="wa-qr" role="img" aria-label="QR code" dangerouslySetInnerHTML={{ __html: qr }} />
                <p className="muted small">{m("cookScan")}</p>
              </>
            )}
            {cookLink && (
              <a href={cookLink} className="button button-quiet button-link" target="_blank" rel="noreferrer">
                {m("sendCookLink", { name: cook.name })}
              </a>
            )}
          </>
        )}
      </section>
    </main>
  );
}
