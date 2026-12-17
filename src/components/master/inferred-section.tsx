"use client";

import { useActionState, useState } from "react";
import { addInferredItems, removeInferredItems } from "@/app/(app)/master/upload-actions";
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
  const [addState, addAction, addPending] = useActionState(addInferredItems, null);
  const [deleteState, deleteAction, deletePending] = useActionState(removeInferredItems, null);
  const [selected, setSelected] = useState<string[]>([]);
  const pending = addPending || deletePending;
  const skillIds = items.filter((item) => item.kind === "skill").map((item) => item.id);
  const bulletIds = items.filter((item) => item.kind === "bullet").map((item) => item.id);
  const allSkillsSelected = skillIds.length > 0 && skillIds.every((id) => selected.includes(id));
  const allBulletsSelected = bulletIds.length > 0 && bulletIds.every((id) => selected.includes(id));
  const onlySkillsSelected = allSkillsSelected && selected.length === skillIds.length;
  const onlyBulletsSelected = allBulletsSelected && selected.length === bulletIds.length;

  function toggleGroup(ids: string[], allSelected: boolean) {
    setSelected((current) =>
      allSelected ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])],
    );
  }
  const needsJob = items.some((item) => item.kind === "bullet" && !item.jobId);
  const error = addState?.error || deleteState?.error;
  const message = addState?.message || deleteState?.message;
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
        <form action={addAction} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="masterId" value={resumeId} />
          {skillIds.length > 0 || bulletIds.length > 0 ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {skillIds.length > 0 ? (
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={allSkillsSelected}
                    onChange={() => toggleGroup(skillIds, allSkillsSelected)}
                  />
                  Select all skills
                </label>
              ) : null}
              {bulletIds.length > 0 ? (
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={allBulletsSelected}
                    onChange={() => toggleGroup(bulletIds, allBulletsSelected)}
                  />
                  Select all draft bullets
                </label>
              ) : null}
            </div>
          ) : null}
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-lg border border-line p-3">
                <label className="flex min-h-11 items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="itemId"
                    value={item.id}
                    className="mt-1 size-4"
                    checked={selected.includes(item.id)}
                    onChange={() =>
                      setSelected((current) =>
                        current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id],
                      )
                    }
                  />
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
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className="text-sm text-ink">
              {message}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {addPending ? "Adding…" : onlySkillsSelected ? "Add all skills" : onlyBulletsSelected ? "Add all draft bullets" : "Add selected"}
            </Button>
            <Button type="submit" formAction={deleteAction} variant="danger" disabled={pending}>
              {deletePending ? "Deleting…" : onlySkillsSelected ? "Delete all skills" : onlyBulletsSelected ? "Delete all draft bullets" : "Delete selected"}
            </Button>
          </div>
        </form>
      )}
    </>
  );

  if (embedded) {
    return <div className="mt-8 border-t border-line pt-6">{body}</div>;
  }

  return <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">{body}</section>;
}
