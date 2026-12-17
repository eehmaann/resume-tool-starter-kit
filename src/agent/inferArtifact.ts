import "server-only";

import { generateText, Output } from "ai";
import { describeProviderFailure } from "@/agent/errors";
import { inferArtifactPrompt } from "@/agent/prompts/inferArtifact";
import { inferredAnswerSchema } from "@/agent/schemas/upload";
import { getModel } from "@/agent/model";
import { documentChunks } from "@/rules/document-chunks";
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
  knownSkillNames: string[] = [],
): Promise<{ items: UploadInferred[]; note: string | null }> {
  const allowDrafts = draft.kind === "artifact";
  const namedSkills = [...draft.skills.map((skill) => skill.name), ...knownSkillNames];
  const named = namedSkills.map((name) => name.trim()).filter(Boolean);
  const skills: { name: string; evidence: string; strength: "strong" | "moderate"; kind?: "skill" | "setting" }[] = [];
  const bullets: { text: string; evidence: string }[] = [];

  try {
    const model = await getModel(userId, "writer");

    for (const text of documentChunks(draft.sourceText)) {
      let result;

      try {
        result = await generateText({
          model,
          output: Output.object({ schema: inferredAnswerSchema }),
          prompt: inferArtifactPrompt
            .replace("{skills}", named.join(", ") || "None")
            .replace("{kind}", draft.kind)
            .replace("{text}", text),
          maxRetries: 1,
          abortSignal: AbortSignal.timeout(90_000),
        });
      } catch (error) {
        if (skills.length === 0 && bullets.length === 0) {
          throw error;
        }

        return finished(draft.sourceText, namedSkills, allowDrafts, skills, bullets);
      }

      const accepted = acceptInferred({
        source: draft.sourceText,
        namedSkills: named,
        allowDrafts,
        skills: result.output.skills,
        bullets: result.output.bullets,
      });
      const addedNames = new Set(
        accepted.filter((item) => item.kind === "skill").map((item) => item.content.trim().toLowerCase()),
      );

      for (const skill of result.output.skills) {
        const key = skill.name.trim().toLowerCase();

        if (!addedNames.has(key)) {
          continue;
        }

        addedNames.delete(key);
        named.push(skill.name.trim());
        skills.push(skill);
      }

      for (const item of accepted) {
        if (item.kind === "bullet") {
          bullets.push({ text: item.content, evidence: item.evidence });
        }
      }
    }

    return finished(draft.sourceText, namedSkills, allowDrafts, skills, bullets);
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

function finished(
  source: string,
  namedSkills: string[],
  allowDrafts: boolean,
  skills: { name: string; evidence: string; strength: "strong" | "moderate"; kind?: "skill" | "setting" }[],
  bullets: { text: string; evidence: string }[],
) {
  return {
    items: acceptInferred({ source, namedSkills, allowDrafts, skills, bullets }),
    note: null,
  };
}
