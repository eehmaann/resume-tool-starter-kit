"use client";

import Link from "next/link";
import { useActionState } from "react";
import { chooseCompany, skipCompanyResearch } from "@/app/(app)/resumes/actions";
import { AskJobTitle } from "@/components/ask-job-title";
import { Button, buttonClassName } from "@/components/ui/button";
import type { CompanyCandidate, CompanyFact, LikelyProblem, ProfileLevel, ProfileSkill, ProfileTheme } from "@/rules/job-profile";

type ShownProfile = {
  id: string;
  title: string;
  company: string;
  reqNumber: string;
  name: string;
  skills: ProfileSkill[];
  themes: ProfileTheme[];
  seniority: ProfileLevel | null;
  likelyProblems: LikelyProblem[];
  research: {
    status: "facts" | "choose" | "skipped" | "error";
    facts: CompanyFact[];
    companies: CompanyCandidate[];
    note: string | null;
  };
};

export function JobProfileView({ profile }: { profile: ShownProfile }) {
  const [state, action] = useActionState(chooseCompany, null);
  const research = profile.research;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <p className="text-sm">
        <Link href="/resumes/create" className="text-link">
          ← Job description
        </Link>
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">
        {profile.title || "Job profile"}
        {profile.company ? ` at ${profile.company}` : ""}
      </h1>
      <p className="text-sm text-muted">
        Saved for this master resume. The fit check, which compares it with your bullets, is the next step.
        {profile.reqNumber ? ` Req # ${profile.reqNumber}.` : ""}
        {profile.name ? ` Resume name: ${profile.name}.` : ""}
      </p>
      {profile.title ? null : <AskJobTitle profileId={profile.id} />}
      <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
        <h2 className="text-base font-semibold">Level</h2>
        <p className="mt-2">
          {profile.seniority ? <span className="font-medium capitalize">{profile.seniority.level}</span> : "No level was clear."}
        </p>
        {profile.seniority?.evidence.map((item) => (
          <p key={item} className="mt-1 text-muted">
            {item}
          </p>
        ))}
        {profile.seniority?.mixed ? <p className="mt-2">{profile.seniority.mixedNote}</p> : null}
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
        <h2 className="text-base font-semibold">Skills</h2>
        <ProfileRows
          rows={profile.skills.map((skill) => ({
            name: skill.capability,
            detail: [skill.requirement === "must" ? "Must-have" : "Nice-to-have", skill.postingWords].filter(Boolean).join(" · "),
          }))}
          empty="No skills were pulled from the posting."
        />
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
        <h2 className="text-base font-semibold">Themes</h2>
        <ProfileRows
          rows={profile.themes.map((theme) => ({
            name: theme.work,
            detail: theme.postingWords,
          }))}
          empty="No themes were pulled from the posting."
        />
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
        <h2 className="text-base font-semibold">Likely problems behind the hire</h2>
        {profile.likelyProblems.length === 0 ? (
          <p className="mt-2 text-muted">No clear signal, so nothing was guessed.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {profile.likelyProblems.map((problem) => (
              <li key={problem.wording}>
                <span className="font-medium">Likely: {problem.problem}.</span> {problem.wording}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm shadow-sm">
        <h2 className="text-base font-semibold">Company</h2>
        {research.status === "choose" ? (
          <form action={action} className="mt-3 flex flex-col gap-2">
            <p>I found {research.companies.length} companies called {profile.company || "this"}. Which one posted this job?</p>
            {research.companies.map((company) => (
              <label key={`${company.name}-${company.place}`} className="rounded-lg border border-line px-3 py-2">
                <span className="flex items-start gap-2">
                  <input type="radio" name="company" value={company.name} className="mt-1" />
                  <span>
                    <span className="font-medium">
                      {company.name}
                      {company.place ? ` (${company.place})` : ""}
                    </span>
                    {company.description ? <span className="mt-1 block text-muted">{company.description}</span> : null}
                  </span>
                </span>
              </label>
            ))}
            <input type="hidden" name="profileId" value={profile.id} />
            {state?.error ? (
              <p role="alert" className="text-danger">
                {state.error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit">Use this company</Button>
              <button type="submit" form="skip-research" className="text-sm text-link">
                Neither: skip company research
              </button>
            </div>
          </form>
        ) : null}
        {research.status !== "choose" && research.note ? <p className="mt-2">{research.note}</p> : null}
        {research.facts.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-3">
            {research.facts.map((fact) => (
              <li key={`${fact.source}-${fact.text}`}>
                <p>{fact.text}</p>
                <p className="mt-1 text-muted">
                  <a href={fact.source} className="text-link">
                    {fact.sourceTitle || fact.source}
                  </a>
                  {" · "}
                  {fact.date.trim() || "date unknown"}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        {research.status === "skipped" || research.status === "error" ? (
          <form action={action} className="mt-3 flex flex-col gap-2">
            {profile.company ? (
              <input type="hidden" name="company" value={profile.company} />
            ) : (
              <label className="flex flex-col gap-1.5">
                <span className="font-medium">Add the company name</span>
                <input name="company" className="min-h-11 rounded-lg border border-line px-3 text-sm" />
              </label>
            )}
            <input type="hidden" name="profileId" value={profile.id} />
            <Button type="submit" variant="secondary">
              Look up this company
            </Button>
          </form>
        ) : null}
      </section>
      <form id="skip-research" action={skipCompanyResearch}>
        <input type="hidden" name="profileId" value={profile.id} />
      </form>
      <div className="flex flex-wrap gap-2">
        {profile.title ? (
          <Link href={`/resumes/create/${profile.id}/fit`} className={buttonClassName()}>
            Continue to the fit check
          </Link>
        ) : null}
        <Link href="/resumes" className={buttonClassName("secondary")}>
          Back to tailored resumes
        </Link>
      </div>
    </div>
  );
}

function ProfileRows({ rows, empty }: { rows: { name: string; detail: string }[]; empty: string }) {
  if (rows.length === 0) {
    return <p className="mt-2 text-muted">{empty}</p>;
  }

  return (
    <ul className="mt-2 flex flex-col gap-2">
      {rows.map((row) => (
        <li key={`${row.name}-${row.detail}`}>
          <span className="font-medium">{row.name}</span>
          {row.detail ? <span className="mt-1 block text-muted">{row.detail}</span> : null}
        </li>
      ))}
    </ul>
  );
}
