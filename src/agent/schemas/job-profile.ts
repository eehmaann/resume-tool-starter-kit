import { z } from "zod";
import { seniorityLevels } from "@/rules/job-profile";

export const analyzedPostingSchema = z.object({
  company: z.string(),
  title: z.string(),
  skills: z.array(
    z.object({
      capability: z.string(),
      examples: z.array(z.string()),
      need: z.enum(["any", "all", "preferred"]),
      qualifiers: z.string(),
      requirement: z.enum(["must", "nice"]),
      postingWords: z.string(),
      generic: z.boolean(),
    }),
  ),
  themes: z.array(
    z.object({
      work: z.string(),
      accomplishmentTypes: z.array(z.string()),
      whoBenefits: z.string(),
      requirement: z.enum(["must", "nice"]),
      postingWords: z.string(),
      inBothSections: z.boolean(),
    }),
  ),
  seniority: z.object({
    level: z.enum(seniorityLevels),
    evidence: z.array(z.string()),
    mixed: z.boolean(),
    mixedNote: z.string(),
  }),
  likelyProblems: z.array(
    z.object({
      problem: z.string(),
      types: z.array(z.string()),
      wording: z.string(),
    }),
  ),
});

export const companyResearchSchema = z.object({
  companies: z.array(
    z.object({
      name: z.string(),
      place: z.string(),
      description: z.string(),
    }),
  ),
  facts: z.array(
    z.object({
      text: z.string(),
      source: z.string(),
      sourceTitle: z.string(),
      date: z.string(),
    }),
  ),
  skipped: z.boolean(),
  note: z.string(),
});
