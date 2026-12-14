import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { handleInbound } from "@/lib/jobs/inbound";
import { createAdminClient } from "@/lib/supabase/admin";
import { whatsapp } from "@/lib/whatsapp";
import { applyStatus } from "@/lib/whatsapp/outbox";

// Meta calls GET once to check the URL, then POSTs every message and delivery
// status. Each POST is signed with the app secret (X-Hub-Signature-256).

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (q.get("hub.mode") === "subscribe" && token && same(q.get("hub.verify_token") ?? "", token)) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  const wa = whatsapp();
  if (!wa.verifySignature(raw, request.headers)) return new Response("Bad signature", { status: 401 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const { inbound, statuses } = wa.parseWebhook(body);
  const db = createAdminClient();
  const results: string[] = [];
  for (const s of statuses) await applyStatus(db, s.providerMessageId, s.status, s.error);
  for (const m of inbound) {
    try {
      results.push(await handleInbound(db, wa, m));
    } catch (err) {
      // Answer 200 anyway: Meta would retry the whole batch, and the messages
      // that worked must not be handled twice (they're recorded, so they won't).
      console.error("whatsapp inbound failed", m.providerMessageId, err);
      results.push("error");
    }
  }
  return Response.json({ ok: true, results });
}
