import { redirect } from "next/navigation";
import { ensureHousehold } from "@/lib/household";
import type { Locale } from "@/lib/i18n";
import { loadEssentials } from "@/lib/setup/data";
import { createClient } from "@/lib/supabase/server";
import { EssentialsForm } from "./essentials-form";

export const metadata = { title: "Essentials" };

export default async function EssentialsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  await ensureHousehold(supabase);

  const initial = await loadEssentials(supabase);
  const locale: Locale = "en";
  return <EssentialsForm locale={locale} initial={initial} />;
}
