import en from "@/messages/en.json";
import hi from "@/messages/hi.json";

export type Locale = "en" | "hi";
type Messages = typeof en;
type Section = keyof Messages;

const catalogs: Record<Locale, Messages> = { en, hi };

// t("en", "home", "signedInAs", { phone }) -> "Logged in as +91 98765 43210"
export function t<S extends Section>(
  locale: Locale,
  section: S,
  key: keyof Messages[S],
  vars: Record<string, string> = {},
): string {
  const text = (catalogs[locale][section] as Record<string, string>)[key as string];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? `{${name}}`);
}

export function messagesFor(locale: Locale): Messages {
  return catalogs[locale];
}
