"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { sendTalk, useTalkVersion } from "@/app/(app)/master/check-actions";
import { Button } from "@/components/ui/button";

type Turn = {
  role: "agent" | "person";
  text: string;
  drafts: { text: string }[];
};

export function TalkThrough({
  bulletId,
  text,
  place,
  backHref,
  issues,
  turns,
  error,
}: {
  bulletId: string;
  text: string;
  place: string;
  backHref: string;
  issues: string[];
  turns: Turn[];
  error: string | null;
}) {
  const [state, action, pending] = useActionState(sendTalk, null);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link href={backHref} className="inline-flex min-h-11 items-center text-sm text-link">
        ← {place}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Talk it through</h1>
      <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
        <span className="inline-flex rounded-full border border-note-line bg-note-bg px-2 py-0.5 text-xs text-note-ink">
          Worth talking through
        </span>
        <p className="mt-2 text-sm font-medium">{text}</p>
        {issues[0] ? <p className="mt-1 text-sm text-muted">{issues[0]}</p> : null}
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
                      <form action={useTalkVersion} className="mt-3">
                        <input type="hidden" name="bulletId" value={bulletId} />
                        <input type="hidden" name="text" value={draft.text} />
                        <Button type="submit" variant="ghost" size="sm">
                          Use this version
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
          <input type="hidden" name="bulletId" value={bulletId} />
          <label className="sr-only" htmlFor="talk-message">
            Your reply
          </label>
          <input
            id="talk-message"
            name="message"
            placeholder="What happened? Rough details are fine..."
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
        Drafts only use what you have said here. Using one replaces the bullet and checks it again; you
        can keep your original instead. Brainstorm this job uses the same conversation for a whole job.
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
