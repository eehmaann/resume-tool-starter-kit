import "server-only";

import { generateText, Output } from "ai";
import { describeProviderFailure } from "@/agent/errors";
import { talkBulletPrompt } from "@/agent/prompts/talkBullet";
import { talkReplySchema } from "@/agent/schemas/bullet-check";
import { getModel } from "@/agent/model";
import { stripUngivenNumbers } from "@/rules/draft-numbers";

export type TalkTurn = {
  role: "agent" | "person";
  text: string;
  drafts: { text: string }[];
};

export async function nextTalkTurn(input: {
  userId: string;
  bullet: string;
  title: string;
  issues: string[];
  turns: TalkTurn[];
}): Promise<{ turn: TalkTurn } | { error: string }> {
  try {
    const model = await getModel(input.userId, "writer");
    const transcript = input.turns
      .map((turn) => `${turn.role === "agent" ? "Coach" : "Person"}: ${turn.text}`)
      .join("\n");
    const result = await generateText({
      model,
      output: Output.object({ schema: talkReplySchema }),
      prompt: talkBulletPrompt
        .replace("{bullet}", input.bullet)
        .replace("{title}", input.title || "Not provided")
        .replace("{issues}", input.issues.join("\n") || "None yet.")
        .replace("{transcript}", transcript || "None yet. Ask the first question."),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20_000),
    });
    const personWords = input.turns.filter((turn) => turn.role === "person").map((turn) => turn.text);
    const drafts = (result.output?.drafts ?? []).map((draft) => {
      const cleaned = stripUngivenNumbers(draft.text, [input.bullet, ...personWords]);

      if (cleaned.removed.length > 0) {
        console.info("Removed a number the person did not give.", cleaned.removed.join(", "));
      }

      return { text: cleaned.text };
    }).filter((draft) => draft.text.length > 0);

    return {
      turn: {
        role: "agent",
        text: result.output?.message ?? "",
        drafts,
      },
    };
  } catch (error) {
    return {
      error:
        error instanceof Error && error.message === "Add your own model in AI settings."
          ? "Connect a model in AI settings before talking a bullet through."
          : describeProviderFailure(
              error instanceof Error ? { name: error.name, message: error.message } : {},
              "",
            ),
    };
  }
}
