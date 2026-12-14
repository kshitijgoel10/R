"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { type Locale, t } from "@/lib/i18n";
import type { Option } from "@/lib/planner/service";
import { MOODS, type Mood } from "@/lib/planner/types";
import { confirmPlan, fetchOptions, setEatingOut, setGuests, swapDish } from "./plan-actions";

type Key = Parameters<typeof t<"plan">>[2];

type Props = {
  locale: Locale;
  planId: string;
  status: "draft" | "confirmed" | "changed" | "skipped";
  people: { id: string; name: string }[];
  peopleOut: string[];
  guests: number;
  openChange: boolean;
};

export function PlanControls({ locale, planId, status, people, peopleOut, guests, openChange }: Props) {
  const m = (key: Key, vars?: Record<string, string>) => t(locale, "plan", key, vars);
  const router = useRouter();
  const [open, setOpen] = useState(openChange);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean }>, close = true) => {
    setFailed(false);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setFailed(true);
        return;
      }
      if (close) setOpen(false);
      router.refresh();
    });
  };

  const decided = status === "confirmed" || status === "changed";

  return (
    <>
      <div className="bottom-actions">
        {failed && !open && (
          <p className="error" role="alert">
            {m("saveError")}
          </p>
        )}
        {status === "skipped" ? (
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={() => run(() => setEatingOut(planId, []))}
          >
            {m("planAfterAll")}
          </button>
        ) : (
          <>
            {decided ? (
              <p className="done-line" role="status">
                {m("confirmed")}
              </p>
            ) : (
              <button type="button" className="button" disabled={pending} onClick={() => run(() => confirmPlan(planId))}>
                {m("looksGood")}
              </button>
            )}
            <button type="button" className="button button-quiet" onClick={() => setOpen(true)} disabled={pending}>
              {m("change")}
            </button>
          </>
        )}
      </div>
      {open && (
        <ChangeSheet
          m={m}
          planId={planId}
          people={people}
          peopleOut={peopleOut}
          guests={guests}
          pending={pending}
          failed={failed}
          onClose={() => setOpen(false)}
          run={run}
        />
      )}
    </>
  );
}

function ChangeSheet({
  m,
  planId,
  people,
  peopleOut,
  guests,
  pending,
  failed,
  onClose,
  run,
}: {
  m: (key: Key, vars?: Record<string, string>) => string;
  planId: string;
  people: { id: string; name: string }[];
  peopleOut: string[];
  guests: number;
  pending: boolean;
  failed: boolean;
  onClose: () => void;
  run: (fn: () => Promise<{ ok: boolean }>, close?: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mood, setMood] = useState<Mood | null>(null);
  // Options are kept with the mood they were fetched for; a new mood shows loading.
  const [loaded, setLoaded] = useState<{ mood: Mood | null; options: Option[] } | null>(null);
  const options = loaded && loaded.mood === mood ? loaded.options : null;
  const [out, setOut] = useState<string[]>(peopleOut);
  const [guestCount, setGuestCount] = useState(guests);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    let live = true;
    fetchOptions(planId, mood).then((o) => {
      if (live) setLoaded({ mood, options: o ?? [] });
    });
    return () => {
      live = false;
    };
  }, [planId, mood]);

  const sameOut = out.length === peopleOut.length && out.every((id) => peopleOut.includes(id));

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id="sheet-title" className="section-title">
            {m("sheetTitle")}
          </h2>
          <button type="button" className="link-button" onClick={() => dialog.current?.close()}>
            {m("close")}
          </button>
        </div>

        <section className="sheet-section" aria-labelledby="mood-title">
          <h3 id="mood-title" className="field-label">
            {m("moodTitle")}
          </h3>
          <div className="chips">
            {(Object.keys(MOODS) as Mood[]).map((k) => (
              <button
                key={k}
                type="button"
                className="chip"
                aria-pressed={mood === k}
                onClick={() => setMood(mood === k ? null : k)}
              >
                {m(`mood_${k}` as Key)}
              </button>
            ))}
          </div>
        </section>

        <section className="sheet-section" aria-labelledby="options-title" aria-busy={options === null}>
          <h3 id="options-title" className="field-label">
            {m("optionsTitle")}
          </h3>
          {options === null ? (
            <p className="muted small">{m("optionsLoading")}</p>
          ) : options.length === 0 ? (
            <p className="muted small">{m("noOptions")}</p>
          ) : (
            <ul className="options">
              {options.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    className="option"
                    disabled={pending}
                    aria-label={m("pick", { name: o.name })}
                    onClick={() => run(() => swapDish(planId, o.id, mood))}
                  >
                    <span className="option-name">{o.name}</span>
                    <span className="muted small">
                      {o.minutes ? `${m("minutes", { count: String(o.minutes) })} · ` : ""}
                      {o.reason}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {people.length > 0 && (
          <section className="sheet-section" aria-labelledby="out-title">
            <h3 id="out-title" className="field-label">
              {m("outTitle")}
            </h3>
            <div className="chips">
              {people.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="chip"
                  aria-pressed={out.includes(p.id)}
                  onClick={() => setOut(out.includes(p.id) ? out.filter((x) => x !== p.id) : [...out, p.id])}
                >
                  {p.name}
                </button>
              ))}
            </div>
            {!sameOut && (
              <button
                type="button"
                className="button button-quiet sheet-save"
                disabled={pending}
                onClick={() => run(() => setEatingOut(planId, out))}
              >
                {m("save")}
              </button>
            )}
          </section>
        )}

        <section className="sheet-section" aria-labelledby="guests-title">
          <div className="row-between">
            <h3 id="guests-title" className="field-label">
              {m("guestsTitle")}
            </h3>
            <div className="stepper" role="group" aria-labelledby="guests-title">
              <button
                type="button"
                className="stepper-button"
                aria-label={m("fewerGuests")}
                disabled={guestCount <= 0}
                onClick={() => setGuestCount(guestCount - 1)}
              >
                −
              </button>
              <span className="stepper-value" aria-live="polite">
                {guestCount}
              </span>
              <button
                type="button"
                className="stepper-button"
                aria-label={m("moreGuests")}
                disabled={guestCount >= 20}
                onClick={() => setGuestCount(guestCount + 1)}
              >
                +
              </button>
            </div>
          </div>
          {guestCount !== guests && (
            <button
              type="button"
              className="button button-quiet sheet-save"
              disabled={pending}
              onClick={() => run(() => setGuests(planId, guestCount))}
            >
              {m("save")}
            </button>
          )}
        </section>

        {failed && (
          <p className="error" role="alert">
            {m("saveError")}
          </p>
        )}
      </div>
    </dialog>
  );
}
