import "server-only";

import { generateText, Output } from "ai";
import { describeProviderFailure } from "@/agent/errors";
import { inferArtifactPrompt } from "@/agent/prompts/inferArtifact";
import { inferredAnswerSchema } from "@/agent/schemas/upload";
import { getModel } from "@/agent/model";
import { acceptInferred } from "@/rules/inferred";
import type { UploadDraft, UploadInferred } from "@/rules/parse-resume";

const SETUP = new Set([
  "Add your own model in AI settings.",
  "You need to be signed in to use your own AI settings.",
  "Supabase is not configured on the server.",
  "The saved key could not be read. Save it again in AI settings.",
]);

export async function inferForDraft(
  userId: string,
  draft: UploadDraft,
): Promise<{ items: UploadInferred[]; note: string | null }> {
  const allowDrafts = draft.kind === "artifact";

  try {
    const model = await getModel(userId, "writer");
    const result = await generateText({
      model,
      output: Output.object({ schema: inferredAnswerSchema }),
      prompt: inferArtifactPrompt
        .replace("{skills}", draft.skills.map((skill) => skill.name).join(", ") || "None")
        .replace("{kind}", draft.kind)
        .replace("{text}", draft.sourceText.slice(0, 48_000)),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(90_000),
    });
    const items = acceptInferred({
      source: draft.sourceText,
      namedSkills: draft.skills.map((skill) => skill.name),
      allowDrafts,
      skills: result.output.skills,
      bullets: result.output.bullets,
    });

    return { items, note: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (SETUP.has(message)) {
      return {
        items: [],
        note: allowDrafts
          ? "Connect a model in AI settings to suggest skills and draft bullets from this file."
          : null,
      };
    }

    return {
      items: [],
      note: describeProviderFailure(
        error instanceof Error ? { name: error.name, message: error.message } : {},
        "",
      ),
    };
  }
}
