// Seeds the shared dish catalogue.
//
//   npm run seed:dishes   upserts the 60 dishes into the Supabase project in
//                         .env.local (needs SUPABASE_SERVICE_ROLE_KEY)
//   npm run seed:sql      rewrites supabase/seed.sql, used by `supabase db reset`
//
// Both are safe to run again: dishes are matched by English name, so existing
// rows are updated in place and their ids (and taste scores) are kept.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SEED_DISHES } from "../lib/dishes/seed-data";
import { dishesSeedSql, toDishRow } from "../lib/dishes/rows";

async function writeSql() {
  const path = join(__dirname, "..", "supabase", "seed.sql");
  writeFileSync(path, dishesSeedSql(SEED_DISHES));
  console.log(`Wrote ${SEED_DISHES.length} dishes to ${path}`);
}

async function upsertToSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.",
    );
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const { data: existing, error: readError } = await supabase
    .from("dishes")
    .select("id, name_en");
  if (readError) throw readError;
  const idByName = new Map(existing.map((d) => [d.name_en as string, d.id as string]));

  const rows = SEED_DISHES.map(toDishRow);
  const toInsert = rows.filter((r) => !idByName.has(r.name_en));
  const toUpdate = rows.filter((r) => idByName.has(r.name_en));

  if (toInsert.length > 0) {
    const { error } = await supabase.from("dishes").insert(toInsert);
    if (error) throw error;
  }
  for (const row of toUpdate) {
    const { error } = await supabase
      .from("dishes")
      .update(row)
      .eq("id", idByName.get(row.name_en)!);
    if (error) throw error;
  }
  console.log(`Dishes: ${toInsert.length} added, ${toUpdate.length} updated.`);
}

const run = process.argv.includes("--sql") ? writeSql : upsertToSupabase;
run().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
