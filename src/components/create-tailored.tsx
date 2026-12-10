"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { checkFit, type CreateState } from "@/app/(app)/resumes/actions";
import { Button, buttonClassName } from "@/components/ui/button";
import { fieldClassName } from "@/components/ui/text-field";
import { suggestMaster } from "@/rules/job-profile";

type MasterChoice = {
  id: string;
  name: string;
  isDefault: boolean;
  skills: string[];
};

const modes = [
  { id: "link", label: "Link" },
  { id: "paste", label: "Paste text" },
  { id: "upload", label: "Upload" },
] as const;

export function CreateTailored({
  choices,
  hasModel,
  setupMessage,
}: {
  choices: MasterChoice[];
  hasModel: boolean;
  setupMessage: string | null;
}) {
  const [state, action] = useActionState(checkFit, null);
  const [mode, setMode] = useState<(typeof modes)[number]["id"]>(state?.mode ?? "link");
  const [masterId, setMasterId] = useState(state?.masterId || choices.find((choice) => choice.isDefault)?.id || choices[0]?.id || "");
  const suggestion = state?.readText ? suggestMaster(state.readText, choices) : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <p className="text-sm">
        <Link href="/resumes" className="text-link">
          ← Tailored resumes
        </Link>
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">Create tailored resume</h1>
      <p className="text-sm text-muted">
        <span className="font-medium text-ink">1. Job description</span>
        <span className="mx-2">2. Fit check</span>
        <span>3. Tailored resume</span>
      </p>
      {setupMessage ? (
        <p role="alert" className="text-sm text-danger">
          {setupMessage}
        </p>
      ) : null}
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="readText" value={state?.readText ?? ""} />
        {state?.read?.status === "partial" ? <input type="hidden" name="confirm" value="yes" /> : null}
        <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <h2 className="text-base font-semibold">Job description</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="How to add the job description">
            {modes.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                className={buttonClassName(mode === item.id ? "primary" : "secondary")}
                onClick={() => setMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {mode === "link" ? (
            <label className="mt-4 flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Link to the posting</span>
              <input name="url" defaultValue={state?.url ?? ""} placeholder="https://" className={fieldClassName} />
            </label>
          ) : null}
          {mode === "paste" ? (
            <label className="mt-4 flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Job description</span>
              <textarea name="text" rows={8} className={`${fieldClassName} py-2`} />
            </label>
          ) : null}
          {mode === "upload" ? (
            <label className="mt-4 flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Upload document</span>
              <input name="file" type="file" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain" className="text-sm" />
            </label>
          ) : null}
          {state?.read ? <ReadNotice read={state.read} text={state.readText ?? ""} /> : null}
        </section>
        <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <h2 className="text-base font-semibold">Details</h2>
          <label className="mt-3 flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Master resume</span>
            <select
              name="masterId"
              value={masterId}
              onChange={(event) => setMasterId(event.target.value)}
              className={fieldClassName}
            >
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name}
                </option>
              ))}
            </select>
          </label>
          {suggestion && suggestion.id === masterId ? (
            <p className="mt-1 text-sm text-muted">Suggested: its target role is closest to this job.</p>
          ) : null}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Req # (optional)</span>
              <input name="reqNumber" defaultValue={state?.reqNumber ?? ""} className={fieldClassName} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Resume name (optional)</span>
              <input name="resumeName" defaultValue={state?.resumeName ?? ""} className={fieldClassName} />
            </label>
          </div>
          <p className="mt-3 text-sm text-muted">
            We&apos;ll also look up the company for context. You&apos;ll see every source before tailoring starts.
          </p>
        </section>
        {state?.error ? (
          <p role="alert" className="text-sm text-danger">
            {state.error}{" "}
            {state.error.includes("AI settings") ? (
              <Link href="/account/ai" className="text-link">
                AI settings
              </Link>
            ) : null}
          </p>
        ) : null}
        {!hasModel ? (
          <p className="text-sm text-muted">
            <Link href="/account/ai" className="text-link">
              Add your own model in AI settings
            </Link>{" "}
            before the posting can be analyzed. You can still paste a link.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <CheckButton disabled={!hasModel || choices.length === 0} />
          <Link href="/resumes" className={buttonClassName("secondary")}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

function ReadNotice({ read, text }: { read: NonNullable<CreateState["read"]>; text: string }) {
  return (
    <div className="mt-4 rounded-lg border border-note-line bg-note-bg p-4 text-sm text-note-ink">
      <p>{read.message}</p>
      {read.status === "partial" ? (
        <label className="mt-3 flex flex-col gap-1.5">
          <span className="font-medium">Missing part</span>
          <textarea name="missing" rows={5} placeholder="Paste the qualifications here" className={`${fieldClassName} py-2`} />
        </label>
      ) : null}
      {read.status === "wrong_page" && read.roles.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {read.roles.map((role) => (
            <li key={`${role.title}-${role.detail}`} className="rounded-lg border border-line bg-surface px-3 py-2">
              <span className="font-medium">{role.title}</span>
              <span className="mt-1 block text-muted">{role.detail}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {read.status === "unreadable" ? (
        <p className="mt-3">Switch to Paste text or Upload, then try again.</p>
      ) : null}
      {read.status === "wrong_page" ? (
        <p className="mt-3">Paste a different link, or switch to Paste text.</p>
      ) : null}
      {text ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-link">See the text I read</summary>
          <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap text-xs">{text}</pre>
        </details>
      ) : null}
    </div>
  );
}

function CheckButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={disabled || pending}>
      {pending ? "Reading…" : "Check fit"}
    </Button>
  );
}
