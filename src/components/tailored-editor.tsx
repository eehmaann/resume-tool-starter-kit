"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { saveTailoredEdits } from "@/app/(app)/resumes/edit-actions";
import { recheckScore, useScoreNotes } from "@/app/(app)/resumes/tailor-actions";
import { Button, buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { StatusSelect } from "@/components/ui/status-select";
import type { ContactEntry } from "@/rules/resume-format";
import type { ApplicationStatus } from "@/rules/tracking";

export type EditorBullet = {
  id: string;
  text: string;
  sourceText: string;
  reason: string;
  change: string;
};

export type EditorJob = {
  id: string;
  title: string;
  company: string;
  context: string;
  dates: string;
  bullets: EditorBullet[];
};

type Draft = {
  summary: string;
  bullets: Record<string, string>;
  skills: string[];
};

export function TailoredEditor({
  resumeId,
  status,
  personName,
  roleTitle,
  contact,
  summary,
  jobs,
  skills,
  education,
  score,
  scoreUsed = false,
  reading,
  reviewNotes,
  atsPct,
  niceFound,
  provider,
  model,
  remaining,
  createdLabel,
  reqNumber,
  masterName,
}: {
  resumeId: string;
  status: ApplicationStatus;
  personName: string;
  roleTitle: string;
  contact: ContactEntry[];
  summary: string;
  jobs: { section: string; jobs: EditorJob[] }[];
  skills: { category: string; names: string[] }[];
  education: { id: string; school: string; detail: string }[];
  score: number | null;
  scoreUsed?: boolean;
  reading: { id: string; label: string; asks: string; points: number; passed: boolean; fix: string }[];
  reviewNotes: { round: number; note: string }[];
  atsPct: number | null;
  niceFound: number;
  provider: string;
  model: string;
  remaining: { message: string; fix: string }[];
  createdLabel: string;
  reqNumber: string;
  masterName: string;
}) {
  const saved = useMemo<Draft>(
    () => ({
      summary,
      bullets: Object.fromEntries(jobs.flatMap((section) => section.jobs.flatMap((job) => job.bullets.map((bullet) => [bullet.id, bullet.text])))),
      skills: skills.map((group) => group.names.join(", ")),
    }),
    [summary, jobs, skills],
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(saved);
  const [confirming, setConfirming] = useState(false);
  const [originals, setOriginals] = useState<Record<string, boolean>>({});
  const [showWhy, setShowWhy] = useState(false);
  const [showRemains, setShowRemains] = useState(false);
  const [state, action, pending] = useActionState(saveTailoredEdits, null);
  const [scoreState, recheck] = useActionState(recheckScore, null);
  const [noteState, useNotes] = useActionState(useScoreNotes, null);
  const current = editing ? draft : saved;
  const changedBullets = jobs.flatMap((section) =>
    section.jobs.flatMap((job) =>
      job.bullets.filter((bullet) => bullet.change !== "kept" || bullet.text.trim() !== bullet.sourceText.trim()).map((bullet) => ({ ...bullet, job: `${job.title}${job.company ? `, ${job.company}` : ""}` })),
    ),
  );
  const editedSummary = current.summary.trim() !== summary.trim();
  const editedBulletCount = Object.entries(current.bullets).filter(([id, text]) => text.trim() !== (saved.bullets[id] ?? "").trim()).length;
  const dirty = editing && (editedSummary || editedBulletCount > 0 || current.skills.some((group, index) => group !== saved.skills[index]));

  function cancel() {
    if (!dirty) {
      setEditing(false);
      setDraft(saved);
      return;
    }

    setConfirming(true);
  }

  function discard() {
    setDraft(saved);
    setEditing(false);
    setConfirming(false);
  }

  const payload = JSON.stringify({
    summary: current.summary,
    bullets: Object.entries(current.bullets).map(([id, text]) => ({ id, text })),
    skills: current.skills.map((group) => ({ names: group.split(",").map((name) => name.trim()).filter(Boolean) })),
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <p className="text-sm">
        <Link href="/resumes" className="text-link">
          ← Tailored resumes
        </Link>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{[jobs[0]?.jobs[0]?.company, roleTitle].filter(Boolean).join(" – ") || "Tailored resume"}</h1>
          <p className="mt-1 text-sm text-muted">
            Created {createdLabel} · From your {masterName} · Req # {reqNumber || "not added"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusSelect resumeId={resumeId} status={status} />
        {editing ? (
          <form action={action} className="flex flex-wrap gap-2">
            <input type="hidden" name="resumeId" value={resumeId} />
            <input type="hidden" name="draft" value={payload} />
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </form>
        ) : (
          <Button type="button" onClick={() => { setDraft(saved); setEditing(true); }}>
            Edit
          </Button>
        )}
        <a href={`/resumes/${resumeId}/download`} className={buttonClassName("secondary")}>
          Download as Word
        </a>
        <a href={`/resumes/${resumeId}/download/pdf`} className={buttonClassName("secondary")}>
          Download PDF
        </a>
        <Link href={`/resumes/${resumeId}/strengths`} className={buttonClassName("secondary")}>
          Choose strengths
        </Link>
        <button
          type="button"
          aria-pressed={showWhy}
          className={buttonClassName("secondary")}
          onClick={() => setShowWhy((open) => !open)}
        >
          {showWhy ? "Hide why" : "Show why"}
        </button>
      </div>
      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state?.notes && state.notes.length > 0 && !editing ? (
        <p className="text-sm text-muted">Checked again. Anything flagged is a warning, and your version was kept.</p>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          {editing ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info-line bg-info-bg p-3 text-sm text-info-ink">
              <p>Editing. Change any part below. Cancel throws away your changes. When you save, the resume is checked again; anything flagged is a warning, and you can keep your version.</p>
              <form action={action} className="flex gap-2">
                <input type="hidden" name="resumeId" value={resumeId} />
                <input type="hidden" name="draft" value={payload} />
                <Button type="submit" disabled={pending}>Save</Button>
                <Button type="button" variant="secondary" onClick={cancel}>Cancel</Button>
              </form>
            </div>
          ) : null}
          <header className="text-center">
            <h2 className="text-2xl font-semibold">{personName || "Your name"}</h2>
            {roleTitle ? <p className="text-sm">{roleTitle}</p> : null}
            {editing ? (
              <textarea
                value={current.summary}
                onChange={(event) => setDraft({ ...current, summary: event.target.value })}
                rows={4}
                className="mt-3 w-full rounded-lg border border-line p-3 text-left text-sm"
              />
            ) : (
              <p className="mt-3 text-sm text-muted">{current.summary || "No summary yet."}</p>
            )}
            {contact.length > 0 ? (
              <p className="mt-3 text-sm">
                {contact.map((entry, index) => (
                  <span key={`${entry.label}-${index}`}>
                    {index > 0 ? " | " : ""}
                    {entry.href ? (
                      <a href={entry.href} className="text-link">
                        {entry.label}
                      </a>
                    ) : (
                      entry.label
                    )}
                  </span>
                ))}
              </p>
            ) : null}
            <p className="mt-2 text-right text-sm">
              <Link href={`/resumes/${resumeId}/strengths`} className="text-link">
                Choose strengths
              </Link>
            </p>
          </header>
          {jobs.map((section) => (
            <section key={section.section} className="mt-6">
              <h3 className="border-b border-ink pb-1 text-xs font-semibold tracking-wide">{section.section}</h3>
              {section.jobs.map((job) => (
                <div key={job.id} className="mt-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-sm font-semibold">{job.title}</p>
                    {job.dates ? <p className="shrink-0 text-sm text-muted">{job.dates}</p> : null}
                  </div>
                  {job.company ? <p className="text-sm italic text-muted">{job.company}</p> : null}
                  {job.context ? <p className="mt-1 text-xs text-muted">{job.context}</p> : null}
                  <ul className="mt-2 list-disc pl-5">
                    {job.bullets.map((bullet) => {
                      const text = current.bullets[bullet.id] ?? bullet.text;
                      const changed = text.trim() !== bullet.sourceText.trim();
                      return (
                        <li key={bullet.id} className={changed ? "rounded-lg bg-note-bg px-2 py-1 text-sm" : "text-sm"}>
                          {editing ? (
                            <textarea
                              value={text}
                              rows={3}
                              onChange={(event) =>
                                setDraft({ ...current, bullets: { ...current.bullets, [bullet.id]: event.target.value } })
                              }
                              className="w-full rounded-lg border border-line bg-surface p-2"
                            />
                          ) : (
                            <p>{text}</p>
                          )}
                          {showWhy && bullet.reason ? <p className="text-muted">Why this bullet: {bullet.reason}</p> : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          {skills.length > 0 ? (
            <section className="mt-6">
              <h3 className="border-b border-ink pb-1 text-xs font-semibold tracking-wide">SKILLS</h3>
              {skills.map((group, index) => (
                <div key={group.category || index} className="mt-2 text-sm">
                  {group.category ? <p className="font-semibold">{group.category}</p> : null}
                  {editing ? (
                    <input
                      value={current.skills[index] ?? ""}
                      onChange={(event) => {
                        const next = [...current.skills];
                        next[index] = event.target.value;
                        setDraft({ ...current, skills: next });
                      }}
                      className="mt-1 w-full rounded-lg border border-line p-2"
                    />
                  ) : (
                    <p>{current.skills[index]}</p>
                  )}
                </div>
              ))}
            </section>
          ) : null}
          {education.length > 0 ? (
            <section className="mt-6">
              <h3 className="border-b border-ink pb-1 text-xs font-semibold tracking-wide">EDUCATION</h3>
              {education.map((item) => (
                <div key={item.id} className="mt-2 text-sm">
                  {item.school ? <p className="font-semibold">{item.school}</p> : null}
                  {item.detail ? <p>{item.detail}</p> : null}
                </div>
              ))}
            </section>
          ) : null}
        </div>
        <aside className="flex flex-col gap-4">
          <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
            <h2 className="text-sm font-semibold">Final score</h2>
            <p className="mt-2 text-4xl font-semibold">{score === null ? "—" : score}<span className="text-lg font-normal text-muted"> / 100</span></p>
            <p className="mt-2 text-sm text-muted">How the resume reads to a person. Five areas, each worth up to 20. 16 or higher passes.</p>
            <form action={recheck} className="mt-3">
              <input type="hidden" name="resumeId" value={resumeId} />
              <RecheckButton />
            </form>
            {scoreState?.error ? <p className="mt-2 text-sm text-danger">{scoreState.error}</p> : null}
            {scoreUsed ? (
              <p className="mt-2 text-sm text-muted">This tailored resume was updated from those notes. Recheck the score when you want a new number.</p>
            ) : null}
            {noteState?.error ? <p className="mt-2 text-sm text-danger">{noteState.error}</p> : null}
            {reading.filter((area) => !area.passed && area.fix.trim()).length > 1 ? (
              <form action={useNotes} className="mt-3">
                <input type="hidden" name="resumeId" value={resumeId} />
                <input type="hidden" name="area" value="all" />
                <DetailField />
                <ScoreNoteButton label="Use these changes" pendingLabel="Using these changes…" />
              </form>
            ) : null}
            {reading.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-3 text-sm">
                {reading.map((area) => (
                  <li key={area.id}>
                    <p className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{area.label}</span>
                      <span>{area.points} / 20</span>
                    </p>
                    <p className="text-muted">{area.asks}</p>
                    {area.fix ? <p className="mt-1">{area.fix}</p> : null}
                    {!area.passed && area.fix.trim() ? (
                      <form action={useNotes} className="mt-2">
                        <input type="hidden" name="resumeId" value={resumeId} />
                        <input type="hidden" name="area" value={area.id} />
                        <DetailField />
                        <ScoreNoteButton label="Use this" pendingLabel="Using this…" />
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : reviewNotes.length > 0 ? (
              <div className="mt-3">
                <ul className="flex flex-col gap-2 text-sm">
                  {reviewNotes.map((item) => (
                    <li key={item.round}>
                      <span className="font-medium">Round {item.round}.</span> {item.note}
                    </li>
                  ))}
                </ul>
                <form action={useNotes} className="mt-3">
                  <input type="hidden" name="resumeId" value={resumeId} />
                  <input type="hidden" name="area" value="notes" />
                  <DetailField />
                  <ScoreNoteButton label="Use these changes" pendingLabel="Using these changes…" />
                </form>
              </div>
            ) : null}
            <p className="mt-3 text-sm text-muted">
              {atsPct === null
                ? "ATS match is not ready yet."
                : `ATS match ${atsPct}% of must-haves · target 80% · ${niceFound} nice-to-haves. This counts skill names. It is separate from the score above.`}
            </p>
            {provider ? <p className="mt-2 text-xs text-muted">{provider} · {model}</p> : null}
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">What remains</h2>
              <button
                type="button"
                aria-pressed={showRemains}
                aria-label={showRemains ? "Hide what remains" : "Show what remains"}
                className={buttonClassName("secondary")}
                onClick={() => setShowRemains((open) => !open)}
              >
                {showRemains ? "Hide" : "Show"}
              </button>
            </div>
            {showRemains ? (
              <>
                {remaining.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing is flagged right now.</p> : (
                  <ul className="mt-2 flex flex-col gap-2 text-sm">
                    {remaining.map((item) => (
                      <li key={`${item.fix}-${item.message}`}>
                        {item.message}
                        {item.fix ? <span className="text-muted"> {item.fix}</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-sm">
                  <Link href="/master#add-a-job" className="text-link">Add experience</Link>
                </p>
              </>
            ) : null}
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
            <h2 className="text-sm font-semibold">Changes from your master</h2>
            <p className="mt-1 text-sm text-muted">Highlighted in the preview. Each one can be kept, edited, or put back.</p>
            {changedBullets.length === 0 ? <p className="mt-2 text-sm text-muted">No bullets were changed from the master resume.</p> : null}
            {changedBullets.map((bullet) => (
              <div key={bullet.id} className="mt-3 border-t border-line pt-3 text-sm">
                <p className="font-medium capitalize">{bullet.change === "term" ? "Skill term" : bullet.change === "synonym" ? "Synonym" : bullet.change}</p>
                <p className="text-muted">{bullet.job}</p>
                {originals[bullet.id] ? <p className="mt-1">{bullet.sourceText}</p> : <p className="mt-1">{current.bullets[bullet.id] ?? bullet.text}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className={buttonClassName("ghost", false, "sm")} onClick={() => setOriginals({ ...originals, [bullet.id]: !originals[bullet.id] })}>
                    {originals[bullet.id] ? "Show current" : "Show original"}
                  </button>
                  <button
                    type="button"
                    className={buttonClassName("ghost", false, "sm")}
                    onClick={() => {
                      setEditing(true);
                      setDraft({ ...current, bullets: { ...current.bullets, [bullet.id]: bullet.sourceText } });
                    }}
                  >
                    Use original
                  </button>
                </div>
              </div>
            ))}
          </section>
        </aside>
      </div>
      <Dialog open={confirming} title="Discard your changes?" onClose={() => setConfirming(false)}>
        <p className="text-sm">
          You edited {editedBulletCount} {editedBulletCount === 1 ? "bullet" : "bullets"}
          {editedSummary ? " and the summary" : ""}. Cancel throws away your changes. If you discard, the resume goes back to how it was when you last saved.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" data-safe-choice onClick={() => setConfirming(false)}>
            Keep editing
          </Button>
          <Button type="button" variant="danger" onClick={discard}>
            Discard changes
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function DetailField() {
  return (
    <textarea
      name="detail"
      rows={2}
      placeholder="Add a detail for this resume, if you have it"
      className="mb-2 w-full rounded-lg border border-line p-2 text-sm"
    />
  );
}

function ScoreNoteButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const status = useFormStatus();

  return (
    <button type="submit" className={buttonClassName(label === "Use this" ? "ghost" : "secondary", false, label === "Use this" ? "sm" : "md")} disabled={status.pending}>
      {status.pending ? pendingLabel : label}
    </button>
  );
}

function RecheckButton() {
  const status = useFormStatus();

  return (
    <button type="submit" className={buttonClassName("secondary")} disabled={status.pending}>
      {status.pending ? "Rechecking the score…" : "Recheck score"}
    </button>
  );
}
