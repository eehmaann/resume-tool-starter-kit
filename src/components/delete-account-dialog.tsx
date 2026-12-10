"use client";

import { useState } from "react";
import { useActionState } from "react";
import { deleteAccount } from "@/app/(app)/account/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function DeleteAccountDialog({
  masterResumes,
  tailoredResumes,
}: {
  masterResumes: number;
  tailoredResumes: number;
}) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [state, action, pending] = useActionState(deleteAccount, null);
  const master = countLabel(masterResumes, "master resume", "master resumes");
  const tailored = countLabel(tailoredResumes, "tailored resume", "tailored resumes");

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete account and all data
      </Button>
      <Dialog open={open} title="Delete your account and all data?" onClose={() => setOpen(false)}>
        <form action={action} className="flex flex-col gap-4">
          <div className="text-sm text-ink">
            <p>Everything is deleted for good:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>{master}, with all jobs, bullets and conversations</li>
              <li>{tailored}, with their fit checks and statuses</li>
              <li>Your plans, uploaded documents and contact details</li>
            </ul>
            <p className="mt-3">Download your resumes first (Word files in one zip).</p>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="confirm"
              value="yes"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
              className="size-4"
            />
            I understand this can&apos;t be undone.
          </label>
          {state?.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" data-safe-choice onClick={() => setOpen(false)}>
              Keep my account
            </Button>
            <Button type="submit" variant="danger" disabled={!checked || pending}>
              {pending ? "Deleting…" : "Delete everything"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
