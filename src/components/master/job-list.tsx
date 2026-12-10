"use client";

import { useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { createJob } from "@/app/(app)/master/actions";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";
import { groupJobsByCompany } from "@/lib/master-rules";
import { jobKinds, type Job, type ResumeSummary } from "@/lib/master-types";

const kindLabels: Record<(typeof jobKinds)[number], string> = {
  job: "Job",
  volunteer: "Volunteer",
  project: "Project",
  research: "Research",
};

export function JobList({
  resume,
  jobs,
  selectedJobId,
}: {
  resume: ResumeSummary;
  jobs: Job[];
  selectedJobId: string | null;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [state, action, pending] = useActionState(createJob, null);
  const groups = groupJobsByCompany(jobs);
  const base = resume.isDefault ? "/master" : `/master/${resume.id}`;

  return (
    <div id="add-a-job" className="flex flex-col gap-3">
      {jobs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-sm text-muted">
          Your jobs will be listed here.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-1 text-sm font-medium text-muted">{group.label}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {group.jobs.map((job) => {
                  const selected = job.id === selectedJobId;

                  return (
                    <li key={job.id}>
                      <button
                        type="button"
                        aria-current={selected ? "true" : undefined}
                        onClick={() => router.replace(`${base}?job=${job.id}`)}
                        className={`flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${selected ? "bg-surface shadow-sm ring-1 ring-ink" : "hover:bg-surface"}`}
                      >
                        <span className="text-sm font-medium">{job.title || "Untitled role"}</span>
                        <span className="text-xs text-muted">{kindLabels[job.kind]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {adding ? (
        <form action={action} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <input type="hidden" name="masterId" value={resume.id} />
          <TextField label="Company" name="company" error={state?.fieldErrors?.company} />
          <TextField label="Title" name="title" error={state?.fieldErrors?.title} />
          <TextField label="Start" name="startDate" type="month" error={state?.fieldErrors?.startDate} />
          <TextField label="End" name="endDate" type="month" error={state?.fieldErrors?.endDate} />
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="isCurrent" value="yes" className="size-4" />
            I currently work here
          </label>
          <SelectField label="Kind" name="kind" defaultValue="job">
            {jobKinds.map((kind) => (
              <option key={kind} value={kind}>
                {kindLabels[kind]}
              </option>
            ))}
          </SelectField>
          {state?.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add a job"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
          + Add a job
        </Button>
      )}
    </div>
  );
}
