import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { launchTailoring } from "@/app/(app)/resumes/tailor-actions";
import { TailoringProgress, type ProgressStage } from "@/components/tailoring-progress";
import { getSignedInUser } from "@/lib/auth";
import { tailoredSetupMessage } from "@/lib/database-setup";
import { loadTailored } from "@/lib/tailor-data";
import { tailorStageOrder, type RunRound } from "@/lib/tailor-types";

export const metadata = {
  title: "Tailoring · [App name]",
};

const pendingDetail: Record<string, string> = {
  picking: "Choosing the bullets that fit this role, within the limits for each job.",
  adapting: "Light edits only. No new facts.",
  summary: "Three strengths, then a three-sentence summary.",
  claims: "Every number has to already be in the master resume.",
  reviewing: "A separate review scores the resume, then it is revised. Stops early once everything passes.",
  ats: "Target: 80% of must-haves, without stuffing keywords.",
};

export default function ProgressPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Tailoring your resume…</p>}>
      <ProgressContent params={props.params} />
    </Suspense>
  );
}

async function ProgressContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSignedInUser();
  const { id } = await params;

  if (!user) {
    redirect(`/signin?next=/resumes/${id}/progress`);
  }

  let loaded = await loadTailored(user.id, id);

  if (loaded.setup) {
    return <p className="text-sm text-danger">{tailoredSetupMessage}</p>;
  }

  if (!loaded.record) {
    notFound();
  }

  if (loaded.record.runState === "idle" || loaded.record.runState === "running") {
    const launch = await launchTailoring(user.id, id);

    if (launch.error) {
      return (
        <p className="text-sm text-danger">
          {launch.error}{" "}
          <Link href="/account/ai" className="text-link">
            AI settings
          </Link>
        </p>
      );
    }

    loaded = await loadTailored(user.id, id);

    if (!loaded.record) {
      notFound();
    }
  }

  const record = loaded.record;
  const heading = [record.title || record.name, record.company].filter(Boolean).join(" at ");

  return (
    <TailoringProgress
      resumeId={record.id}
      heading={heading || record.name}
      masterName={record.masterName}
      runState={record.runState}
      error={record.runState === "error" ? record.error : null}
      stages={stagesFor(record.runs, record.runState)}
    />
  );
}

function stagesFor(runs: { stage: string; state: string; detail: string; scores: { rounds?: RunRound[] } }[], runState: string): ProgressStage[] {
  const byStage = new Map(runs.map((run) => [run.stage, run]));
  let currentSet = false;

  return tailorStageOrder.map((id) => {
    const run = byStage.get(id);
    const rounds = run?.scores.rounds ?? [];

    if (run?.state === "done") {
      return { id, state: "done" as const, detail: run.detail, rounds };
    }

    if (run?.state === "error") {
      return { id, state: "error" as const, detail: run.detail, rounds };
    }

    if (!currentSet && (runState === "running" || runState === "idle")) {
      currentSet = true;
      return { id, state: "running" as const, detail: run?.detail || pendingDetail[id], rounds };
    }

    return { id, state: "pending" as const, detail: run?.detail || pendingDetail[id], rounds };
  });
}
