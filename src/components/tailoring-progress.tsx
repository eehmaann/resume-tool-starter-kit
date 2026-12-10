"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { resumeTailoring, stopTailoring } from "@/app/(app)/resumes/tailor-actions";
import { buttonClassName } from "@/components/ui/button";
import type { RunRound, RunState } from "@/lib/tailor-types";

const labels: Record<string, string> = {
  picking: "Picking and ordering bullets",
  adapting: "Adapting bullets",
  summary: "Writing your summary",
  claims: "Checking every claim against your master resume",
  reviewing: "Reviewing and revising",
  ats: "Checking the ATS match",
};

export type ProgressStage = {
  id: string;
  state: "pending" | "running" | "done" | "error";
  detail: string;
  rounds: RunRound[];
};

export function TailoringProgress({
  resumeId,
  heading,
  masterName,
  runState,
  error,
  stages,
}: {
  resumeId: string;
  heading: string;
  masterName: string;
  runState: RunState;
  error: string | null;
  stages: ProgressStage[];
}) {
  const router = useRouter();
  const finished = runState === "done";

  useEffect(() => {
    if (finished || runState === "stopped" || runState === "error") {
      return;
    }

    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [finished, router, runState]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">Tailoring your resume</h1>
      <p className="text-sm text-muted">
        {heading}, from your {masterName} master resume.
      </p>
      <p className="text-sm text-muted">
        <span>1. Job description</span>
        <span className="mx-2">2. Fit check</span>
        <span className="font-medium text-ink">3. Tailored resume</span>
      </p>
      <ol className="flex flex-col rounded-xl border border-line bg-surface shadow-sm">
        {stages.map((stage) => {
          const reviewing = stage.id === "reviewing";
          const round = stage.rounds.filter((item) => item.score !== null).length || stage.rounds.length;
          const title = reviewing && round > 0 ? `${labels[stage.id]}: round ${Math.min(round, 3)} of 3` : labels[stage.id];

          return (
            <li key={stage.id} className="flex gap-3 border-b border-line px-4 py-4 last:border-b-0">
              <StageMark state={stage.state} />
              <div className="min-w-0 text-sm">
                <p className="font-medium">{title}</p>
                <p className="mt-1 text-muted">{stage.detail}</p>
                {reviewing && stage.rounds.length > 0 ? (
                  <ul className="mt-2 flex flex-col gap-1 text-muted">
                    {stage.rounds.map((item) => (
                      <li key={item.round}>
                        Round {item.round}
                        {item.score === null ? ": reviewing now." : `: ${item.score} / 100. ${item.note}`}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <p className="text-sm text-muted">You can leave this page. Tailoring keeps going. See the result appears here when every step is done.</p>
      <div className="flex flex-wrap gap-2">
        {finished ? (
          <Link href={`/resumes/${resumeId}`} className={buttonClassName()}>
            See the result
          </Link>
        ) : null}
        {runState === "running" ? (
          <form action={stopTailoring}>
            <input type="hidden" name="resumeId" value={resumeId} />
            <button type="submit" className={buttonClassName("secondary")}>
              Stop tailoring
            </button>
          </form>
        ) : null}
        {runState === "stopped" || runState === "error" ? (
          <form action={resumeTailoring}>
            <input type="hidden" name="resumeId" value={resumeId} />
            <button type="submit" className={buttonClassName()}>
              {runState === "error" ? "Try again" : "Continue tailoring"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function StageMark({ state }: { state: ProgressStage["state"] }) {
  if (state === "done") {
    return (
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-good-bg text-sm text-good-ink" aria-hidden>
        ✓
      </span>
    );
  }

  return <span className={`mt-0.5 h-6 w-6 shrink-0 rounded-full border ${state === "error" ? "border-danger" : "border-line"}`} aria-hidden />;
}
