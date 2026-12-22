"use client";

import { useActionState } from "react";
import Link from "next/link";
import { acceptClearerWording, declineSuggestion, draftClearerWording } from "@/app/(app)/master/standout-actions";
import { Button, buttonClassName } from "@/components/ui/button";
import type { StandoutSuggestion } from "@/rules/standout";

export function StandoutSection({
  resumeId,
  suggestions,
  hasModel,
}: {
  resumeId: string;
  suggestions: StandoutSuggestion[];
  hasModel: boolean;
}) {
  const [draft, draftAction, pending] = useActionState(draftClearerWording, null);

  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <h2 className="text-base font-semibold">Make it stand out</h2>
      {suggestions.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nothing stands out yet. Suggestions show up here after tailored resumes pick the same bullets.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-4">
          {suggestions.map((item) => (
            <li key={item.id} className="border-t border-line pt-3 text-sm">
              <p>{item.message}</p>
              <p className="mt-1 text-muted">Recorded for {item.affected} of {item.total} tailored resumes.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {item.kind === "no-result" ? (
                  <Link href={`/master/talk/${item.bulletId}`} className={buttonClassName("ghost", false, "sm")}>Talk it through</Link>
                ) : hasModel ? (
                  <form action={draftAction}>
                    <input type="hidden" name="bulletId" value={item.bulletId} />
                    <input type="hidden" name="theme" value={item.theme} />
                    <input type="hidden" name="suggestionId" value={item.id} />
                    <Button type="submit" variant="ghost" size="sm" disabled={pending}>
                      {item.kind === "unstated" ? "Make it clearer" : "Want to see one?"}
                    </Button>
                  </form>
                ) : (
                  <Link href="/account/ai" className="text-link">AI settings</Link>
                )}
                <form action={declineSuggestion}>
                  <input type="hidden" name="suggestionId" value={item.id} />
                  <input type="hidden" name="masterId" value={resumeId} />
                  <Button type="submit" variant="ghost" size="sm">Not now</Button>
                </form>
              </div>
              {draft?.suggestionId === item.id && draft.text ? (
                <form action={acceptClearerWording} className="mt-3 rounded-lg bg-page p-3">
                  <input type="hidden" name="bulletId" value={item.bulletId} />
                  <input type="hidden" name="suggestionId" value={item.id} />
                  <input type="hidden" name="masterId" value={resumeId} />
                  <input type="hidden" name="wording" value={draft.text} />
                  <p>{draft.text}</p>
                  <p className="mt-1 text-muted">Nothing changes until you accept. The accepted version is checked like any other bullet.</p>
                  <Button type="submit" size="sm" className="mt-2">Use this version</Button>
                </form>
              ) : null}
              {draft?.suggestionId === item.id && draft.error ? <p className="mt-2 text-danger">{draft.error}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
