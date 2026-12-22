"use client";

import Link from "next/link";
import { useState, type Dispatch, type SetStateAction } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { discardUpload, saveUpload } from "@/app/(app)/master/upload-actions";
import { Accordion } from "@/components/ui/accordion";
import { Button, buttonClassName } from "@/components/ui/button";
import { fieldClassName } from "@/components/ui/text-field";
import {
  confirmCount,
  openConfirms,
  roleMeta,
  type UploadDraft,
  type UploadJob,
} from "@/rules/parse-resume";
import { readMonthYear } from "@/rules/upload-dates";

export function UploadReview({
  masterId,
  uploadId,
  backHref,
  checkAfter,
  draft,
}: {
  masterId: string;
  uploadId: string;
  backHref: string;
  checkAfter: boolean;
  draft: UploadDraft;
}) {
  const [state, setState] = useState(draft);
  const [check, setCheck] = useState(checkAfter && draft.kind === "resume");
  const [saveState, saveAction] = useActionState(saveUpload, null);
  const confirms = confirmCount(state);
  const payload = {
    jobs: state.jobs,
    education: state.education,
    skills: state.skills,
    honors: state.honors,
  };

  function updateJob(jobId: string, patch: Partial<UploadJob>) {
    setState((current) => ({
      ...current,
      jobs: current.jobs.map((job) => (job.id === jobId ? { ...job, ...patch } : job)),
    }));
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <p className="text-sm">
        <Link href={backHref} className="text-link">
          ← Master resume
        </Link>
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">Review your upload</h1>
      <p className="text-sm text-ink">{intro(state)}</p>
      {confirms > 0 ? (
        <div className="rounded-lg border border-note-line bg-note-bg px-4 py-3 text-sm text-note-ink" aria-live="polite">
          <p className="font-medium">{confirms === 1 ? "1 thing to confirm" : `${confirms} things to confirm`}</p>
          <p className="mt-1">Each is marked below. You can also fix anything else before saving.</p>
        </div>
      ) : null}
      {state.jobs.map((job, index) => (
        <Accordion
          key={job.id}
          title={`${job.company || "Company"} · ${job.title || "Title"}`}
          meta={roleMeta(job)}
          metaTone={openConfirms(job) > 0 ? "review" : "ready"}
          defaultOpen={index === 0}
        >
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem_11rem]">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Company</span>
              <input
                value={job.company}
                onChange={(event) => updateJob(job.id, { company: event.target.value })}
                className={fieldClassName}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Start</span>
              <input
                value={job.startText}
                placeholder="Month and year"
                onChange={(event) => updateJob(job.id, datePatch("start", event.target.value))}
                className={fieldClassName}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">End</span>
              <input
                value={job.endText}
                placeholder="Month and year"
                onChange={(event) => updateJob(job.id, datePatch("end", event.target.value))}
                className={fieldClassName}
              />
            </label>
          </div>
          {job.hrTitle ? (
            <div className="mt-4 rounded-lg border border-note-line bg-note-bg p-4 text-sm text-note-ink">
              <p className="font-medium">Which job title should we store?</p>
              <p className="mt-1">
                The resume shows one title, and a note says the HR title was different. Background checks usually
                confirm the HR title.
              </p>
              <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Which job title should we store?">
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name={`title-${job.id}`}
                    checked={job.titleChoice === "resume"}
                    onChange={() => updateJob(job.id, { titleChoice: "resume" })}
                  />
                  {job.title} (shown on the resume)
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name={`title-${job.id}`}
                    checked={job.titleChoice === "hr"}
                    onChange={() => updateJob(job.id, { titleChoice: "hr" })}
                  />
                  {job.hrTitle} (HR title)
                </label>
              </div>
            </div>
          ) : null}
          {job.endNote && job.endUnclear && !job.endDate && !job.isCurrent ? (
            <div className="mt-4 rounded-lg border border-note-line bg-note-bg p-4 text-sm text-note-ink">
              <p>{job.endNote}</p>
              <label className="mt-3 flex max-w-xs flex-col gap-1">
                <span className="font-medium">End date</span>
                <input
                  value={job.endText}
                  placeholder="Month and year"
                  onChange={(event) => updateJob(job.id, datePatch("end", event.target.value))}
                  className={fieldClassName}
                />
              </label>
            </div>
          ) : null}
          <label className="mt-4 flex flex-col gap-1 text-sm">
            <span className="font-medium">Company context (optional, shown under the company name, not checked)</span>
            <textarea
              value={job.companyContext}
              rows={3}
              onChange={(event) => updateJob(job.id, { companyContext: event.target.value })}
              className={`${fieldClassName} py-2`}
            />
            <span className="text-muted">
              Size, industry, what the team focused on. Helps a reader picture where you worked.
            </span>
          </label>
          {job.bullets.some((bullet) => bullet.possibleList) ? (
            <div className="mt-4 flex flex-col gap-3">
              {job.bullets
                .filter((bullet) => bullet.possibleList)
                .map((bullet) => (
                  <label key={bullet.id} className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Possible list</span>
                    <textarea
                      value={bullet.text}
                      rows={Math.min(8, bullet.text.split("\n").length + 1)}
                      onChange={(event) =>
                        updateJob(job.id, {
                          bullets: job.bullets.map((item) =>
                            item.id === bullet.id ? { ...item, text: event.target.value } : item,
                          ),
                        })
                      }
                      className={`${fieldClassName} py-2`}
                    />
                    <span className="text-muted">
                      The bullet signals disagreed, so this was not split into bullets.
                    </span>
                  </label>
                ))}
            </div>
          ) : null}
          {job.bullets.some((bullet) => !bullet.possibleList) ? (
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm">
              {job.bullets
                .filter((bullet) => !bullet.possibleList)
                .map((bullet) => (
                  <li key={bullet.id}>
                    <input
                      value={bullet.text}
                      onChange={(event) =>
                        updateJob(job.id, {
                          bullets: job.bullets.map((item) =>
                            item.id === bullet.id ? { ...item, text: event.target.value } : item,
                          ),
                        })
                      }
                      className={fieldClassName}
                    />
                  </li>
                ))}
            </ul>
          ) : null}
          {job.splitOriginal && job.splitConfirmed === null ? (
            <div className="mt-4 rounded-lg border border-note-line bg-note-bg p-4 text-sm text-note-ink">
              <p>
                <span className="font-medium">Does this split look right?</span> This was one paragraph, so I split
                it into bullets at each sentence.
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                {job.bullets.filter((bullet) => bullet.fromSplit).map((bullet) => (
                  <li key={bullet.id}>{bullet.text}</li>
                ))}
              </ol>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => updateJob(job.id, { splitConfirmed: true })}>
                  Looks right
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => updateJob(job.id, { splitConfirmed: false })}>
                  Change the split
                </Button>
              </div>
            </div>
          ) : null}
        </Accordion>
      ))}
      {state.kind === "resume" ? (
      <section className="rounded-xl border border-line bg-surface px-4 py-3 text-sm shadow-sm">
        <div className="flex items-baseline justify-between gap-4 border-b border-line py-3">
          <span className="font-medium">Education</span>
          <span className="text-muted">
            {state.education.length === 1
              ? "1 degree, stored without checks"
              : `${state.education.length} degrees, stored without checks`}
          </span>
        </div>
        <ul className="mt-3 flex flex-col gap-3">
          {state.education.map((item) => (
            <li key={item.id} className="grid gap-2 md:grid-cols-3">
              <input
                aria-label="School"
                value={item.school}
                onChange={(event) => updateEducation(setState, item.id, { school: event.target.value })}
                className={fieldClassName}
              />
              <input
                aria-label="Degree"
                value={item.degree}
                onChange={(event) => updateEducation(setState, item.id, { degree: event.target.value })}
                className={fieldClassName}
              />
              <input
                aria-label="Field"
                value={item.field}
                onChange={(event) => updateEducation(setState, item.id, { field: event.target.value })}
                className={fieldClassName}
              />
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-line py-3">
          <span className="font-medium">Skills</span>
          <span className="text-right text-muted">{skillsLine(state)}</span>
        </div>
        {state.summarySkipped ? (
          <div className="flex items-baseline justify-between gap-4 border-t border-line py-3">
            <span className="font-medium">Summary</span>
            <span className="text-muted">Skipped: the master resume holds bullets only</span>
          </div>
        ) : null}
        <InferredBlock draft={state} />
      </section>
      ) : (
        <section className="rounded-xl border border-line bg-surface px-4 py-3 text-sm shadow-sm">
          <InferredBlock draft={state} />
        </section>
      )}
      <form action={saveAction} className="flex flex-col gap-3">
        <input type="hidden" name="masterId" value={masterId} />
        <input type="hidden" name="uploadId" value={uploadId} />
        <input type="hidden" name="draft" value={JSON.stringify(payload)} />
        <input type="hidden" name="checkAfter" value={check ? "yes" : ""} />
        {state.kind === "resume" ? (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={check} onChange={(event) => setCheck(event.target.checked)} />
            Check my bullets right after saving
          </label>
        ) : null}
        {saveState?.error ? (
          <p role="alert" className="text-sm text-danger">
            {saveState.error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <SaveButton />
          <button type="submit" form="discard-upload" className={buttonClassName("secondary")}>
            Cancel
          </button>
        </div>
      </form>
      <form id="discard-upload" action={discardUpload}>
        <input type="hidden" name="masterId" value={masterId} />
        <input type="hidden" name="uploadId" value={uploadId} />
      </form>
      {state.kind === "resume" ? (
        <p className="text-sm text-muted">Answering a question updates the count at the top.</p>
      ) : null}
    </div>
  );
}

function SaveButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : "Save to master resume"}
    </Button>
  );
}

function datePatch(which: "start" | "end", value: string): Partial<UploadJob> {
  const read = readMonthYear(value);

  if (which === "start") {
    return {
      startText: value,
      startDate: read.iso,
      startUnclear: read.unclear,
    };
  }

  return {
    endText: value,
    endDate: read.current ? null : read.iso,
    isCurrent: read.current,
    endUnclear: read.unclear && !read.current,
  };
}

function updateEducation(
  setState: Dispatch<SetStateAction<UploadDraft>>,
  id: string,
  patch: { school?: string; degree?: string; field?: string },
) {
  setState((current) => ({
    ...current,
    education: current.education.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  }));
}

function intro(draft: UploadDraft) {
  if (draft.kind === "artifact") {
    const skills = draft.inferred.filter((item) => item.kind === "skill").length;
    const bullets = draft.inferred.filter((item) => item.kind === "bullet").length;
    return `From ${draft.sourceName}. I found ${count(skills, "skill", "skills")} to review and ${count(bullets, "draft bullet", "draft bullets")}. Nothing is saved until you choose Save to master resume.`;
  }

  const bullets = draft.jobs.reduce(
    (total, job) => total + job.bullets.filter((bullet) => !bullet.possibleList).length,
    0,
  );
  const possible = draft.jobs.reduce(
    (total, job) => total + job.bullets.filter((bullet) => bullet.possibleList).length,
    0,
  );
  const found = [
    count(draft.jobs.length, "job", "jobs"),
    count(bullets, "bullet", "bullets"),
    possible > 0 ? count(possible, "possible list", "possible lists") : "",
    count(draft.education.length, "degree", "degrees"),
    count(draft.skills.length, "skill", "skills"),
  ].filter(Boolean);

  return `From ${draft.sourceName}. I found ${joinFound(found)}. Your wording is kept exactly. Nothing is saved until you choose Save to master resume.`;
}

function skillsLine(draft: UploadDraft) {
  if (draft.skills.length === 0) {
    return "None found in this file";
  }

  const hidden = draft.skills.filter((skill) => !skill.shownInBullet).length;
  const added = `${draft.skills.length} added to your skills list`;

  if (hidden === 0) {
    return added;
  }

  const unseen = hidden === 1 ? "1 isn't shown in a bullet yet" : `${hidden} aren't shown in a bullet yet`;
  return `${added} · ${unseen}`;
}

function InferredBlock({ draft }: { draft: UploadDraft }) {
  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-medium">Inferred</span>
      </div>
      <p className="mt-2 text-muted">{inferredLine(draft)}</p>
      {draft.inferred.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {draft.inferred.map((item) => (
            <li key={item.id}>
              <span className="font-medium">{item.content}</span>
              <span className="mt-1 block text-muted">Evidence: {item.evidence}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function inferredLine(draft: UploadDraft) {
  const skills = draft.inferred.filter((item) => item.kind === "skill");
  const bullets = draft.inferred.filter((item) => item.kind === "bullet");

  if (draft.inferenceNote && skills.length === 0 && bullets.length === 0) {
    return draft.inferenceNote;
  }

  if (skills.length === 0 && bullets.length === 0) {
    return "No inferred skills yet.";
  }

  const parts: string[] = [];

  if (skills.length > 0) {
    parts.push(
      draft.kind === "artifact"
        ? `${count(skills.length, "skill", "skills")} to review. Suggested in Inferred after you save, each with its evidence.`
        : `${count(skills.length, "skill", "skills")} your bullets show but don't name. Suggested in Inferred after you save, each with the bullet that proves it.`,
    );
  }

  if (bullets.length > 0) {
    parts.push(
      `${count(bullets.length, "draft bullet", "draft bullets")} from this file. They wait in Inferred after you save, with the evidence they came from.`,
    );
  }

  return parts.join(" ");
}

function count(amount: number, singular: string, plural: string) {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

function joinFound(parts: string[]) {
  if (parts.length <= 1) {
    return parts[0] ?? "";
  }

  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
