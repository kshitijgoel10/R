import { appName } from "@/lib/env";
import { t } from "@/lib/i18n";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  // Logged-out visitors have no household language yet; English for now.
  const locale = "en";
  return (
    <main className="screen">
      <p className="eyebrow">{appName()}</p>
      <h1 className="headline">{t(locale, "login", "headline")}</h1>
      <p className="lede">{t(locale, "login", "subline")}</p>
      <LoginForm locale={locale} />
    </main>
  );
}
