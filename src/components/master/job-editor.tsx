"use client";

import { useState } from "react";
import { useActionState } from "react";
import {
  createBullet,
  deleteBullet,
  moveBullet,
  moveJob,
  updateBullet,
  updateJob,
} from "@/app/(app)/master/actions";
import { BulletCheck } from "@/components/master/bullet-check";
import { RemoveJobDialog } from "@/components/master/remove-job-dialog";
import { RepeatPrompt } from "@/components/master/repeat-prompt";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";
import { formatJobDates, toMonthInput } from "@/lib/master-rules";
import { jobKinds, type Bullet, type Job, type ResumeSummary } from "@/lib/master-types";
import type { RepeatPrompt as RepeatPromptModel } from "@/rules/repeats";

const kindLabels: Record<(typeof jobKinds)[number], string> = {
  job: "Job",
  volunteer: "Volunteer",
  project: "Project",
  research: "Research",
};

export function JobEditor({
  resume,
  job,
  jobIndex,
  jobCount,
  hasModel,
  repeats,
}: {
  resume: ResumeSummary;
  job: Job | null;
  jobIndex: number;
  jobCount: number;
  hasModel: boolean;
  repeats: Record<string, RepeatPromptModel>;
}) {
  if (!job) {
    return (
      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-xl font-semibold">No job selected</h2>
        <p className="mt-2 text-sm text-muted">
          Add a job and tell us about it. Rough notes are fine.
        </p>
      </section>
    );
  }

  return (
    <JobForm
      resume={resume}
      job={job}
      jobIndex={jobIndex}
      jobCount={jobCount}
      hasModel={hasModel}
      repeats={repeats}
    />
  );
}

function JobForm({
  resume,
  job,
  jobIndex,
  jobCount,
  hasModel,
  repeats,
}: {
  resume: ResumeSummary;
  job: Job;
  jobIndex: number;
  jobCount: number;
  hasModel: boolean;
  repeats: Record<string, RepeatPromptModel>;
}) {
  const [state, action, pending] = useActionState(updateJob, null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const dates = formatJobDates(job.startDate, job.endDate, job.isCurrent);

  return (
    <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <div className="flex flex-wrap gap-2">
        <form action={moveJob}>
          <input type="hidden" name="masterId" value={resume.id} />
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="direction" value="up" />
          <Button type="submit" variant="secondary" disabled={jobIndex === 0}>
            Move up
          </Button>
        </form>
        <form action={moveJob}>
          <input type="hidden" name="masterId" value={resume.id} />
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="direction" value="down" />
          <Button type="submit" variant="secondary" disabled={jobIndex === jobCount - 1}>
            Move down
          </Button>
        </form>
      </div>
      <form
        key={`${job.id}:${job.title}:${job.company}:${job.startDate}:${job.endDate}:${job.isCurrent}:${job.kind}:${job.companyContext}:${String(job.isConfidential)}:${String(job.hasExternalClient)}`}
        action={action}
        className="mt-4 flex flex-col gap-4"
      >
        <input type="hidden" name="masterId" value={resume.id} />
        <input type="hidden" name="jobId" value={job.id} />
        <TextField label="Title" name="title" defaultValue={job.title} error={state?.fieldErrors?.title} />
        <TextField
          label="Company"
          name="company"
          defaultValue={job.company}
          error={state?.fieldErrors?.company}
        />
        <p className="text-sm text-muted">{dates || "No dates yet"}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Start"
            name="startDate"
            type="month"
            defaultValue={toMonthInput(job.startDate)}
            error={state?.fieldErrors?.startDate}
          />
          <TextField
            label="End"
            name="endDate"
            type="month"
            defaultValue={toMonthInput(job.endDate)}
            error={state?.fieldErrors?.endDate}
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isCurrent"
            value="yes"
            defaultChecked={job.isCurrent}
            className="size-4"
          />
          I currently work here
        </label>
        <SelectField label="Kind" name="kind" defaultValue={job.kind}>
          {jobKinds.map((kind) => (
            <option key={kind} value={kind}>
              {kindLabels[kind]}
            </option>
          ))}
        </SelectField>
        <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor="companyContext">
          Company context
          <textarea
            id="companyContext"
            name="companyContext"
            defaultValue={job.companyContext}
            rows={4}
            className="min-h-24 rounded-lg border border-line px-3 py-2 text-sm font-normal"
          />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">Was any of this work confidential?</legend>
          <YesNo name="isConfidential" value={job.isConfidential} />
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">Did you do this work for a client of the company?</legend>
          <YesNo name="hasExternalClient" value={job.hasExternalClient} />
        </fieldset>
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
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </form>
      <div className="mt-6 flex flex-col gap-4 border-t border-line pt-4">
        <h3 className="text-lg font-semibold">Bullets</h3>
        {job.bullets.length === 0 ? (
          <p className="text-sm text-muted">No bullets yet. Add what you actually did.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {job.bullets.map((bullet, index) => (
              <BulletRow
                key={bullet.id}
                masterId={resume.id}
                bullet={bullet}
                index={index}
                count={job.bullets.length}
                showHonor={false}
                hasModel={hasModel}
                repeat={repeats[bullet.id] ?? null}
              />
            ))}
          </ul>
        )}
        <AddBullet masterId={resume.id} parentName="jobId" parentId={job.id} showHonor={false} />
      </div>
      <div className="mt-6">
        <Button variant="danger" onClick={() => setRemoveOpen(true)}>
          Remove job
        </Button>
      </div>
      <RemoveJobDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        masterId={resume.id}
        jobId={job.id}
        label={job.title || job.company}
        resumeName={resume.name}
        bulletCount={job.bullets.length}
      />
    </section>
  );
}

function YesNo({ name, value }: { name: string; value: boolean | null }) {
  return (
    <div className="flex flex-wrap gap-4 text-sm font-normal">
      <label className="flex min-h-11 items-center gap-2">
        <input type="radio" name={name} value="yes" defaultChecked={value === true} />
        Yes
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="radio" name={name} value="no" defaultChecked={value === false} />
        No
      </label>
    </div>
  );
}

export function BulletRow({
  masterId,
  bullet,
  index,
  count,
  showHonor,
  hasModel,
  repeat = null,
}: {
  masterId: string;
  bullet: Bullet;
  index: number;
  count: number;
  showHonor: boolean;
  hasModel: boolean;
  repeat?: RepeatPromptModel | null;
}) {
  const [editing, setEditing] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [state, action, pending] = useActionState(updateBullet, null);

  return (
    <li className="rounded-lg border border-line p-3">
      {editing ? (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="masterId" value={masterId} />
          <input type="hidden" name="bulletId" value={bullet.id} />
          <TextField label="Bullet" name="text" defaultValue={bullet.text} error={state?.fieldErrors?.text} />
          {showHonor ? (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="isHonor" value="yes" defaultChecked={bullet.isHonor} className="size-4" />
              This is an honor
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          {repeat ? <RepeatPrompt masterId={masterId} prompt={repeat} bulletText={bullet.text} /> : null}
          <p className={`text-sm ${repeat ? "mt-3" : ""}`}>{bullet.text}</p>
          <BulletCheck masterId={masterId} bullet={bullet} hasModel={hasModel} />
          <div className="mt-2 flex flex-wrap gap-2">
            <form action={moveBullet}>
              <input type="hidden" name="masterId" value={masterId} />
              <input type="hidden" name="bulletId" value={bullet.id} />
              <input type="hidden" name="direction" value="up" />
              <Button type="submit" variant="secondary" disabled={index === 0}>
                Move up
              </Button>
            </form>
            <form action={moveBullet}>
              <input type="hidden" name="masterId" value={masterId} />
              <input type="hidden" name="bulletId" value={bullet.id} />
              <input type="hidden" name="direction" value="down" />
              <Button type="submit" variant="secondary" disabled={index === count - 1}>
                Move down
              </Button>
            </form>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button variant="danger" onClick={() => setRemoveOpen(true)}>
              Remove
            </Button>
          </div>
        </>
      )}
      {removeOpen ? (
        <form action={deleteBullet} className="mt-3 flex flex-wrap items-center gap-2">
          <input type="hidden" name="masterId" value={masterId} />
          <input type="hidden" name="bulletId" value={bullet.id} />
          <p className="text-sm">Remove this bullet?</p>
          <Button type="button" data-safe-choice onClick={() => setRemoveOpen(false)}>
            Keep it
          </Button>
          <Button type="submit" variant="danger">
            Remove
          </Button>
        </form>
      ) : null}
    </li>
  );
}

export function AddBullet({
  masterId,
  parentName,
  parentId,
  showHonor,
}: {
  masterId: string;
  parentName: "jobId" | "educationId";
  parentId: string;
  showHonor: boolean;
}) {
  const [state, action, pending] = useActionState(createBullet, null);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="masterId" value={masterId} />
      <input type="hidden" name={parentName} value={parentId} />
      <TextField label="Add a bullet" name="text" error={state?.fieldErrors?.text} />
      {showHonor ? (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="isHonor" value="yes" className="size-4" />
          This is an honor
        </label>
      ) : null}
      {state?.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Adding…" : "Add a bullet"}
      </Button>
    </form>
  );
}
