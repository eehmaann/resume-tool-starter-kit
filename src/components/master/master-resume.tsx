"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EducationSection } from "@/components/master/education-section";
import { GapsSection, type GapItem } from "@/components/master/gaps-section";
import { StandoutSection } from "@/components/master/standout-section";
import type { StandoutSuggestion } from "@/rules/standout";
import { InferredSection, type InferredItem } from "@/components/master/inferred-section";
import { JobEditor } from "@/components/master/job-editor";
import { JobList } from "@/components/master/job-list";
import { ResumeMenu } from "@/components/master/resume-menu";
import { SkillsSection } from "@/components/master/skills-section";
import { TryAgain } from "@/components/master/try-again";
import { UploadDocument } from "@/components/master/upload-document";
import { buttonClassName } from "@/components/ui/button";
import { databaseSetupMessage } from "@/lib/database-setup";
import type {
  EducationItem,
  Job,
  MasterContact,
  ResumeSummary,
  Skill,
} from "@/lib/master-types";
import { findRepeatPairs, type RepeatPrompt } from "@/rules/repeats";

const emptyIntro =
  "Think of it as a running list of work worth talking about: things that helped the business, and things you were proud of. Nothing has to have launched to count. Add whatever comes to mind, in your own words, and we'll help you shape it into something ready to share.";

const filledIntro =
  "A running list of work worth talking about, for the business or for you. Nothing has to have launched to count. Add whatever comes to mind, and we'll help shape it.";

export function MasterResume({
  contact,
  resumes,
  resume,
  jobs,
  education,
  skills,
  inferred,
  inferredFailed,
  selectedJobId,
  hasModel,
  target,
  gaps,
  gapsSetup,
  standout,
}: {
  contact: MasterContact;
  resumes: ResumeSummary[];
  resume: ResumeSummary;
  jobs: Job[];
  education: EducationItem[];
  skills: Skill[];
  inferred: InferredItem[];
  inferredFailed: boolean;
  selectedJobId: string | null;
  hasModel: boolean;
  target: { name: string; level: string } | null;
  gaps: GapItem[];
  gapsSetup: string | null;
  standout: StandoutSuggestion[];
}) {
  const selected = jobs.find((job) => job.id === selectedJobId) ?? null;
  const repeats = repeatMap(jobs, education);
  const jobIndex = selected ? jobs.findIndex((job) => job.id === selected.id) : -1;
  const bulletCount =
    jobs.reduce((total, job) => total + job.bullets.length, 0) +
    education.reduce((total, item) => total + item.bullets.length, 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <ContactCard contact={contact} />
      <ResumeBar resume={resume} resumes={resumes} jobCount={jobs.length} bulletCount={bulletCount} />
      <p className="max-w-3xl text-sm text-ink">{jobs.length === 0 ? emptyIntro : filledIntro}</p>
      {jobs.length === 0 ? <p className="text-sm text-muted">No jobs yet</p> : null}
      {jobs.length === 0 ? <TargetBox resumeId={resume.id} /> : <TargetLine resumeId={resume.id} target={target} />}
      {jobs.length > 0 ? <LaterSections resumeId={resume.id} standout={standout} hasModel={hasModel} gaps={gaps} setupMessage={gapsSetup} /> : null}
      <UploadDocument resumeId={resume.id} />
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <JobList resume={resume} jobs={jobs} selectedJobId={selected?.id ?? null} />
        <JobEditor
          resume={resume}
          job={selected}
          jobIndex={jobIndex}
          jobCount={jobs.length}
          hasModel={hasModel}
          repeats={repeats}
        />
      </div>
      <EducationSection resume={resume} education={education} hasModel={hasModel} repeats={repeats} />
      <div className="grid gap-4 lg:grid-cols-2">
        <InferredSection
          resumeId={resume.id}
          items={inferred}
          jobs={jobs.map((job) => ({
            id: job.id,
            label: [job.company, job.title].filter(Boolean).join(" · ") || "Untitled role",
          }))}
          failed={inferredFailed}
        />
        <SkillsSection resume={resume} skills={skills} failed={false} />
      </div>
    </div>
  );
}

export function MasterJobsError({
  contact,
  resumes,
  resume,
}: {
  contact: MasterContact;
  resumes: ResumeSummary[];
  resume: ResumeSummary;
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <ContactCard contact={contact} />
      <ResumeBar resume={resume} resumes={resumes} jobCount={0} bulletCount={0} />
      <p className="max-w-3xl text-sm text-ink">{filledIntro}</p>
      <UploadDocument resumeId={resume.id} />
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-sm text-muted">
          Jobs couldn&apos;t be loaded.
        </p>
        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-xl font-semibold">No job selected</h2>
          <p className="mt-2 text-sm text-muted">
            Your jobs couldn&apos;t be loaded. Your work is saved; this is usually a connection
            problem.
          </p>
          <div className="mt-4">
            <TryAgain />
          </div>
        </section>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <InferredSection resumeId={resume.id} items={[]} jobs={[]} failed />
        <SkillsSection resume={null} skills={[]} failed />
      </div>
    </div>
  );
}

export function MasterUnavailable({
  contact,
  reason,
}: {
  contact: MasterContact;
  reason: "setup" | "connection";
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <ContactCard contact={contact} />
      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Master resume</h1>
        {reason === "setup" ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {databaseSetupMessage}
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted">
            Your jobs couldn&apos;t be loaded. Your work is saved; this is usually a connection
            problem.
          </p>
        )}
        <div className="mt-4">
          <TryAgain />
        </div>
      </section>
    </div>
  );
}

function ContactCard({ contact }: { contact: MasterContact }) {
  return (
    <section className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4 shadow-sm">
      <div>
        <p className="text-lg font-semibold">{contact.name || "Your name"}</p>
        {contact.line ? <p className="mt-1 text-sm text-muted">{contact.line}</p> : null}
      </div>
      <Link
        href="/account"
        className="inline-flex min-h-11 items-center text-sm text-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Edit contact details
      </Link>
    </section>
  );
}

function ResumeBar({
  resume,
  resumes,
  jobCount,
  bulletCount,
}: {
  resume: ResumeSummary;
  resumes: ResumeSummary[];
  jobCount: number;
  bulletCount: number;
}) {
  const router = useRouter();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="sr-only" htmlFor="master-resume">
        Master resume
      </label>
      <select
        id="master-resume"
        value={resume.id}
        onChange={(event) => {
          const next = resumes.find((item) => item.id === event.target.value);
          router.push(next?.isDefault ? "/master" : `/master/${event.target.value}`);
        }}
        className="min-h-11 rounded-lg border border-line bg-surface px-3 text-lg font-semibold"
      >
        {resumes.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      {resume.isDefault ? (
        <span className="rounded-full border border-line px-3 py-1 text-sm text-muted">Default</span>
      ) : null}
      <ResumeMenu resume={resume} resumes={resumes} jobCount={jobCount} bulletCount={bulletCount} />
    </div>
  );
}

function TargetBox({ resumeId }: { resumeId: string }) {
  const [hidden, setHidden] = useState(false);

  if (hidden) {
    return null;
  }

  return (
    <section className="rounded-xl border border-info-line bg-info-bg p-4 text-info-ink">
      <p className="text-sm">
        <span className="font-semibold">What roles is this for?</span> Optional. Add 2–3 job
        descriptions you&apos;d want, and we&apos;ll coach the parts that matter most for them
        first. You can skip this and set it later.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Link href={`/master/${resumeId}/target`} className={buttonClassName("secondary")}>
          Set a target
        </Link>
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-sm text-link"
          onClick={() => setHidden(true)}
        >
          Skip for now
        </button>
      </div>
    </section>
  );
}

function TargetLine({ resumeId, target }: { resumeId: string; target: { name: string; level: string } | null }) {
  return (
    <p className="text-sm">
      {target ? (
        <>
          <span className="font-medium">Target: {target.name}</span>
          {target.level ? <span className="text-muted"> · {target.level}</span> : null}{" "}
          <Link href={`/master/${resumeId}/target`} className="text-link">
            Change
          </Link>
        </>
      ) : (
        <Link href={`/master/${resumeId}/target`} className="text-link">
          Set a target
        </Link>
      )}
    </p>
  );
}

function LaterSections({
  resumeId,
  standout,
  hasModel,
  gaps,
  setupMessage,
}: {
  resumeId: string;
  standout: StandoutSuggestion[];
  hasModel: boolean;
  gaps: GapItem[];
  setupMessage: string | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <StandoutSection resumeId={resumeId} suggestions={standout} hasModel={hasModel} />
      <GapsSection gaps={gaps} setupMessage={setupMessage} />
    </div>
  );
}

function repeatMap(jobs: Job[], education: EducationItem[]) {
  const items: { id: string; text: string; label: string; skip: string[] }[] = [];

  for (const job of jobs) {
    job.bullets.forEach((bullet, index) => {
      items.push({
        id: bullet.id,
        text: bullet.text,
        label: `${job.company || "Untitled role"}, bullet ${index + 1}`,
        skip: bullet.decisions.repeat?.choice === "different" ? [bullet.decisions.repeat.otherId] : [],
      });
    });
  }

  for (const item of education) {
    item.bullets.forEach((bullet, index) => {
      items.push({
        id: bullet.id,
        text: bullet.text,
        label: `${item.school || "Education"}, bullet ${index + 1}`,
        skip: bullet.decisions.repeat?.choice === "different" ? [bullet.decisions.repeat.otherId] : [],
      });
    });
  }

  const prompts: Record<string, RepeatPrompt> = {};

  for (const prompt of findRepeatPairs(items)) {
    prompts[prompt.bulletId] = prompt;
  }

  return prompts;
}
