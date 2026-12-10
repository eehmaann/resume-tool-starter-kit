import { z } from "zod";

export const accomplishmentTypes = [
  "Creating",
  "Improving",
  "Increasing",
  "Decreasing",
  "Removing",
  "Aligning",
  "Winning",
  "Developing People",
  "Preventing",
  "Recovering",
  "Discovering",
  "Sustaining",
  "Recognition",
] as const;

export const bulletJudgmentSchema = z.object({
  accomplishmentTypes: z.array(z.enum(accomplishmentTypes)),
  duty: z.enum(["stated", "implied", "missing"]),
  unclearTerm: z.string().nullable(),
  sharedWorkUnclear: z.boolean(),
  generic: z.boolean(),
  genericNote: z.string().nullable(),
  noNumberKind: z.enum(["quantitative", "qualitative", "borderline", "has-number"]),
  outOfScale: z.boolean(),
  missingAccomplishment: z.boolean(),
});

export const talkReplySchema = z.object({
  message: z.string().min(1),
  drafts: z.array(z.object({ text: z.string().min(1) })).max(2),
});
