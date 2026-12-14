"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveTasteAnswers } from "@/app/setup/actions";
import { type Locale, t } from "@/lib/i18n";
import { type TasteDish, type TasteScore, firstUnanswered } from "@/lib/setup/taste";

type Props = {
  locale: Locale;
  dishes: TasteDish[];
  initialAnswers: Record<string, TasteScore>;
  startAtFirst: boolean;
  next: string;
};

const CHOICES: { score: TasteScore; key: "never" | "okay" | "love" }[] = [
  { score: -1, key: "never" },
  { score: 0, key: "okay" },
  { score: 1, key: "love" },
];

export function TasteSwipe({ locale, dishes, initialAnswers, startAtFirst, next }: Props) {
  const router = useRouter();
  const m = (key: Parameters<typeof t<"taste">>[2], vars?: Record<string, string>) =>
    t(locale, "taste", key, vars);
  const ids = dishes.map((d) => d.id);

  const [answers, setAnswers] = useState<Record<string, TasteScore>>(initialAnswers);
  const [index, setIndex] = useState(() =>
    startAtFirst ? 0 : Math.min(firstUnanswered(ids, initialAnswers), Math.max(dishes.length - 1, 0)),
  );
  const [failed, setFailed] = useState(false);
  const [finishing, startFinishing] = useTransition();

  const finish = (all: Record<string, TasteScore>) => {
    setFailed(false);
    startFinishing(async () => {
      // Send every answer on this screen once more, in case a tap's save was lost.
      const batch = ids.filter((id) => id in all).map((id) => ({ dishId: id, score: all[id] }));
      const res = await saveTasteAnswers(batch);
      if (!res.ok) {
        setFailed(true);
        return;
      }
      router.push(next);
    });
  };

  if (dishes.length === 0) {
    return (
      <main className="screen">
        <p className="eyebrow">{m("eyebrow")}</p>
        <h1 className="headline">{m("emptyHeadline")}</h1>
        <p className="lede">{m("emptyBody")}</p>
        <div className="bottom-actions">
          <button type="button" className="button" onClick={() => router.push(next)}>
            {m("continue")}
          </button>
        </div>
      </main>
    );
  }

  const dish = dishes[index];
  const isLast = index === dishes.length - 1;

  const advance = (all: Record<string, TasteScore>) => {
    if (isLast) finish(all);
    else setIndex(index + 1);
  };

  const choose = (score: TasteScore) => {
    const all = { ...answers, [dish.id]: score };
    setAnswers(all);
    // Best effort: the batch at the end catches anything that didn't save.
    void saveTasteAnswers([{ dishId: dish.id, score }]).catch(() => {});
    advance(all);
  };

  return (
    <main className="screen">
      <header className="topbar">
        <p className="eyebrow topbar-eyebrow">{m("eyebrow")}</p>
        <button type="button" className="link-button" onClick={() => finish(answers)} disabled={finishing}>
          {m("skipAll")}
        </button>
      </header>

      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={dishes.length}
        aria-valuenow={index + 1}
        aria-valuetext={m("progress", { done: String(index + 1), total: String(dishes.length) })}
      >
        <div className="progress-fill" style={{ width: `${((index + 1) / dishes.length) * 100}%` }} />
      </div>
      <p className="muted small progress-label">
        {m("progress", { done: String(index + 1), total: String(dishes.length) })}
      </p>

      <article className="taste-card" aria-live="polite">
        <div className="photo-placeholder taste-photo" aria-hidden="true">
          <span lang="hi" className="taste-photo-name">
            {dish.name_hi}
          </span>
        </div>
        <p className="muted small">{m("question")}</p>
        <h1 className="headline">{dish.name_en}</h1>
        <p className="lede" lang="hi">
          {dish.name_hi}
        </p>
        {dish.ingredients.length > 0 && <p className="muted small taste-ingredients">{dish.ingredients.join(", ")}</p>}
      </article>

      <div className="bottom-actions">
        {failed && (
          <div className="notice" role="alert">
            <p className="error">{m("saveError")}</p>
            <button type="button" className="button button-quiet" onClick={() => finish(answers)} disabled={finishing}>
              {m("retry")}
            </button>
          </div>
        )}
        <div className="choice-row" role="group" aria-label={dish.name_en}>
          {CHOICES.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`button choice${c.score === 1 ? " choice-love" : " button-quiet"}`}
              aria-pressed={answers[dish.id] === c.score}
              onClick={() => choose(c.score)}
              disabled={finishing}
            >
              {finishing && isLast && answers[dish.id] === c.score ? m("saving") : m(c.key)}
            </button>
          ))}
        </div>
        <div className="row-between">
          <button
            type="button"
            className="link-button"
            onClick={() => setIndex(index - 1)}
            disabled={index === 0 || finishing}
          >
            {m("back")}
          </button>
          <button type="button" className="link-button" onClick={() => advance(answers)} disabled={finishing}>
            {m("skip")}
          </button>
        </div>
      </div>
    </main>
  );
}
