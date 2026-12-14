import "server-only";
import { z } from "zod";

// Hindi text-to-speech for the cook's voice note. One provider for now:
// Google Cloud Text-to-Speech (TTS_PROVIDER=google, TTS_API_KEY=an API key with
// the Text-to-Speech API enabled). Without it there is no voice note, and the
// cook is told to read the message instead.

export type Speech = { audio: Uint8Array; mimeType: string };

const googleResponse = z.object({ audioContent: z.string().min(1) });

export function ttsConfigured(): boolean {
  return process.env.TTS_PROVIDER === "google" && Boolean(process.env.TTS_API_KEY);
}

export async function speak(text: string, lang: "hi" | "en"): Promise<Speech | null> {
  if (!ttsConfigured()) return null;
  try {
    const res = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(process.env.TTS_API_KEY!)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { text },
          voice: { languageCode: lang === "hi" ? "hi-IN" : "en-IN", ssmlGender: "FEMALE" },
          // WhatsApp plays OGG/Opus as a voice note.
          audioConfig: { audioEncoding: "OGG_OPUS", speakingRate: 0.9 },
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) {
      console.error("tts failed", res.status, await res.text().catch(() => ""));
      return null;
    }
    const parsed = googleResponse.safeParse(await res.json());
    if (!parsed.success) return null;
    return { audio: new Uint8Array(Buffer.from(parsed.data.audioContent, "base64")), mimeType: "audio/ogg" };
  } catch (err) {
    console.error("tts failed", err);
    return null;
  }
}
