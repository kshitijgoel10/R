import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Household = { id: string; name: string | null };

export async function getMyHousehold(supabase: SupabaseClient): Promise<Household | null> {
  // RLS limits households to the caller's own, so at most one row comes back.
  const { data, error } = await supabase.from("households").select("id, name").maybeSingle();
  if (error) throw error;
  return data;
}

// A new login has no household, and RLS blocks every insert until it has one,
// so the first household is made by the create_household() database function
// (see docs/SCHEMA_CHANGES.md). Name, city and PIN are filled in during setup.
export async function ensureHousehold(supabase: SupabaseClient): Promise<Household> {
  const existing = await getMyHousehold(supabase);
  if (existing) return existing;

  const { data: id, error } = await supabase.rpc("create_household", {});
  if (error) {
    // Two tabs racing: the other one created it first.
    const again = await getMyHousehold(supabase);
    if (again) return again;
    throw error;
  }
  return { id: id as string, name: null };
}
