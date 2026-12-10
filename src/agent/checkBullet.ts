import "server-only";

import { generateText, Output } from "ai";
import { describeProviderFailure } from "@/agent/errors";
import { checkBulletPrompt } from "@/agent/prompts/checkBullet";
import { bulletJudgmentSchema } from "@/agent/schemas/bullet-check";
import { getModel } from "@/agent/model";
import { buildBulletCheck, type BulletDecisions, type StoredCheck } from "@/rules/build-check";

export async function judgeAndCheck(input: {
  userId: string;
  text: string;
  isHonor: boolean;
  confidential: boolean;
  title: string;
  decisions: BulletDecisions;
}): Promise<StoredCheck> {
  if (input.decisions.keptAsIs || input.isHonor) {
    return buildBulletCheck({
      text: input.text,
      isHonor: input.isHonor,
      confidential: input.confidential,
      judgment: null,
      decisions: input.decisions,
      modelNote: null,
    });
  }

  let judgment = null;
  let modelNote: string | null = null;

  try {
    const model = await getModel(input.userId, "writer");
    const result = await generateText({
      model,
      output: Output.object({ schema: bulletJudgmentSchema }),
      prompt: checkBulletPrompt
        .replace("{bullet}", input.text)
        .replace("{title}", input.title || "Not provided"),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20_000),
    });
    judgment = result.output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (
      message === "Add your own model in AI settings." ||
      message === "You need to be signed in to use your own AI settings." ||
      message === "Supabase is not configured on the server." ||
      message === "The saved key could not be read. Save it again in AI settings."
    ) {
      modelNote = "Connect a model in AI settings to finish this check. The number rules still ran.";
    } else {
      modelNote = describeProviderFailure(
        error instanceof Error ? { name: error.name, message: error.message } : {},
        "",
      );
    }
  }

  return buildBulletCheck({
    text: input.text,
    isHonor: input.isHonor,
    confidential: input.confidential,
    judgment,
    decisions: input.decisions,
    modelNote,
  });
}
