import "server-only";

import { generateText, Output } from "ai";
import { analyzePostingPrompt } from "@/agent/prompts/analyzePosting";
import { analyzedPostingSchema } from "@/agent/schemas/job-profile";
import { getModel } from "@/agent/model";
import { assignWeights, type LikelyProblem, type ProfileLevel, type ProfileSkill, type ProfileTheme } from "@/rules/job-profile";
import { splitPosting } from "@/rules/read-posting";

export async function analyzePosting(userId: string, text: string) {
  const model = await getModel(userId, "writer");
  const posting = splitPosting(text);
  const result = await generateText({
    model,
    output: Output.object({ schema: analyzedPostingSchema }),
    prompt: analyzePostingPrompt.replace("{text}", (posting.analysis || text).slice(0, 24_000)),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(90_000),
  });
  const parsed = analyzedPostingSchema.parse(result.output);

  return {
    company: parsed.company.trim(),
    title: parsed.title.trim(),
    skills: assignWeights(parsed.skills.filter((skill) => skill.capability.trim())) as ProfileSkill[],
    themes: assignWeights(parsed.themes.filter((theme) => theme.work.trim())) as ProfileTheme[],
    seniority: parsed.seniority as ProfileLevel,
    likelyProblems: parsed.likelyProblems.slice(0, 3) as LikelyProblem[],
    about: posting.about,
  };
}
