"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  acceptScale,
  answerNumber,
  checkBulletAction,
  checkMasterResume,
  keepBullet,
} from "@/app/(app)/master/check-actions";
import { Button, buttonClassName } from "@/components/ui/button";
import type { Bullet } from "@/lib/master-types";
import type { MetricIssue } from "@/rules/metrics";

function worst(issues: MetricIssue[]) {
  if (issues.some((issue) => issue.severity === "rejected")) {
    return "rejected";
  }

  if (issues.some((issue) => issue.severity === "warning")) {
    return "warning";
  }

  return "pass";
}

const chipClass = {
  rejected: "bg-note-bg text-note-ink border-note-line",
  warning: "bg-note-bg text-note-ink border-note-line",
  pass: "bg-good-bg text-good-ink border-good-line",
};

const chipLabel = {
  rejected: "Rejected",
  warning: "Worth talking through",
  pass: "Pass",
};

function labelFor(issue: MetricIssue) {
  if (issue.severity === "rejected") {
    return "Rejected";
  }

  if (issue.severity === "warning") {
    return "Warning";
  }

  if (issue.severity === "suggestion") {
    return "Suggestion";
  }

  return "Pass";
}

export function BulletCheck({
  masterId,
  bullet,
  hasModel,
}: {
  masterId: string;
  bullet: Bullet;
  hasModel: boolean;
}) {
  const [state, action, pending] = useActionState(checkBulletAction, null);
  const check = bullet.check;
  const numbersOnly = check?.issues.some((issue) => issue.code === "model") ?? false;
  const level = check ? worst(check.issues.filter((issue) => issue.code !== "model")) : null;
  const questions = (check?.issues ?? []).filter(
    (issue) => issue.severity === "warning" || issue.severity === "rejected",
  );

  return (
    <div className="mt-3 flex flex-col gap-3">
      {check ? (
        <div className="rounded-lg border border-line p-3">
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${numbersOnly ? "border-line text-muted" : chipClass[level ?? "pass"]}`}
          >
            {check.status === "kept as is"
              ? "Kept as is"
              : numbersOnly && level === "pass"
                ? "Numbers checked"
                : chipLabel[level ?? "pass"]}
          </span>
          {check.issues.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              {check.issues.map((issue) => (
                <li key={`${issue.code}-${issue.numberRaw ?? issue.message}`}>
                  <span className="font-medium">{labelFor(issue)}. </span>
                  {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-3 flex flex-col gap-2">
            {check.issues
              .filter((issue) => issue.code === "round" && issue.numberRaw)
              .map((issue) => (
                <div key={issue.numberRaw} className="flex flex-wrap gap-2">
                  <form action={answerNumber}>
                    <input type="hidden" name="bulletId" value={bullet.id} />
                    <input type="hidden" name="numberRaw" value={issue.numberRaw} />
                    <input type="hidden" name="choice" value="exact" />
                    <Button type="submit" variant="ghost" size="sm">
                      Exact
                    </Button>
                  </form>
                  <form action={answerNumber}>
                    <input type="hidden" name="bulletId" value={bullet.id} />
                    <input type="hidden" name="numberRaw" value={issue.numberRaw} />
                    <input type="hidden" name="choice" value="estimate" />
                    <Button type="submit" variant="ghost" size="sm">
                      Estimate (shows as ~{issue.numberRaw})
                    </Button>
                  </form>
                </div>
              ))}
            {check.issues.some((issue) => issue.code === "out-of-scale") ? (
              <form action={acceptScale}>
                <input type="hidden" name="bulletId" value={bullet.id} />
                <Button type="submit" variant="ghost" size="sm">
                  This number is right
                </Button>
              </form>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted">Not checked{bullet.isHonor ? " · Honor" : ""}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="bulletId" value={bullet.id} />
          <input type="hidden" name="masterId" value={masterId} />
          <Button type="submit" variant="ghost" size="sm" disabled={pending}>
            {pending ? "Checking…" : "Check"}
          </Button>
        </form>
        {hasModel ? (
          <Link href={`/master/talk/${bullet.id}`} className={buttonClassName("ghost", false, "sm")}>
            Talk it through
          </Link>
        ) : (
          <>
            <Button variant="ghost" size="sm" disabled>
              Talk it through
            </Button>
            <Link href="/account/ai" className="inline-flex min-h-11 items-center text-sm text-link">
              AI settings
            </Link>
          </>
        )}
        <Button variant="ghost" size="sm" disabled>
          Brainstorm
        </Button>
        {questions.length > 0 && check?.status !== "kept as is" ? (
          <form action={keepBullet}>
            <input type="hidden" name="bulletId" value={bullet.id} />
            <Button type="submit" variant="ghost" size="sm">
              Keep as is
            </Button>
          </form>
        ) : null}
      </div>
      {state?.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

export function CheckResumeButton({ resumeId }: { resumeId: string }) {
  return (
    <form action={checkMasterResume}>
      <input type="hidden" name="masterId" value={resumeId} />
      <CheckResumeSubmit />
    </form>
  );
}

function CheckResumeSubmit() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? "Checking…" : "Check my master resume"}
    </Button>
  );
}
