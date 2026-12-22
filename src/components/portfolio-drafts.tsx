"use client";

import { useActionState } from "react";
import { addPortfolioBullet, savePortfolioDraft } from "@/app/(app)/resumes/fit-actions";
import { Button } from "@/components/ui/button";
import type { PortfolioJob, PortfolioSuggestion } from "@/lib/portfolio-suggestions";

export function PortfolioDrafts({
  profileId,
  masterId,
  suggestions,
  jobs,
}: {
  profileId: string;
  masterId: string;
  suggestions: PortfolioSuggestion[];
  jobs: PortfolioJob[];
}) {
  if (suggestions.length === 0) {
    return null;
  }

  return (
    <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
      <h2 className="text-base font-semibold">From your portfolio</h2>
      <p className="mt-1 text-muted">
        These gaps are not on the master resume. A related passage from a portfolio or case study is below. Edit the
        bullet, then add it to a job if you want the master resume to keep it.
      </p>
      <ul className="mt-4 flex flex-col gap-4">
        {suggestions.map((item) => (
          <li key={`${item.gap}-${item.id ?? item.evidence.slice(0, 24)}`}>
            <PortfolioDraft profileId={profileId} masterId={masterId} item={item} jobs={jobs} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PortfolioDraft({
  profileId,
  masterId,
  item,
  jobs,
}: {
  profileId: string;
  masterId: string;
  item: PortfolioSuggestion;
  jobs: PortfolioJob[];
}) {
  const [saved, save] = useActionState(savePortfolioDraft, null);
  const [added, add] = useActionState(addPortfolioBullet, null);
  const fieldId = `portfolio-${item.gap.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
  const message = added?.message || saved?.message;
  const error = added?.error || saved?.error;

  return (
    <div>
      <p className="font-medium">{item.gap}</p>
      <p className="mt-1 text-muted">From {item.fileName}</p>
      <blockquote className="mt-2 border-l-2 border-line pl-3 text-muted">{item.evidence}</blockquote>
      <form action={add} className="mt-3 flex flex-col gap-2">
        <input type="hidden" name="profileId" value={profileId} />
        <input type="hidden" name="masterId" value={masterId} />
        <input type="hidden" name="itemId" value={item.id ?? ""} />
        <input type="hidden" name="evidence" value={item.evidence} />
        <label className="text-muted" htmlFor={fieldId}>
          Bullet
        </label>
        <textarea
          id={fieldId}
          name="text"
          defaultValue={item.text}
          rows={3}
          className="w-full rounded-lg border border-line p-2"
        />
        <label className="text-muted" htmlFor={`${fieldId}-job`}>
          Job on the master resume
        </label>
        <select id={`${fieldId}-job`} name="jobId" className="rounded-lg border border-line bg-surface p-2" defaultValue="">
          <option value="">Choose a job</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.label}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          {item.id ? (
            <Button type="submit" formAction={save} variant="ghost" size="sm">
              Save draft
            </Button>
          ) : null}
          <Button type="submit" size="sm">Add to master resume</Button>
        </div>
      </form>
      {message ? <p className="mt-2 text-muted">{message}</p> : null}
      {error ? <p className="mt-2 text-danger">{error}</p> : null}
    </div>
  );
}
