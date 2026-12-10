"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { rewriteSummary } from "@/app/(app)/resumes/tailor-actions";
import { buttonClassName } from "@/components/ui/button";
import type { TailoredStrength } from "@/lib/tailor-types";

export function ChooseStrengths({
  resumeId,
  heading,
  summary,
  strengths,
  missing,
  canRewrite,
}: {
  resumeId: string;
  heading: string;
  summary: string;
  strengths: TailoredStrength[];
  missing: string[];
  canRewrite: boolean;
}) {
  const initial = strengths.filter((item) => item.chosen).slice(0, 3).map((item) => item.id);
  const [selected, setSelected] = useState(initial);
  const [state, action] = useActionState(rewriteSummary, null);

  function toggle(id: string) {
    setSelected((current) => {
      if (current.includes(id)) {
        return current.filter((item) => item !== id);
      }

      if (current.length >= 3) {
        return current;
      }

      return [...current, id];
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <p className="text-sm">
        <Link href={`/resumes/${resumeId}`} className="text-link">
          ← {heading}
        </Link>
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">Choose your summary&apos;s strengths</h1>
      <p className="text-sm text-muted">
        Pick 3. Each one is a pattern in your master resume that fits this role and sets you apart. The summary is rewritten around the ones you pick.
      </p>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm">
        <p className="text-muted">Current summary</p>
        <p className="mt-2">{summary || "No summary yet."}</p>
      </section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">Strengths that fit this role</h2>
        <p className="text-sm text-muted">{selected.length} of 3 chosen</p>
      </div>
      <ul className="flex flex-col gap-3">
        {strengths.map((item) => {
          const checked = selected.includes(item.id);
          return (
            <li key={item.id}>
              <label className={`flex cursor-pointer gap-3 rounded-xl border bg-surface p-4 text-sm ${checked ? "border-ink" : "border-line"}`}>
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4"
                  checked={checked}
                  disabled={!canRewrite || (!checked && selected.length >= 3)}
                  onChange={() => toggle(item.id)}
                />
                <span>
                  <span className="font-medium">{item.name}</span>
                  <span className="ml-2 rounded-full bg-page px-2 py-0.5 text-xs text-muted">
                    {item.kind === "pattern" ? "Pattern" : "Single strong bullet"}
                  </span>
                  {item.fit ? <span className="mt-1 block text-muted">Fits the role: {item.fit}</span> : null}
                  {item.shownIn ? <span className="mt-1 block text-muted">Shown in: {item.shownIn}</span> : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {missing.length > 0 ? (
        <section className="rounded-xl border border-dashed border-line p-4 text-sm">
          <h2 className="font-medium">Missing a strength this role wants?</h2>
          <p className="mt-1 text-muted">The role also asks for these, but your master resume does not show them yet. Brainstorm is not available yet.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {missing.map((item) => (
              <button key={item} type="button" disabled className={buttonClassName("secondary")}>
                {item}
              </button>
            ))}
          </div>
        </section>
      ) : null}
      {state?.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="resumeId" value={resumeId} />
        {selected.map((id) => (
          <input key={id} type="hidden" name="strength" value={id} />
        ))}
        <RewriteButton disabled={!canRewrite || selected.length !== 3} />
        <Link href={`/resumes/${resumeId}`} className={buttonClassName("secondary")}>
          Cancel
        </Link>
      </form>
    </div>
  );
}

function RewriteButton({ disabled }: { disabled: boolean }) {
  const status = useFormStatus();

  return (
    <button type="submit" className={buttonClassName()} disabled={disabled || status.pending}>
      {status.pending ? "Rewriting the summary…" : "Rewrite summary"}
    </button>
  );
}
