"use client";

import { useId } from "react";
import { updateStatus } from "@/app/(app)/resumes/status-actions";
import { applicationStatuses, type ApplicationStatus } from "@/rules/tracking";

const tone: Record<ApplicationStatus, string> = {
  "Not applied yet": "bg-page text-ink",
  Applied: "bg-info-bg text-info-ink",
  Interviewing: "bg-violet-50 text-violet-800",
  Offer: "bg-good-bg text-good-ink",
  Rejected: "bg-note-bg text-note-ink",
  Withdrawn: "bg-page text-muted",
  "No response": "bg-page text-ink",
};

export function StatusSelect({
  resumeId,
  status,
  label = "Status",
  compact = false,
}: {
  resumeId: string;
  status: ApplicationStatus;
  label?: string;
  compact?: boolean;
}) {
  const id = useId();

  return (
    <form action={updateStatus} className="inline-flex items-center gap-2">
      <input type="hidden" name="resumeId" value={resumeId} />
      <label htmlFor={id} className={compact ? "sr-only" : "text-sm text-muted"}>
        {label}
      </label>
      <select
        id={id}
        name="status"
        key={status}
        defaultValue={status}
        aria-label={label}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className={`min-h-11 rounded-full border border-line px-3 text-sm ${tone[status]}`}
      >
        {applicationStatuses.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </form>
  );
}
