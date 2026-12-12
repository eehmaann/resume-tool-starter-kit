"use client";

import { useState } from "react";
import { useActionState } from "react";
import { createJob } from "@/app/(app)/master/actions";
import { JobCard } from "@/components/master/job-editor";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";
import { groupJobsByCompany } from "@/lib/master-rules";
import { jobKinds, type Job, type ResumeSummary } from "@/lib/master-types";
import type { RepeatPrompt } from "@/rules/repeats";

const kindLabels: Record<(typeof jobKinds)[number], string> = {
  job: "Job",
  volunteer: "Volunteer",
  project: "Project",
  research: "Research",
};

export function JobList({
  resume,
  jobs,
  openJobId,
  hasModel,
  repeats,
}: {
  resume: ResumeSummary;
  jobs: Job[];
  openJobId: string | null;
  hasModel: boolean;
  repeats: Record<string, RepeatPrompt>;
}) {
  const [adding, setAdding] = useState(false);
  const [state, action, pending] = useActionState(createJob, null);
  const groups = groupJobsByCompany(jobs);
  const indexById = new Map(jobs.map((job, index) => [job.id, index]));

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
              <ul className="mt-2 flex flex-col gap-3">
                {group.jobs.map((job) => (
                  <li key={job.id}>
                    <JobCard
                      resume={resume}
                      job={job}
                      jobIndex={indexById.get(job.id) ?? 0}
                      jobCount={jobs.length}
                      hasModel={hasModel}
                      repeats={repeats}
                      startOpen={job.id === openJobId}
                    />
                  </li>
                ))}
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
