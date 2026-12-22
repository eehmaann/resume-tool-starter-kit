"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EducationSection } from "@/components/master/education-section";
import { GapsSection, type GapItem } from "@/components/master/gaps-section";
import { StandoutSection } from "@/components/master/standout-section";
import type { StandoutSuggestion } from "@/rules/standout";
import { InferredSection, type InferredItem } from "@/components/master/inferred-section";
import { JobList } from "@/components/master/job-list";
import { ResumeMenu } from "@/components/master/resume-menu";
import { SkillsSection } from "@/components/master/skills-section";
import { TryAgain } from "@/components/master/try-again";
import { UploadDocument } from "@/components/master/upload-document";
import { removeKeptPortfolio } from "@/app/(app)/master/upload-actions";
import { Button, buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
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
  keptPortfolios,
  keptNotice,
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
  keptPortfolios: { id: string; fileName: string }[];
  keptNotice: string | null;
}) {
  const repeats = repeatMap(jobs, education);
  const bulletCount =
    jobs.reduce((total, job) => total + job.bullets.length, 0) +
    education.reduce((total, item) => total + item.bullets.length, 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <ContactCard contact={contact} />
      <ResumeBar resume={resume} resumes={resumes} jobCount={jobs.length} bulletCount={bulletCount} />
      {jobs.length === 0 ? <TargetBox resumeId={resume.id} /> : <TargetLine resumeId={resume.id} target={target} />}
      <p className="max-w-3xl text-sm text-ink">{jobs.length === 0 ? emptyIntro : filledIntro}</p>
      <UploadSection resumeId={resume.id} keptPortfolios={keptPortfolios} keptNotice={keptNotice} />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Jobs</h2>
        <JobList
          resume={resume}
          jobs={jobs}
          openJobId={selectedJobId}
          hasModel={hasModel}
          repeats={repeats}
        />
      </section>
      <SkillsBlock
        resume={resume}
        skills={skills}
        inferred={inferred}
        inferredFailed={inferredFailed}
        jobs={jobs.map((job) => ({
          id: job.id,
          label: [job.company, job.title].filter(Boolean).join(" · ") || "Untitled role",
        }))}
      />
      <EducationSection resume={resume} education={education} hasModel={hasModel} repeats={repeats} />
      <InsightsSection
        resumeId={resume.id}
        standout={standout}
        hasModel={hasModel}
        gaps={gaps}
        setupMessage={gapsSetup}
      />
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
      <UploadSection resumeId={resume.id} keptPortfolios={keptPortfolios} keptNotice={keptNotice} />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Jobs</h2>
        <div className="rounded-xl border border-dashed border-line px-4 py-6">
          <p className="text-sm text-muted">
            Your jobs couldn&apos;t be loaded. Your work is saved; this is usually a connection problem.
          </p>
          <div className="mt-4">
            <TryAgain />
          </div>
        </div>
      </section>
      <SkillsBlock resume={null} skills={[]} inferred={[]} inferredFailed jobs={[]} />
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

function UploadSection({
  resumeId,
  keptPortfolios,
  keptNotice,
}: {
  resumeId: string;
  keptPortfolios: { id: string; fileName: string }[];
  keptNotice: string | null;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Upload document</h2>
      <p className="mt-1 text-sm text-muted">
        A resume is read into the master resume. A portfolio or case study is kept for fit checks and is not added to the master resume.
      </p>
      {keptNotice ? (
        <p role="status" className="mt-3 text-sm">
          Kept {keptNotice}. It is not part of the master resume.
        </p>
      ) : null}
      <div className="mt-4">
        <UploadDocument resumeId={resumeId} />
      </div>
      {keptPortfolios.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-medium">Kept portfolios</h3>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {keptPortfolios.map((item) => (
              <KeptPortfolio key={item.id} resumeId={resumeId} item={item} />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function KeptPortfolio({
  resumeId,
  item,
}: {
  resumeId: string;
  item: { id: string; fileName: string };
}) {
  const [open, setOpen] = useState(false);

  return (
    <li className="flex items-center justify-between gap-3">
      <span>{item.fileName}</span>
      <Button variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={() => setOpen(true)}>
        Remove
      </Button>
      <Dialog open={open} title={`Remove ${item.fileName}?`} onClose={() => setOpen(false)}>
        <form action={removeKeptPortfolio} className="flex flex-col gap-4">
          <input type="hidden" name="masterId" value={resumeId} />
          <input type="hidden" name="uploadId" value={item.id} />
          <p className="text-sm">
            This removes the stored portfolio. Bullets already added to the master resume stay.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" data-safe-choice onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button type="submit" variant="danger">
              Remove
            </Button>
          </div>
        </form>
      </Dialog>
    </li>
  );
}

function SkillsBlock({
  resume,
  skills,
  inferred,
  inferredFailed,
  jobs,
}: {
  resume: ResumeSummary | null;
  skills: Skill[];
  inferred: InferredItem[];
  inferredFailed: boolean;
  jobs: { id: string; label: string }[];
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Skills</h2>
      <SkillsSection resume={resume} skills={skills} failed={resume === null} embedded />
      <InferredSection resumeId={resume?.id ?? ""} items={inferred} jobs={jobs} failed={inferredFailed} embedded />
    </section>
  );
}

function InsightsSection({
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
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Insights</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <StandoutSection resumeId={resumeId} suggestions={standout} hasModel={hasModel} />
        <GapsSection gaps={gaps} setupMessage={setupMessage} />
      </div>
    </section>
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
