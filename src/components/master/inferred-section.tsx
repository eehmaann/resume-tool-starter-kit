"use client";

import { useActionState } from "react";
import { addInferredItems } from "@/app/(app)/master/upload-actions";
import { Button } from "@/components/ui/button";

export type InferredItem = {
  id: string;
  kind: "skill" | "bullet";
  content: string;
  evidence: string;
  jobId: string | null;
};

export function InferredSection({
  resumeId,
  items,
  jobs,
  failed,
  embedded = false,
}: {
  resumeId: string;
  items: InferredItem[];
  jobs: { id: string; label: string }[];
  failed: boolean;
  embedded?: boolean;
}) {
  const [state, action, pending] = useActionState(addInferredItems, null);
  const needsJob = items.some((item) => item.kind === "bullet" && !item.jobId);
  const heading = embedded ? (
    <h3 className="text-base font-semibold">Inferred</h3>
  ) : (
    <h2 className="text-lg font-semibold">Inferred</h2>
  );
  const body = (
    <>
      {heading}
      {failed ? (
        <p className="mt-2 text-sm text-muted">Couldn&apos;t be loaded. Try again above.</p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Skills and bullets we suggest from your uploads and bullets will wait here for you to pick. Nothing is
          added until you choose it.
        </p>
      ) : (
        <form action={action} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="masterId" value={resumeId} />
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-lg border border-line p-3">
                <label className="flex min-h-11 items-start gap-2 text-sm">
                  <input type="checkbox" name="itemId" value={item.id} className="mt-1 size-4" />
                  <span>
                    <span className="font-medium">{item.kind === "skill" ? item.content : "Draft bullet"}</span>
                    {item.kind === "bullet" ? <span className="mt-1 block">{item.content}</span> : null}
                    <span className="mt-1 block text-muted">Evidence: {item.evidence}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {needsJob ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Job for draft bullets</span>
              <select name="jobId" className="min-h-11 rounded-lg border border-line bg-surface px-3" defaultValue="">
                <option value="">Choose a job</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {state?.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          {state?.message ? (
            <p role="status" className="text-sm text-ink">
              {state.message}
            </p>
          ) : null}
          <Button type="submit" disabled={pending} className="self-start">
            {pending ? "Adding…" : "Add selected"}
          </Button>
        </form>
      )}
    </>
  );

  if (embedded) {
    return <div className="mt-8 border-t border-line pt-6">{body}</div>;
  }

  return <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">{body}</section>;
}
