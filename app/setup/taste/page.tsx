import { redirect } from "next/navigation";
import { ensureHousehold } from "@/lib/household";
import type { Locale } from "@/lib/i18n";
import { loadTaste } from "@/lib/setup/data";
import { createClient } from "@/lib/supabase/server";
import { TasteSwipe } from "./taste-swipe";

export const metadata = { title: "Taste" };

export default async function TastePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  await ensureHousehold(supabase);

  const { from } = await searchParams;
  const { dishes, answers } = await loadTaste(supabase);
  const locale: Locale = "en";

  return (
    <TasteSwipe
      locale={locale}
      dishes={dishes}
      initialAnswers={answers}
      // Coming back from Home to change answers starts at the first card and
      // returns Home; first-time setup resumes where it stopped and goes on.
      startAtFirst={from === "home"}
      next={from === "home" ? "/" : "/setup/essentials"}
    />
  );
}
