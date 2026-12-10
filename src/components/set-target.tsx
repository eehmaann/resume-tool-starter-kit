"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { addTargetExample, clearTarget, removeTargetExample, saveTarget } from "@/app/(app)/master/target-actions";
import { Button, buttonClassName } from "@/components/ui/button";
import { fieldClassName } from "@/components/ui/text-field";
import {
  combineProfiles,
  covered,
  seniorityLevels,
  type ProfileLevel,
  type ProfileSkill,
  type ProfileTheme,
  type TargetProfile,
} from "@/rules/job-profile";

type ExamplePosting = {
  id: string;
  title: string;
  company: string;
  readStatus: string;
  sourceText: string;
  skills: ProfileSkill[];
  themes: ProfileTheme[];
  seniority: ProfileLevel | null;
};

export function SetTarget({
  masterId,
  masterName,
  backHref,
  examples,
  target,
  hasModel,
  resumeSkills,
  bullets,
}: {
  masterId: string;
  masterName: string;
  backHref: string;
  examples: ExamplePosting[];
  target: { name: string; level: string; profile: TargetProfile | null };
  hasModel: boolean;
  resumeSkills: string[];
  bullets: string[];
}) {
  const [input, setInput] = useState<"examples" | "typed">(examples.length > 0 || !target.profile?.lessToGoOn ? "examples" : "typed");
  const [addState, addAction] = useActionState(addTargetExample, null);
  const [saveState, saveAction] = useActionState(saveTarget, null);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <p className="text-sm">
        <Link href={backHref} className="text-link">
          {masterName}
        </Link>
        <span className="text-muted"> / Target</span>
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">What roles is this master resume for?</h1>
      <p className="text-sm text-ink">
        A target decides what we coach first and which gaps we point out. It never decides what you keep, and it never
        appears on a resume. You can change it anytime.
      </p>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="How to set the target">
        <button type="button" className={buttonClassName(input === "examples" ? "primary" : "secondary")} onClick={() => setInput("examples")}>
          Example job descriptions (best)
        </button>
        <button type="button" className={buttonClassName(input === "typed" ? "primary" : "secondary")} onClick={() => setInput("typed")}>
          Type a role instead
        </button>
      </div>
      {input === "examples" ? (
        <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <h2 className="text-base font-semibold">Example job descriptions · {examples.length} of 3 added</h2>
          <p className="mt-1 text-sm text-muted">
            Add 2–3 postings you&apos;d want to apply for. They don&apos;t need to be open. We combine them into one target, so a
            single unusual posting doesn&apos;t skew it.
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {examples.map((example) => (
              <li key={example.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{example.title || "Untitled posting"}</span>
                  {example.company ? <span className="mt-1 block text-muted">{example.company}</span> : null}
                  <span className="mt-1 block text-muted">{readLabel(example.readStatus)}</span>
                  {example.sourceText ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-link">See the text I read</summary>
                      <p className="mt-2 whitespace-pre-wrap text-muted">{example.sourceText}</p>
                    </details>
                  ) : null}
                </span>
                <form action={removeTargetExample}>
                  <input type="hidden" name="masterId" value={masterId} />
                  <input type="hidden" name="profileId" value={example.id} />
                  <Button type="submit" variant="secondary">
                    Remove
                  </Button>
                </form>
              </li>
            ))}
          </ul>
          {examples.length < 3 ? (
            <form action={addAction} className="mt-4 flex flex-col gap-2">
              <input type="hidden" name="masterId" value={masterId} />
              <input type="hidden" name="mode" value="link" />
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Link, or switch the field below to paste</span>
                <input name="url" placeholder="https://" className={fieldClassName} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Or paste the posting</span>
                <textarea name="text" rows={4} className={`${fieldClassName} py-2`} />
              </label>
              <input type="hidden" name="readText" value={addState?.readText ?? ""} />
              {addState?.read?.status === "partial" ? <input type="hidden" name="confirm" value="yes" /> : null}
              {addState?.read ? <p className="text-sm text-note-ink">{addState.read.message}</p> : null}
              {addState?.read?.status === "partial" ? (
                <textarea name="missing" rows={4} placeholder="Paste the qualifications here" className={`${fieldClassName} py-2`} />
              ) : null}
              {addState?.error ? (
                <p role="alert" className="text-sm text-danger">
                  {addState.error}
                </p>
              ) : null}
              {!hasModel ? (
                <p className="text-sm">
                  <Link href="/account/ai" className="text-link">
                    Add your own model in AI settings
                  </Link>{" "}
                  before an example can be read.
                </p>
              ) : (
                <AddButton />
              )}
            </form>
          ) : (
            <p className="mt-3 text-sm text-muted">To swap one, remove it, then add another.</p>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-note-line bg-note-bg p-4 text-sm text-note-ink">
          A typed role gives less to go on than example postings. You can still save it, and add postings later.
        </section>
      )}
      {examples.length >= 2 && input === "examples" ? (
        <TargetPreview examples={examples} resumeSkills={resumeSkills} bullets={bullets} />
      ) : null}
      <form action={saveAction} className="flex flex-col gap-3">
        <input type="hidden" name="masterId" value={masterId} />
        <input type="hidden" name="input" value={input} />
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <input name="name" defaultValue={target.name} className={fieldClassName} />
        </label>
        {input === "typed" ? (
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Level</span>
            <select name="level" defaultValue={target.level} className={fieldClassName}>
              <option value="">Not sure</option>
              {seniorityLevels.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {saveState?.error ? (
          <p role="alert" className="text-sm text-danger">
            {saveState.error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <SaveButton />
          <Link href={backHref} className="inline-flex min-h-11 items-center text-sm text-link">
            Cancel
          </Link>
        </div>
      </form>
      {target.name ? (
        <form action={clearTarget}>
          <input type="hidden" name="masterId" value={masterId} />
          <p className="text-sm text-muted">
            Removing the target keeps everything in this master resume. Coaching goes back to resume order, and likely gaps
            disappear.
          </p>
          <Button type="submit" variant="secondary" className="mt-2">
            Remove target
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function TargetPreview({
  examples,
  resumeSkills,
  bullets,
}: {
  examples: ExamplePosting[];
  resumeSkills: string[];
  bullets: string[];
}) {
  const combined = combineProfiles(
    examples.map((example) => ({
      skills: example.skills,
      themes: example.themes,
      level: example.seniority,
    })),
  );

  return (
    <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
      <h2 className="text-base font-semibold">Your target</h2>
      <p className="mt-1 text-muted">What these postings have in common. You can correct the name before saving.</p>
      <p className="mt-3">
        <span className="font-medium">Level: </span>
        {combined.level || "The postings don't agree on one level."}
      </p>
      {combined.levelNote ? <p className="mt-1 text-muted">{combined.levelNote}</p> : null}
      <SharedList title="Shared skills" items={combined.skills} resumeSkills={resumeSkills} bullets={bullets} markGaps />
      <SharedList title="Shared work" items={combined.themes} resumeSkills={resumeSkills} bullets={bullets} markGaps={false} />
      <h3 className="mt-4 font-medium">What this target changes</h3>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted">
        <li>Coaching looks first at the bullets and skills this target weighs most.</li>
        <li>Questions also ask about what these postings value, such as scope, methods, or leadership.</li>
        <li>A must-have in at least 2 postings, with no matching bullet or skill, shows as a likely gap.</li>
        <li>Level checks are also compared with this target level.</li>
        <li>When you create a tailored resume, this master is suggested if its target is the closest match.</li>
      </ul>
      <p className="mt-2 text-muted">The target never appears on a resume, and nothing you add is left out because of it.</p>
    </section>
  );
}

function SharedList({
  title,
  items,
  resumeSkills,
  bullets,
  markGaps,
}: {
  title: string;
  items: TargetProfile["skills"];
  resumeSkills: string[];
  bullets: string[];
  markGaps: boolean;
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-4">
      <h3 className="font-medium">{title}</h3>
      <ul className="mt-2 flex flex-col gap-1">
        {items.map((item) => {
          const inResume = covered(item.name, resumeSkills, bullets);
          const gap = markGaps && item.requirement === "must" && item.count >= 2 && !inResume;

          return (
            <li key={item.name} className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                {item.name}
                <span className="text-muted">
                  {" "}
                  · {item.count} of {item.total}
                  {item.requirement === "must" ? " · must-have" : ""}
                </span>
              </span>
              <span className={gap ? "text-note-ink" : "text-muted"}>
                {gap ? "Likely gap" : inResume ? "In this master resume" : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function readLabel(status: string) {
  if (status === "full") {
    return "Read in full";
  }

  if (status === "partial") {
    return "Read in part";
  }

  if (status === "wrong_page") {
    return "Wrong page";
  }

  return "Unreadable";
}

function AddButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? "Reading…" : "Add example"}
    </Button>
  );
}

function SaveButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : "Save target"}
    </Button>
  );
}
