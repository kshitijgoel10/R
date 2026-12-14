import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type {
  InboundMessage,
  SendResult,
  SessionMessage,
  StatusUpdate,
  TemplateMessage,
  WebhookResult,
  WhatsAppProvider,
} from "./types";

// Meta's WhatsApp Cloud API, called directly (no BSP).
// Docs: developers.facebook.com/documentation/business-messaging/whatsapp
export const GRAPH_VERSION = "v25.0";

export type MetaConfig = {
  token: string; // permanent system-user token (WHATSAPP_API_KEY)
  phoneNumberId: string; // WHATSAPP_PHONE_NUMBER_ID
  appSecret: string; // WHATSAPP_WEBHOOK_SECRET: signs webhook POSTs
  fetchImpl?: typeof fetch;
};

export function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function signBody(rawBody: string, appSecret: string): string {
  return `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
}

export function signatureMatches(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const expected = Buffer.from(signBody(rawBody, appSecret));
  const got = Buffer.from(header.trim());
  return expected.length === got.length && timingSafeEqual(expected, got);
}

// Only the fields the app reads. Everything else in Meta's payload is ignored.
const webhookSchema = z.object({
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              value: z
                .object({
                  messages: z
                    .array(
                      z.object({
                        id: z.string(),
                        from: z.string(),
                        timestamp: z.string().optional(),
                        type: z.string(),
                        text: z.object({ body: z.string() }).optional(),
                        button: z.object({ payload: z.string().optional(), text: z.string().optional() }).optional(),
                        interactive: z
                          .object({
                            type: z.string(),
                            button_reply: z.object({ id: z.string(), title: z.string().optional() }).optional(),
                          })
                          .optional(),
                      }),
                    )
                    .optional(),
                  statuses: z
                    .array(
                      z.object({
                        id: z.string(),
                        status: z.string(),
                        errors: z.array(z.object({ title: z.string().optional(), message: z.string().optional() })).optional(),
                      }),
                    )
                    .optional(),
                })
                .optional(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

export function parseMetaWebhook(body: unknown): WebhookResult {
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) return { inbound: [], statuses: [] };
  const inbound: InboundMessage[] = [];
  const statuses: StatusUpdate[] = [];
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      for (const m of change.value?.messages ?? []) {
        const at = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
        const base = { providerMessageId: m.id, from: `+${digitsOnly(m.from)}`, at };
        if (m.type === "button" && m.button) {
          // A quick-reply tap on a template message.
          inbound.push({ ...base, kind: "button", payload: m.button.payload ?? null, text: m.button.text ?? null });
        } else if (m.type === "interactive" && m.interactive?.button_reply) {
          // A tap on a session message's reply button.
          const r = m.interactive.button_reply;
          inbound.push({ ...base, kind: "button", payload: r.id, text: r.title ?? null });
        } else if (m.type === "text" && m.text) {
          inbound.push({ ...base, kind: "text", payload: null, text: m.text.body });
        } else if (m.type === "audio") {
          inbound.push({ ...base, kind: "audio", payload: null, text: null });
        } else {
          inbound.push({ ...base, kind: "other", payload: null, text: null });
        }
      }
      for (const s of change.value?.statuses ?? []) {
        const e = s.errors?.[0];
        statuses.push({ providerMessageId: s.id, status: s.status, error: e ? (e.message ?? e.title ?? "error") : null });
      }
    }
  }
  return { inbound, statuses };
}

export class MetaCloudProvider implements WhatsAppProvider {
  readonly name = "meta";
  private readonly fetch: typeof fetch;

  constructor(private readonly cfg: MetaConfig) {
    this.fetch = cfg.fetchImpl ?? fetch;
  }

  private url(path: string) {
    return `https://graph.facebook.com/${GRAPH_VERSION}/${this.cfg.phoneNumberId}/${path}`;
  }

  private async post(body: object): Promise<SendResult> {
    try {
      const res = await this.fetch(this.url("messages"), {
        method: "POST",
        headers: { Authorization: `Bearer ${this.cfg.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...body }),
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
      if (!res.ok || !json.messages?.[0]?.id) {
        return { ok: false, error: json.error?.message ?? `HTTP ${res.status}` };
      }
      return { ok: true, providerMessageId: json.messages[0].id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  sendTemplate(m: TemplateMessage): Promise<SendResult> {
    const components: object[] = [];
    if (m.headerImageUrl) {
      components.push({ type: "header", parameters: [{ type: "image", image: { link: m.headerImageUrl } }] });
    }
    components.push({ type: "body", parameters: m.params.map((text) => ({ type: "text", text })) });
    m.buttonPayloads.forEach((payload, index) => {
      components.push({ type: "button", sub_type: "quick_reply", index: String(index), parameters: [{ type: "payload", payload }] });
    });
    return this.post({
      to: digitsOnly(m.to),
      type: "template",
      template: { name: m.template, language: { code: m.lang }, components },
    });
  }

  async sendSession(m: SessionMessage): Promise<SendResult> {
    const to = digitsOnly(m.to);
    if (m.kind === "text") return this.post({ to, type: "text", text: { body: m.text, preview_url: true } });
    if (m.kind === "buttons") {
      return this.post({
        to,
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: m.text },
          action: { buttons: m.buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.title.slice(0, 20) } })) },
        },
      });
    }
    // Audio: upload the file first, then send it by media id.
    const mediaId = await this.upload(m.audio, m.mimeType);
    if (!mediaId.ok) return mediaId;
    return this.post({ to, type: "audio", audio: { id: mediaId.providerMessageId } });
  }

  private async upload(bytes: Uint8Array, mimeType: string): Promise<SendResult> {
    try {
      const form = new FormData();
      form.append("messaging_product", "whatsapp");
      form.append("type", mimeType);
      form.append("file", new Blob([bytes as BlobPart], { type: mimeType }), "voice.ogg");
      const res = await this.fetch(this.url("media"), {
        method: "POST",
        headers: { Authorization: `Bearer ${this.cfg.token}` },
        body: form,
        signal: AbortSignal.timeout(20_000),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
      if (!res.ok || !json.id) return { ok: false, error: json.error?.message ?? `upload HTTP ${res.status}` };
      return { ok: true, providerMessageId: json.id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  verifySignature(rawBody: string, headers: Headers): boolean {
    return signatureMatches(rawBody, headers.get("x-hub-signature-256"), this.cfg.appSecret);
  }

  parseWebhook(body: unknown): WebhookResult {
    return parseMetaWebhook(body);
  }
}
