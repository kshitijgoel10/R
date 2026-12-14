import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderTemplate } from "./templates";
import type { InboundMessage, SendResult, SessionMessage, TemplateMessage, WhatsAppProvider } from "./types";

export const MAX_ATTEMPTS = 3;
const WINDOW_MS = 24 * 60 * 60 * 1000;

type Audience = "family" | "cook";

export type Outgoing =
  | { kind: "template"; message: TemplateMessage }
  | { kind: "session"; message: SessionMessage };

export type SendOnceResult = "sent" | "already_sent" | "failed" | "gave_up";

function describe(o: Outgoing): { template: string | null; payload: object } {
  if (o.kind === "template") {
    const m = o.message;
    return {
      template: m.template,
      payload: { lang: m.lang, params: m.params, buttons: m.buttonPayloads, text: renderTemplate(m.template, m.lang, m.params) },
    };
  }
  const m = o.message;
  return { template: null, payload: m.kind === "audio" ? { kind: "audio", bytes: m.audio.byteLength } : m };
}

// Sends a message at most once per idempotency key. The key is claimed with an
// insert before sending, so two runs of the same job can't both send. A failed
// send is retried on later runs, up to MAX_ATTEMPTS.
export async function sendOnce(
  db: SupabaseClient,
  wa: WhatsAppProvider,
  args: { key: string; householdId: string; audience: Audience; outgoing: Outgoing },
): Promise<SendOnceResult> {
  const { template, payload } = describe(args.outgoing);
  const to = args.outgoing.message.to;

  const claim = await db
    .from("messages")
    .insert({
      household_id: args.householdId,
      direction: "out",
      audience: args.audience,
      template,
      idempotency_key: args.key,
      payload,
      to_phone: to,
      status: "sending",
      attempts: 1,
    })
    .select("id")
    .maybeSingle();

  let rowId: number;
  if (claim.error) {
    if (claim.error.code !== "23505") throw claim.error;
    // Someone has this key. Retry only if their send failed.
    const { data: row, error } = await db
      .from("messages")
      .select("id, status, attempts")
      .eq("idempotency_key", args.key)
      .single();
    if (error) throw error;
    if (row.status !== "failed") return "already_sent";
    if (row.attempts >= MAX_ATTEMPTS) return "gave_up";
    const retry = await db
      .from("messages")
      .update({ status: "sending", attempts: row.attempts + 1, updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("status", "failed") // another run may have taken it meanwhile
      .select("id");
    if (retry.error) throw retry.error;
    if (!retry.data?.length) return "already_sent";
    rowId = row.id;
  } else {
    rowId = claim.data!.id;
  }

  let result: SendResult;
  try {
    result =
      args.outgoing.kind === "template"
        ? await wa.sendTemplate(args.outgoing.message)
        : await wa.sendSession(args.outgoing.message);
  } catch (err) {
    result = { ok: false, error: err instanceof Error ? err.message : String(err) };
  }

  await db
    .from("messages")
    .update(
      result.ok
        ? { status: "sent", provider_message_id: result.providerMessageId, error: null, updated_at: new Date().toISOString() }
        : { status: "failed", error: result.error.slice(0, 500), updated_at: new Date().toISOString() },
    )
    .eq("id", rowId);
  if (!result.ok) console.error(`whatsapp send failed (${args.key})`, result.error);
  return result.ok ? "sent" : "failed";
}

// A free-form reply to someone who just wrote to us (their 24-hour window is open).
// Keyed by the inbound message, so a webhook delivered twice replies once.
export function reply(
  db: SupabaseClient,
  wa: WhatsAppProvider,
  args: { inbound: InboundMessage; householdId: string; audience: Audience; message: SessionMessage; n?: number },
) {
  return sendOnce(db, wa, {
    key: `reply:${args.inbound.providerMessageId}:${args.n ?? 0}`,
    householdId: args.householdId,
    audience: args.audience,
    outgoing: { kind: "session", message: args.message },
  });
}

// Records an inbound message once. Returns false if it was already recorded
// (Meta retries webhooks), so the caller skips handling it again.
export async function recordInbound(
  db: SupabaseClient,
  args: { inbound: InboundMessage; householdId: string | null; audience: Audience },
): Promise<boolean> {
  const m = args.inbound;
  const { error } = await db.from("messages").insert({
    household_id: args.householdId,
    direction: "in",
    audience: args.audience,
    idempotency_key: `in:${m.providerMessageId}`,
    provider_message_id: m.providerMessageId,
    to_phone: m.from,
    payload: { kind: m.kind, payload: m.payload, text: m.text },
    status: "received",
    created_at: m.at.toISOString(),
  });
  if (error?.code === "23505") return false;
  if (error) throw error;
  return true;
}

// True when this person wrote to us in the last 24 hours, so a free-form
// message (text, audio) is allowed without a template.
export async function windowOpen(db: SupabaseClient, phone: string, now = new Date()): Promise<boolean> {
  const { data, error } = await db
    .from("messages")
    .select("created_at")
    .eq("to_phone", phone)
    .eq("direction", "in")
    .gte("created_at", new Date(now.getTime() - WINDOW_MS).toISOString())
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

// The last message we sent this person, to know what a free-text reply answers.
export async function lastOutbound(db: SupabaseClient, phone: string) {
  const { data, error } = await db
    .from("messages")
    .select("idempotency_key, template, payload, created_at")
    .eq("to_phone", phone)
    .eq("direction", "out")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as { idempotency_key: string; template: string | null; payload: Record<string, unknown>; created_at: string } | null;
}

export async function applyStatus(db: SupabaseClient, providerMessageId: string, status: string, error: string | null) {
  await db
    .from("messages")
    .update({ status, error, updated_at: new Date().toISOString() })
    .eq("provider_message_id", providerMessageId)
    .eq("direction", "out");
}
