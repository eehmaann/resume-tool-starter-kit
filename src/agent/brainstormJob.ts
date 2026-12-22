import "server-only";

import { generateText, Output } from "ai";
import { describeProviderFailure } from "@/agent/errors";
import { brainstormJobPrompt } from "@/agent/prompts/brainstormJob";
import { brainstormReplySchema } from "@/agent/schemas/brainstorm";
import { getModel } from "@/agent/model";
import { keepNamedSkills, type NamedSkill } from "@/rules/brainstorm";
import { stripUngivenNumbers } from "@/rules/draft-numbers";

export type BrainstormTurn = {
  role: "agent" | "person";
  text: string;
  drafts: { text: string }[];
};

export async function nextBrainstormTurn(input: {
  userId: string;
  title: string;
  company: string;
  bullets: string[];
  turns: BrainstormTurn[];
}): Promise<{ turn: BrainstormTurn; skills: NamedSkill[] } | { error: string }> {
  try {
    const model = await getModel(input.userId, "writer");
    const transcript = input.turns
      .map((turn) => `${turn.role === "agent" ? "Coach" : "Person"}: ${turn.text}`)
      .join("\n");
    const result = await generateText({
      model,
      output: Output.object({ schema: brainstormReplySchema }),
      prompt: brainstormJobPrompt
        .replace("{title}", input.title || "Not provided")
        .replace("{company}", input.company || "Not provided")
        .replace("{bullets}", input.bullets.join("\n") || "None yet.")
        .replace("{transcript}", transcript || "None yet. Ask the first question."),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(30_000),
    });
    const parsed = brainstormReplySchema.parse(result.output);
    const personWords = input.turns.filter((turn) => turn.role === "person").map((turn) => turn.text);
    const drafts = parsed.drafts
      .map((draft) => {
        const cleaned = stripUngivenNumbers(draft.text, [...input.bullets, ...personWords]);

        if (cleaned.removed.length > 0) {
          console.info("Removed a number the person did not give.", cleaned.removed.join(", "));
        }

        return { text: cleaned.text };
      })
      .filter((draft) => draft.text.length > 0);

    return {
      turn: {
        role: "agent",
        text: parsed.message,
        drafts,
      },
      skills: keepNamedSkills(parsed.skills, personWords),
    };
  } catch (error) {
    return {
      error:
        error instanceof Error && error.message === "Add your own model in AI settings."
          ? "Connect a model in AI settings before brainstorming a job."
          : describeProviderFailure(
              error instanceof Error ? { name: error.name, message: error.message } : {},
              "",
            ),
    };
  }
}
