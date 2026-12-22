"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { addBrainstormBullet, sendBrainstorm } from "@/app/(app)/master/brainstorm-actions";
import { Button } from "@/components/ui/button";

type Turn = {
  role: "agent" | "person";
  text: string;
  drafts: { text: string }[];
};

export function BrainstormJob({
  jobId,
  title,
  place,
  backHref,
  bullets,
  turns,
  error,
}: {
  jobId: string;
  title: string;
  place: string;
  backHref: string;
  bullets: string[];
  turns: Turn[];
  error: string | null;
}) {
  const [state, action, pending] = useActionState(sendBrainstorm, null);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link href={backHref} className="inline-flex min-h-11 items-center text-sm text-link">
        ← {place}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Brainstorm</h1>
      <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
        <p className="text-sm font-medium">{title || "This job"}</p>
        <p className="mt-1 text-sm text-muted">
          Talk about the work. Draft bullets use only what you say here, and nothing is added until you choose it.
        </p>
        {bullets.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-1 text-sm text-muted">
            {bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-sm">
        {turns.map((turn, index) => (
          <div key={`${turn.role}-${index}`} className={turn.role === "person" ? "flex justify-end" : ""}>
            <div
              className={`max-w-[36rem] rounded-xl px-3 py-2 text-sm ${turn.role === "person" ? "bg-ink text-white" : "bg-page text-ink"}`}
            >
              <p>{turn.text}</p>
              {turn.drafts.length > 0 ? (
                <div className="mt-3 flex flex-col gap-3">
                  {turn.drafts.map((draft) => (
                    <div key={draft.text} className="rounded-lg border border-dashed border-line bg-surface p-3 text-ink">
                      <p>{draft.text}</p>
                      <form action={addBrainstormBullet} className="mt-3">
                        <input type="hidden" name="jobId" value={jobId} />
                        <input type="hidden" name="text" value={draft.text} />
                        <Button type="submit" variant="ghost" size="sm">
                          Add this bullet
                        </Button>
                      </form>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}{" "}
            <Link href="/account/ai" className="text-link">
              AI settings
            </Link>
          </p>
        ) : null}
        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="jobId" value={jobId} />
          <label className="sr-only" htmlFor="brainstorm-message">
            Your reply
          </label>
          <input
            id="brainstorm-message"
            name="message"
            placeholder="What did you do? Rough details are fine..."
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm"
          />
          <SendButton pending={pending} />
        </form>
        {state?.error ? (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        ) : null}
      </section>
      <p className="text-sm text-muted">
        Adding a draft puts it on this job and checks it. Skills you name wait in Inferred until you add them.
      </p>
    </div>
  );
}

function SendButton({ pending }: { pending: boolean }) {
  const status = useFormStatus();

  return (
    <Button type="submit" disabled={pending || status.pending}>
      {pending || status.pending ? "Sending…" : "Send"}
    </Button>
  );
}
