"use server";

import { redirect } from "next/navigation";
import { ensureHousehold } from "@/lib/household";
import { isOtpCode, normalizeIndianMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  step: "phone" | "code";
  phone?: string; // E.164, set once a code has been sent
  error?: "errorPhone" | "errorCode" | "errorSend" | "errorVerify";
};

export async function loginAction(prev: LoginState, formData: FormData): Promise<LoginState> {
  const intent = formData.get("intent");

  if (intent === "reset") return { step: "phone" };

  if (intent === "send") {
    const phone = normalizeIndianMobile(String(formData.get("phone") ?? ""));
    if (!phone) return { step: "phone", error: "errorPhone" };

    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({ phone, options: { channel: "sms" } });
    if (error) {
      console.error("signInWithOtp failed", error.status, error.message);
      return { step: "phone", error: "errorSend" };
    }
    return { step: "code", phone };
  }

  if (intent === "verify") {
    const phone = prev.phone;
    if (!phone) return { step: "phone" };
    const token = String(formData.get("code") ?? "").trim();
    if (!isOtpCode(token)) return { step: "code", phone, error: "errorCode" };

    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
    if (error) return { step: "code", phone, error: "errorVerify" };

    try {
      await ensureHousehold(supabase);
    } catch (err) {
      // Logged in anyway; the home screen offers a retry.
      console.error("create_household failed", err);
    }
    redirect("/");
  }

  return prev;
}
