"use client";

import { useActionState } from "react";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { formatIndianMobile } from "@/lib/phone";
import { loginAction, type LoginState } from "./actions";

const initialState: LoginState = { step: "phone" };

export function LoginForm({ locale }: { locale: Locale }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const m = (key: Parameters<typeof t<"login">>[2], vars?: Record<string, string>) =>
    t(locale, "login", key, vars);

  if (state.step === "code" && state.phone) {
    return (
      <form action={formAction} className="stack" noValidate>
        <p className="muted">{m("codeSentTo", { phone: formatIndianMobile(state.phone) })}</p>
        <label className="field">
          <span className="field-label">{m("codeLabel")}</span>
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            className="input input-code"
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? "login-error" : undefined}
          />
        </label>
        {state.error && (
          <p id="login-error" className="error" role="alert">
            {m(state.error)}
          </p>
        )}
        <div className="actions">
          <button type="submit" name="intent" value="verify" className="button" disabled={pending}>
            {pending ? m("verifying") : m("verify")}
          </button>
          <button
            type="submit"
            name="intent"
            value="reset"
            className="button button-quiet"
            formNoValidate
            disabled={pending}
          >
            {m("changeNumber")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form action={formAction} className="stack" noValidate>
      <label className="field">
        <span className="field-label">{m("phoneLabel")}</span>
        <span className="phone-row">
          <span className="phone-prefix" aria-hidden="true">
            +91
          </span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder={m("phonePlaceholder")}
            required
            autoFocus
            className="input"
            aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? "login-error" : undefined}
          />
        </span>
      </label>
      {state.error && (
        <p id="login-error" className="error" role="alert">
          {m(state.error)}
        </p>
      )}
      <div className="actions">
        <button type="submit" name="intent" value="send" className="button" disabled={pending}>
          {pending ? m("sending") : m("sendCode")}
        </button>
      </div>
    </form>
  );
}
