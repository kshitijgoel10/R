import { randomUUID } from "node:crypto";
import { parseMetaWebhook, signatureMatches } from "./meta-cloud";
import { renderTemplate } from "./templates";
import type { SendResult, SessionMessage, TemplateMessage, WebhookResult, WhatsAppProvider } from "./types";

// Sends nothing. Each "sent" message is only written to the messages table (by
// the caller) and the server log, so a full day can be tested without a number.
// Webhooks use Meta's format and signature, so tests can post fake replies.
export class DryRunProvider implements WhatsAppProvider {
  readonly name = "dry_run";
  constructor(private readonly appSecret: string) {}

  async sendTemplate(m: TemplateMessage): Promise<SendResult> {
    console.info(`[whatsapp dry run] ${m.template} (${m.lang}) to ${m.to}\n${renderTemplate(m.template, m.lang, m.params)}`);
    return { ok: true, providerMessageId: `dry_${randomUUID()}` };
  }

  async sendSession(m: SessionMessage): Promise<SendResult> {
    const what = m.kind === "audio" ? `audio, ${m.audio.byteLength} bytes` : m.text;
    console.info(`[whatsapp dry run] ${m.kind} to ${m.to}: ${what}`);
    return { ok: true, providerMessageId: `dry_${randomUUID()}` };
  }

  verifySignature(rawBody: string, headers: Headers): boolean {
    return signatureMatches(rawBody, headers.get("x-hub-signature-256"), this.appSecret);
  }

  parseWebhook(body: unknown): WebhookResult {
    return parseMetaWebhook(body);
  }
}
