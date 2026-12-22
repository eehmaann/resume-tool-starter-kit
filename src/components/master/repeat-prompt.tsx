"use client";

import { answerRepeat } from "@/app/(app)/master/upload-actions";
import { Button } from "@/components/ui/button";
import type { RepeatPrompt as RepeatPromptModel } from "@/rules/repeats";

export function RepeatPrompt({
  masterId,
  prompt,
  bulletText,
}: {
  masterId: string;
  prompt: RepeatPromptModel;
  bulletText: string;
}) {
  return (
    <div className="rounded-lg border border-note-line bg-note-bg p-4 text-sm text-note-ink">
      <p className="font-medium">Are these the same accomplishment? They&apos;re kept separate until you say so.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <article className="rounded-lg border border-line bg-surface p-3 text-ink">
          <p className="text-xs text-muted">{prompt.otherLabel}</p>
          <p className="mt-1">{prompt.otherText}</p>
        </article>
        <article className="rounded-lg border border-line bg-surface p-3 text-ink">
          <p className="text-xs text-muted">{prompt.label}</p>
          <p className="mt-1">{bulletText}</p>
        </article>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={answerRepeat}>
          <input type="hidden" name="masterId" value={masterId} />
          <input type="hidden" name="bulletId" value={prompt.bulletId} />
          <input type="hidden" name="otherId" value={prompt.otherId} />
          <input type="hidden" name="choice" value="same" />
          <Button type="submit" variant="ghost" size="sm">
            Same, merge them
          </Button>
        </form>
        <form action={answerRepeat}>
          <input type="hidden" name="masterId" value={masterId} />
          <input type="hidden" name="bulletId" value={prompt.bulletId} />
          <input type="hidden" name="otherId" value={prompt.otherId} />
          <input type="hidden" name="choice" value="different" />
          <Button type="submit" variant="ghost" size="sm">
            Different, keep both
          </Button>
        </form>
      </div>
    </div>
  );
}
