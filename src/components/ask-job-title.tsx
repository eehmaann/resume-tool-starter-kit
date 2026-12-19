"use client";

import { useActionState } from "react";
import { saveJobTitle } from "@/app/(app)/resumes/actions";
import { Button } from "@/components/ui/button";
import { fieldClassName } from "@/components/ui/text-field";

export function AskJobTitle({ profileId, resumeId }: { profileId: string; resumeId?: string }) {
  const [state, action] = useActionState(saveJobTitle, null);

  return (
    <form action={action} className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <h2 className="text-base font-semibold">What job title should this resume use?</h2>
      <p className="mt-1 text-sm text-muted">
        This job description has no title, and this master resume has no target title.
      </p>
      <input type="hidden" name="profileId" value={profileId} />
      {resumeId ? <input type="hidden" name="resumeId" value={resumeId} /> : null}
      <label className="mt-3 flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Job title</span>
        <input name="title" className={fieldClassName} />
      </label>
      {state?.error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <div className="mt-3">
        <Button type="submit">Use this title</Button>
      </div>
    </form>
  );
}
