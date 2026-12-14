"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { saveEssentials } from "@/app/setup/actions";
import { type Locale, t } from "@/lib/i18n";
import {
  type CookingMode,
  type EssentialsForm as Form,
  type FieldErrors,
  type MemberInput,
  COOKING_MODES,
  GOALS_SHOWN,
  MAX_ROTI,
  WEEK_ORDER,
  blankMember,
  inputFromForm,
  usualRotiPerNight,
  validateEssentials,
} from "@/lib/setup/essentials";

type Props = { locale: Locale; initial: Form };

type EssentialsKey = Parameters<typeof t<"essentials">>[2];
type DaysKey = Parameters<typeof t<"days">>[2];

const MODE_LABEL: Record<CookingMode, EssentialsKey> = {
  cook: "modeCook",
  self: "modeSelf",
  mix: "modeMix",
};

export function EssentialsForm({ locale, initial }: Props) {
  const router = useRouter();
  const uid = useId();
  const m = (key: EssentialsKey, vars?: Record<string, string>) => t(locale, "essentials", key, vars);
  const day = (key: DaysKey) => t(locale, "days", key);

  const [form, setForm] = useState<Form>(initial);
  // Errors show after the first try to save, then update as fields are fixed.
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  const live = validateEssentials(inputFromForm(form));
  const errors: FieldErrors = showErrors && !live.ok ? live.errors : serverErrors;
  const err = (path: string) => (errors[path] ? m(errors[path]) : undefined);
  const update = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const updateMember = (i: number, patch: Partial<MemberInput>) =>
    setForm((f) => ({ ...f, members: f.members.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const updateCooking = (patch: Partial<Form["cooking"]>) =>
    setForm((f) => ({ ...f, cooking: { ...f.cooking, ...patch } }));
  const toggle = (list: number[], d: number) =>
    list.includes(d) ? list.filter((x) => x !== d) : [...list, d];

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setSaveFailed(false);
    const input = inputFromForm(form);
    const checked = validateEssentials(input);
    setServerErrors({});
    if (!checked.ok) {
      setShowErrors(true);
      focusFirstError(uid, checked.errors);
      return;
    }
    startSaving(async () => {
      const res = await saveEssentials(input);
      if (res.ok) {
        router.push("/");
        return;
      }
      if (res.errors) {
        setServerErrors(res.errors);
        focusFirstError(uid, res.errors);
      } else setSaveFailed(true);
    });
  };

  const roti = usualRotiPerNight(form.members);
  const hasCook = form.cooking.mode !== "self";
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <main className="screen">
      <p className="eyebrow">{m("eyebrow")}</p>
      <h1 className="headline">{m("headline")}</h1>
      <p className="lede">{m("lede")}</p>

      <form onSubmit={submit} noValidate className="essentials">
        {/* People */}
        <section aria-labelledby={`${uid}-people`}>
          <h2 id={`${uid}-people`} className="section-title">
            {m("peopleTitle")}
          </h2>
          {err("members") && (
            <p className="error" role="alert">
              {err("members")}
            </p>
          )}
          <ul className="people">
            {form.members.map((p, i) => {
              const who = p.name.trim() || m("thisPerson");
              const nameErr = err(`members.${i}.name`);
              return (
                <li key={p.id ?? `new-${i}`} className="person">
                  <div className="person-top">
                    <label className="field person-name">
                      <span className="visually-hidden">{m("nameLabel")}</span>
                      <input
                        id={`${uid}-members.${i}.name`}
                        className="input"
                        value={p.name}
                        placeholder={m("nameLabel")}
                        autoComplete="off"
                        maxLength={40}
                        onChange={(e) => updateMember(i, { name: e.target.value })}
                        aria-invalid={Boolean(nameErr)}
                        aria-describedby={nameErr ? `${uid}-members.${i}.name-err` : undefined}
                      />
                    </label>
                    <div className="stepper" role="group" aria-label={`${m("rotiLabel")}: ${who}`}>
                      <button
                        type="button"
                        className="stepper-button"
                        aria-label={m("fewerRoti", { name: who })}
                        disabled={p.roti <= 0}
                        onClick={() => updateMember(i, { roti: p.roti - 1 })}
                      >
                        −
                      </button>
                      <span className="stepper-value" aria-live="polite">
                        {p.roti}
                        <span className="stepper-unit">{m("rotiLabel")}</span>
                      </span>
                      <button
                        type="button"
                        className="stepper-button"
                        aria-label={m("moreRoti", { name: who })}
                        disabled={p.roti >= MAX_ROTI}
                        onClick={() => updateMember(i, { roti: p.roti + 1 })}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {nameErr && (
                    <p id={`${uid}-members.${i}.name-err`} className="error">
                      {nameErr}
                    </p>
                  )}
                  <label className="field">
                    <span className="visually-hidden">{m("goalLabel")}</span>
                    <select
                      className="input select"
                      value={p.goal}
                      onChange={(e) => updateMember(i, { goal: e.target.value as MemberInput["goal"] })}
                    >
                      {GOALS_SHOWN.map((g) => (
                        <option key={g} value={g}>
                          {m(`goal_${g}` as EssentialsKey)}
                        </option>
                      ))}
                      {/* A goal set elsewhere but not offered here stays selectable. */}
                      {!(GOALS_SHOWN as readonly string[]).includes(p.goal) && (
                        <option value={p.goal}>{m(`goal_${p.goal}` as EssentialsKey)}</option>
                      )}
                    </select>
                  </label>
                  <div className="person-bottom">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={p.atHome}
                        onChange={(e) => updateMember(i, { atHome: e.target.checked })}
                      />
                      <span>{m("atHome")}</span>
                    </label>
                    {form.members.length > 1 && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => update({ members: form.members.filter((_, j) => j !== i) })}
                      >
                        {m("remove", { name: who })}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="button button-quiet"
            onClick={() => update({ members: [...form.members, blankMember()] })}
          >
            {m("addPerson")}
          </button>
          <p className="muted small summary">{m("rotiSummary", { count: String(roti) })}</p>
        </section>

        {/* Who cooks */}
        <section aria-labelledby={`${uid}-cook`}>
          <h2 id={`${uid}-cook`} className="section-title">
            {m("cookTitle")}
          </h2>
          <div className="segmented" role="radiogroup" aria-labelledby={`${uid}-cook`}>
            {COOKING_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={form.cooking.mode === mode}
                className="segment"
                onClick={() => updateCooking({ mode })}
              >
                {m(MODE_LABEL[mode])}
              </button>
            ))}
          </div>

          {hasCook && (
            <div className="cook-fields">
              <TextField
                id={`${uid}-cooking.name`}
                label={m("cookName")}
                value={form.cooking.name}
                onChange={(name) => updateCooking({ name })}
                error={err("cooking.name")}
                autoComplete="off"
              />
              <label className="field">
                <span className="field-label">{m("cookPhone")}</span>
                <span className="phone-row">
                  <span className="phone-prefix" aria-hidden="true">
                    +91
                  </span>
                  <input
                    id={`${uid}-cooking.phone`}
                    className="input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="98765 43210"
                    value={form.cooking.phone}
                    onChange={(e) => updateCooking({ phone: e.target.value })}
                    aria-invalid={Boolean(err("cooking.phone"))}
                    aria-describedby={err("cooking.phone") ? `${uid}-cooking.phone-err` : undefined}
                  />
                </span>
                {err("cooking.phone") && (
                  <span id={`${uid}-cooking.phone-err`} className="error">
                    {err("cooking.phone")}
                  </span>
                )}
              </label>
              <label className="field">
                <span className="field-label">{m("cookArrival")}</span>
                <input
                  id={`${uid}-cooking.arrival`}
                  className="input input-time"
                  type="time"
                  step={900}
                  value={form.cooking.arrival}
                  onChange={(e) => updateCooking({ arrival: e.target.value })}
                  aria-invalid={Boolean(err("cooking.arrival"))}
                />
                {err("cooking.arrival") && <span className="error">{err("cooking.arrival")}</span>}
              </label>
              {form.cooking.mode === "mix" && (
                <fieldset className="field days-field">
                  <legend className="field-label">{m("cookDays")}</legend>
                  <DayToggles
                    id={`${uid}-cooking.days`}
                    selected={form.cooking.days}
                    onToggle={(d) => updateCooking({ days: toggle(form.cooking.days, d) })}
                    day={day}
                  />
                  {err("cooking.days") && <span className="error">{err("cooking.days")}</span>}
                </fieldset>
              )}
              <p className="muted small">{m("cookNote")}</p>
            </div>
          )}
        </section>

        {/* Egg */}
        <section aria-labelledby={`${uid}-egg`}>
          <h2 id={`${uid}-egg`} className="section-title">
            {m("eggTitle")}
          </h2>
          <p className="muted" id={`${uid}-egg-q`}>
            {m("eggQuestion")}
          </p>
          <div className="segmented segmented-2" role="radiogroup" aria-labelledby={`${uid}-egg-q`}>
            {([false, true] as const).map((v) => (
              <button
                key={String(v)}
                type="button"
                role="radio"
                aria-checked={form.eatsEgg === v}
                className="segment"
                onClick={() => update({ eatsEgg: v })}
              >
                {m(v ? "eggYes" : "eggNo")}
              </button>
            ))}
          </div>
          {form.eatsEgg && (
            <fieldset className="field days-field">
              <legend className="field-label">{m("noEggDays")}</legend>
              <DayToggles
                selected={form.noEggDays}
                onToggle={(d) => update({ noEggDays: toggle(form.noEggDays, d) })}
                day={day}
              />
            </fieldset>
          )}
        </section>

        {/* PIN code */}
        <section>
          <TextField
            id={`${uid}-pinCode`}
            label={m("pinLabel")}
            hint={m("pinHint")}
            value={form.pinCode}
            onChange={(pinCode) => update({ pinCode: pinCode.replace(/\D/g, "").slice(0, 6) })}
            error={err("pinCode")}
            inputMode="numeric"
            autoComplete="postal-code"
            short
          />
        </section>

        <div className="bottom-actions sticky-actions">
          {hasErrors && (
            <p className="error" role="alert">
              {m("errorForm")}
            </p>
          )}
          {saveFailed && (
            <p className="error" role="alert">
              {m("errorSave")}
            </p>
          )}
          <button type="submit" className="button" disabled={saving}>
            {saving ? m("saving") : m("submit")}
          </button>
        </div>
      </form>
    </main>
  );
}

function TextField(props: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  inputMode?: "numeric" | "text";
  autoComplete?: string;
  short?: boolean;
}) {
  const describedBy = [props.hint && `${props.id}-hint`, props.error && `${props.id}-err`]
    .filter(Boolean)
    .join(" ");
  return (
    <label className="field">
      <span className="field-label">{props.label}</span>
      {props.hint && (
        <span id={`${props.id}-hint`} className="muted small">
          {props.hint}
        </span>
      )}
      <input
        id={props.id}
        className={`input${props.short ? " input-short" : ""}`}
        value={props.value}
        inputMode={props.inputMode}
        autoComplete={props.autoComplete}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={Boolean(props.error)}
        aria-describedby={describedBy || undefined}
      />
      {props.error && (
        <span id={`${props.id}-err`} className="error">
          {props.error}
        </span>
      )}
    </label>
  );
}

function DayToggles({
  id,
  selected,
  onToggle,
  day,
}: {
  id?: string;
  selected: number[];
  onToggle: (d: number) => void;
  day: (key: DaysKey) => string;
}) {
  return (
    <div className="days" id={id} tabIndex={id ? -1 : undefined}>
      {WEEK_ORDER.map((d) => (
        <button
          key={d}
          type="button"
          className="day"
          aria-pressed={selected.includes(d)}
          aria-label={day(`l${d}` as DaysKey)}
          onClick={() => onToggle(d)}
        >
          {day(`d${d}` as DaysKey)}
        </button>
      ))}
    </div>
  );
}

function focusFirstError(uid: string, errors: FieldErrors) {
  const first = Object.keys(errors)[0];
  if (!first) return;
  // Wait a frame so newly shown fields exist.
  requestAnimationFrame(() => {
    const el = document.getElementById(`${uid}-${first}`);
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  });
}
