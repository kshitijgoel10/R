import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { runTick } from "@/lib/jobs/tick";
import { createAdminClient } from "@/lib/supabase/admin";
import { whatsapp } from "@/lib/whatsapp";

// Called every 10 to 15 minutes by a scheduler (see docs/SCHEDULING.md) with
// "Authorization: Bearer <CRON_SECRET>". Safe to call more often, or twice.
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function handle(request: NextRequest) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  // Local testing only: ?now=2026-12-15T21:05:00%2B05:30 runs the tick as if it were then.
  const at = process.env.NODE_ENV === "development" ? request.nextUrl.searchParams.get("now") : null;
  const now = at ? new Date(at) : new Date();
  if (Number.isNaN(now.getTime())) return new Response("Bad now", { status: 400 });
  const report = await runTick(createAdminClient(), whatsapp(), now);
  return Response.json(report);
}

export const GET = handle;
export const POST = handle;
