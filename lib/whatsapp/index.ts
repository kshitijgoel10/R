import "server-only";
import { DryRunProvider } from "./dry-run";
import { MetaCloudProvider } from "./meta-cloud";
import type { WhatsAppProvider } from "./types";

// WHATSAPP_PROVIDER=meta sends for real through Meta's Cloud API. Anything else
// (or missing Meta settings) is a dry run: messages are logged, never sent.
export function whatsapp(): WhatsAppProvider {
  const secret = process.env.WHATSAPP_WEBHOOK_SECRET ?? "";
  const token = process.env.WHATSAPP_API_KEY;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (process.env.WHATSAPP_PROVIDER === "meta" && token && phoneNumberId && secret) {
    return new MetaCloudProvider({ token, phoneNumberId, appSecret: secret });
  }
  return new DryRunProvider(secret);
}

// The business number families and cooks message, for wa.me links.
export function senderNumber(): string | null {
  const n = (process.env.WHATSAPP_SENDER_NUMBER ?? "").replace(/\D/g, "");
  return n.length >= 10 ? n : null;
}

export type { WhatsAppProvider } from "./types";
