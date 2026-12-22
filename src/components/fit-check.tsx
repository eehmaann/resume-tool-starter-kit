"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createSecondMaster, saveFitReason } from "@/app/(app)/resumes/fit-actions";
import { PortfolioDrafts } from "@/components/portfolio-drafts";
import { Button, buttonClassName } from "@/components/ui/button";
import type { PortfolioJob, PortfolioSuggestion } from "@/lib/portfolio-suggestions";
import type { LikelyProblem } from "@/rules/job-profile";
import type { FitTier, MustHaveRow } from "@/rules/fit-check";

type Reason = "career-change" | "stretch" | "company" | "other";

const reasonChoices: { id: Reason; label: string }[] = [
  { id: "career-change", label: "Career change" },
  { id: "stretch", label: "Stretch role" },
  { id: "company", label: "I like the company" },
  { id: "other", label: "Something else" },
];

const reasonAdvice: Record<Reason, string> = {
  "career-change":
    "For a career change, a second master resume built for roles like this works better. We'll search your current master for transferable skills and bullets, and you pick what to bring over.",
  stretch: "A stretch can stay on this master resume. Add the experience you have at that level, or tailor anyway.",
  company: "Liking the company is a fair reason. The gaps still matter. Add experience you have, or tailor anyway.",
  other: "You can add experience first, or tailor anyway and keep this reason with the fit check.",
};

const tierLabel: Record<FitTier, string> = {
  great: "Great fit",
  good: "Good fit",
  weaker: "Weaker fit",
};

const tierClass: Record<FitTier, string> = {
  great: "bg-good-bg text-good-ink",
  good: "bg-info-bg text-info-ink",
  weaker: "bg-note-bg text-note-ink",
};

export type FitCheckProps = {
  profileId: string;
  masterId: string;
  masterHref: string;
  title: string;
  company: string;
  tier: FitTier;
  covered: number;
  total: number;
  coveredPct: number;
  rows: MustHaveRow[];
  missing: MustHaveRow[];
  recurring: { label: string; count: number; total: number }[];
  level: { steps: number; evidence: string[] } | null;
  field: { themes: string[]; explanation: string } | null;
  fieldSkipped: boolean;
  problems: LikelyProblem[];
  seniorityLabel: string;
  seniorityEvidence: string[];
  companyLines: { text: string; source: string; sourceTitle: string; date: string }[];
  companyNote: string | null;
  postingLine: string;
  sourceText: string;
  reason: string;
  portfolioSuggestions: PortfolioSuggestion[];
  portfolioJobs: PortfolioJob[];
};

export function FitCheck(props: FitCheckProps) {
  const [reason, setReason] = useState<Reason | "">(isReason(props.reason) ? props.reason : "");
  const [state, action] = useActionState(createSecondMaster, null);
  const heading = [props.title || "This role", props.company].filter(Boolean).join(" at ");
  const percent = Math.round(props.coveredPct);
  const primary = props.field ? "field" : props.level && props.tier !== "weaker" ? "level" : props.tier;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <p className="text-sm">
        <Link href={`/resumes/create/${props.profileId}`} className="text-link">
          ← Job description
        </Link>
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">Fit check: {heading}</h1>
      <p className="text-sm text-muted">
        <span>1. Job description</span>
        <span className="mx-2 font-medium text-ink">2. Fit check</span>
        <span>3. Tailored resume</span>
      </p>
      <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
        <p className="text-sm">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tierClass[props.tier]}`}>{tierLabel[props.tier]}</span>{" "}
          <span className="font-medium">
            {props.covered} of {props.total} must-haves covered ({percent}%)
          </span>
        </p>
        {primary === "field" && props.field ? (
          <FieldBody
            field={props.field}
            masterHref={props.masterHref}
            profileId={props.profileId}
            masterId={props.masterId}
            action={action}
            error={state?.error}
          />
        ) : null}
        {primary === "level" && props.level ? <LevelBody level={props.level} masterHref={props.masterHref} profileId={props.profileId} /> : null}
        {primary === "weaker" ? (
          <WeakerBody
            reason={reason}
            onReason={(next) => {
              setReason(next);
              void saveFitReason(props.profileId, next);
            }}
            action={action}
            profileId={props.profileId}
            masterId={props.masterId}
            error={state?.error}
          />
        ) : null}
        {primary === "good" ? <GoodBody missing={props.missing} recurring={props.recurring} masterHref={props.masterHref} /> : null}
        {primary === "great" ? (
          <p className="mt-3 text-sm">Your master resume covers this role.</p>
        ) : null}
        {props.level && primary !== "level" ? (
          <div className="mt-4 rounded-lg border border-info-line bg-info-bg p-3 text-sm text-info-ink">
            <LevelCopy level={props.level} />
          </div>
        ) : null}
        {props.fieldSkipped ? (
          <p className="mt-3 text-sm text-muted">The field comparison didn&apos;t finish. The tier above still stands.</p>
        ) : null}
        {primary === "great" || primary === "good" ? (
          <p className="mt-4">
            <Link href={`/resumes/create/${props.profileId}/tailor`} className={buttonClassName()}>
              Continue to tailoring
            </Link>
          </p>
        ) : null}
      </section>
      <PortfolioDrafts
        profileId={props.profileId}
        masterId={props.masterId}
        suggestions={props.portfolioSuggestions}
        jobs={props.portfolioJobs}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
          <h2 className="text-base font-semibold">Must-haves</h2>
          <p className="mt-1 text-muted">Highest weight first.</p>
          {props.rows.length === 0 ? (
            <p className="mt-3 text-muted">This posting didn&apos;t list must-haves.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {props.rows.map((row) => (
                <li key={`${row.kind}-${row.name}`} className="flex items-start justify-between gap-3">
                  <span>
                    <span className="font-medium">{row.name}</span>
                    <span className="mt-1 block text-muted">{row.covered ? row.where : "Not in your master resume"}</span>
                  </span>
                  <span className={row.covered ? "text-good-ink" : "text-danger"}>{row.covered ? "Covered" : "Missing"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="flex flex-col gap-4">
          <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
            <h2 className="text-base font-semibold">Likely reasons for the hire</h2>
            {props.problems.length === 0 ? (
              <p className="mt-2 text-muted">No clear signal in the posting.</p>
            ) : (
              <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5">
                {props.problems.map((problem) => (
                  <li key={problem.problem}>
                    <span className="font-medium">{problem.problem}</span>
                    {problem.wording ? <span className="mt-1 block text-muted">From the posting: &quot;{problem.wording}&quot;</span> : null}
                    {problem.types.length > 0 ? (
                      <span className="mt-1 block text-muted">Bullets to lead with: {problem.types.join(", ")}</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 text-muted">A likely reading of the posting, not a fact.</p>
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
            <h2 className="text-base font-semibold">Level</h2>
            <p className="mt-2 font-medium capitalize">{props.seniorityLabel || "No level was clear."}</p>
            {props.seniorityEvidence.map((item) => (
              <p key={item} className="mt-1 text-muted">
                &quot;{item}&quot;
              </p>
            ))}
            {props.level ? <p className="mt-2">The fit result isn&apos;t lowered for level.</p> : null}
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
            <h2 className="text-base font-semibold">Company</h2>
            {props.companyLines.length === 0 ? (
              <p className="mt-2 text-muted">{props.companyNote || "Company research was skipped."}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-3">
                {props.companyLines.map((line) => (
                  <li key={`${line.source}-${line.text}`}>
                    <p>{line.text}</p>
                    <p className="mt-1 text-muted">
                      <a href={line.source} className="text-link">
                        {line.sourceTitle || line.source}
                      </a>
                      {` · ${line.date.trim() || "date unknown"}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3">
              <Link href={`/resumes/create/${props.profileId}`} className="text-link">
                Not the right company?
              </Link>
            </p>
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
            <h2 className="text-base font-semibold">Posting</h2>
            <p className="mt-2">{props.postingLine}</p>
            {props.sourceText ? (
              <details className="mt-2">
                <summary className="cursor-pointer text-link">View text</summary>
                <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap text-xs">{props.sourceText}</pre>
              </details>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}

function GoodBody({
  missing,
  recurring,
  masterHref,
}: {
  missing: MustHaveRow[];
  recurring: { label: string; count: number; total: number }[];
  masterHref: string;
}) {
  return (
    <div className="mt-3 text-sm">
      <p>
        {missing.length} core {missing.length === 1 ? "area isn't" : "areas aren't"} in your master resume yet. If you have
        experience with any of them, add it now and the tailored resume can use it.
      </p>
      <ul className="mt-4 flex flex-col gap-4">
        {missing.map((row) => {
          const again = recurring.find((item) => item.label.toLowerCase() === row.name.toLowerCase());

          return (
            <li key={row.name}>
              <p className="font-medium">{row.name}</p>
              <p className="mt-1 text-muted">
                {row.kind === "skill" ? "Must-have skill." : "Must-have experience."}
                {row.postingWords ? ` "${row.postingWords}"` : ""}
                {again ? ` Also a recurring gap: asked for in ${again.count} of your ${again.total} job descriptions.` : ""}
              </p>
              <Link href={`${masterHref}#add-a-job`} className={`${buttonClassName("ghost", false, "sm")} mt-2`}>
                Add experience
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 rounded-lg bg-page p-3 text-muted">
        <p className="font-medium text-ink">Things people often forget</p>
        <p className="mt-1">
          Side projects, freelance or volunteer work · training and certifications in progress · covering for a manager or
          training new hires · tools you used now and then · student or community groups
        </p>
      </div>
    </div>
  );
}

function WeakerBody({
  reason,
  onReason,
  action,
  profileId,
  masterId,
  error,
}: {
  reason: Reason | "";
  onReason: (reason: Reason) => void;
  action: (payload: FormData) => void;
  profileId: string;
  masterId: string;
  error?: string;
}) {
  return (
    <div className="mt-3 text-sm">
      <p>This role asks for a lot your master resume doesn&apos;t show yet. That&apos;s fine, and it helps to know what&apos;s drawing you to it.</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Why this role">
        {reasonChoices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={reason === choice.id}
            className={buttonClassName(reason === choice.id ? "primary" : "secondary")}
            onClick={() => onReason(choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </div>
      {reason ? <p className="mt-3 rounded-lg bg-page p-3 text-muted">{reasonAdvice[reason]}</p> : null}
      {error ? (
        <p role="alert" className="mt-3 text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="masterId" value={masterId} />
          <input type="hidden" name="reason" value={reason} />
          <CreateButton label="Create a second master resume" />
        </form>
        <Link href={`/resumes/create/${profileId}/tailor`} className={buttonClassName("secondary")}>
          Tailor anyway
        </Link>
      </div>
    </div>
  );
}

function LevelBody({
  level,
  masterHref,
  profileId,
}: {
  level: { steps: number; evidence: string[] };
  masterHref: string;
  profileId: string;
}) {
  return (
    <div className="mt-3 rounded-lg border border-info-line bg-info-bg p-3 text-sm text-info-ink">
      <LevelCopy level={level} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`${masterHref}#add-a-job`} className={buttonClassName("secondary")}>
          Add experience
        </Link>
        <Link href={`/resumes/create/${profileId}/tailor`} className={buttonClassName()}>
          It&apos;s a stretch, continue
        </Link>
      </div>
    </div>
  );
}

function LevelCopy({ level }: { level: { steps: number; evidence: string[] } }) {
  return (
    <>
      <p>
        This role is {stepWords(level.steps)} above your recent work.
        {level.evidence.length > 0 ? ` ${level.evidence.join(" ")}` : ""}
      </p>
      <p className="mt-2">Do you have experience at that level that isn&apos;t in your master resume yet, or is this a stretch you want to go for?</p>
    </>
  );
}

function FieldBody({
  field,
  masterHref,
  profileId,
  masterId,
  action,
  error,
}: {
  field: { themes: string[]; explanation: string };
  masterHref: string;
  profileId: string;
  masterId: string;
  action: (payload: FormData) => void;
  error?: string;
}) {
  const named = field.themes.join(" and ");
  const explanation =
    field.explanation ||
    `Your skills fit, but this is a different field. The role's top themes are ${named}. None of your bullets can be tailored to match them without adding things that aren't there.`;

  return (
    <div className="mt-3 text-sm">
      <div className="rounded-lg border border-note-line bg-note-bg p-3 text-note-ink">
        <p>{explanation}</p>
        <p className="mt-2">How would you like to go on?</p>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`${masterHref}#add-a-job`} className={buttonClassName("secondary")}>
          Add to this master resume
        </Link>
        <form action={action}>
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="masterId" value={masterId} />
          <CreateButton label="Start a new master resume" />
        </form>
      </div>
      <p className="mt-3 text-muted">A new master starts by finding transferable work in this one; it waits in Inferred for you to pick.</p>
    </div>
  );
}

function CreateButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant={label.startsWith("Start") ? "secondary" : "primary"} disabled={pending}>
      {pending ? "Looking for transferable work…" : label}
    </Button>
  );
}

function stepWords(steps: number) {
  const words = ["", "", "two levels", "three levels", "four levels", "five levels"];

  return words[steps] ?? `${steps} levels`;
}

function isReason(value: string): value is Reason {
  return reasonChoices.some((choice) => choice.id === value);
}
