import "server-only";

import { generateText, Output } from "ai";
import { transferablePrompt } from "@/agent/prompts/transferable";
import { transferableSchema } from "@/agent/schemas/fit-check";
import { getModel } from "@/agent/model";
import { keepTranslation } from "@/rules/fit-check";

export async function findTransferable(
  userId: string,
  role: string,
  themes: string[],
  resumeText: string,
) {
  const model = await getModel(userId, "writer");
  const result = await generateText({
    model,
    output: Output.object({ schema: transferableSchema }),
    prompt: transferablePrompt
      .replace("{role}", role)
      .replace("{themes}", themes.join(", ") || "None listed")
      .replace("{resume}", resumeText.slice(0, 24_000)),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(60_000),
  });
  const parsed = transferableSchema.parse(result.output);
  const skills = parsed.skills
    .map((skill) => ({ name: skill.name.trim(), evidence: skill.evidence.trim() }))
    .filter((skill) => skill.name && skill.evidence && resumeText.toLowerCase().includes(skill.evidence.toLowerCase()));
  const bullets = parsed.bullets.flatMap((bullet) => {
    const text = keepTranslation(bullet.source, bullet.text, bullet.evidence);

    return text ? [{ text, evidence: bullet.evidence.trim() }] : [];
  });

  return { skills, bullets };
}
