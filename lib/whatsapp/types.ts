import type { Lang, TemplateName } from "./templates";

// One interface for every WhatsApp provider (CLAUDE.md: the provider can change).
// Phone numbers are E.164 ("+919876543210").

export type TemplateMessage = {
  to: string;
  template: TemplateName;
  lang: Lang;
  params: string[];
  // One payload per quick-reply button, in template order.
  buttonPayloads: string[];
  headerImageUrl?: string;
};

// A free-form message. Only allowed inside 24 hours of the person's last message.
export type SessionMessage =
  | { to: string; kind: "text"; text: string }
  | { to: string; kind: "buttons"; text: string; buttons: { id: string; title: string }[] }
  | { to: string; kind: "audio"; audio: Uint8Array; mimeType: string };

export type SendResult = { ok: true; providerMessageId: string } | { ok: false; error: string };

export type InboundMessage = {
  providerMessageId: string;
  from: string; // E.164
  at: Date;
  // Button taps carry the payload the app attached; text carries what they typed.
  kind: "button" | "text" | "audio" | "other";
  payload: string | null;
  text: string | null;
};

export type StatusUpdate = { providerMessageId: string; status: string; error: string | null };

export type WebhookResult = { inbound: InboundMessage[]; statuses: StatusUpdate[] };

export interface WhatsAppProvider {
  readonly name: string;
  sendTemplate(m: TemplateMessage): Promise<SendResult>;
  sendSession(m: SessionMessage): Promise<SendResult>;
  // Checks the signature on a webhook POST. Must use the raw body.
  verifySignature(rawBody: string, headers: Headers): boolean;
  parseWebhook(body: unknown): WebhookResult;
}
