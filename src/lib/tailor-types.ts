import type { ResumeIssue } from "@/rules/whole-resume";
import type { ProposedStrength, TailorSection } from "@/rules/tailor";

export type TailoredBullet = {
  id: string;
  sourceText: string;
  text: string;
  reason: string;
  score: number;
  pinned: boolean;
  isHonor: boolean;
  accomplishmentTypes: string[];
  change: "kept" | "reordered" | "trimmed" | "combined" | "term" | "synonym";
};

export type TailoredJob = {
  id: string;
  company: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  section: TailorSection;
  context: string;
  bullets: TailoredBullet[];
};

export type TailoredEducation = {
  id: string;
  school: string;
  degree: string;
  field: string;
  certifications: string;
  bullets: { id: string; text: string }[];
};

export type TailoredStrength = ProposedStrength & {
  id: string;
  chosen: boolean;
};

export type AtsResult = {
  percent: number;
  mustFound: number;
  mustTotal: number;
  niceFound: number;
  missing: string[];
};

export type TailoredContent = {
  jobs: TailoredJob[];
  education: TailoredEducation[];
  skills: { category: string; names: string[] }[];
  issues: ResumeIssue[];
  ats: AtsResult | null;
  missingStrengths: string[];
};

export type RemainingItem = {
  message: string;
  fix: string;
};

export type RunRound = {
  round: number;
  score: number | null;
  note: string;
};

export type RunScores = {
  rounds?: RunRound[];
  areas?: Record<string, number | { score: number; fix?: string }>;
};

export const tailorStageOrder = ["picking", "adapting", "summary", "claims", "reviewing", "ats"] as const;

export type TailorStage = (typeof tailorStageOrder)[number];

export type RunState = "idle" | "running" | "done" | "error" | "stopped";
