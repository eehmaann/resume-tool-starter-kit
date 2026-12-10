import type { BulletDecisions, BulletStatus, StoredCheck } from "@/rules/build-check";

export const jobKinds = ["job", "volunteer", "project", "research"] as const;

export type JobKind = (typeof jobKinds)[number];

export type SkillState = "shown" | "listed not yet shown";

export type ResumeSummary = {
  id: string;
  name: string;
  isDefault: boolean;
};

export type Bullet = {
  id: string;
  text: string;
  position: number;
  isHonor: boolean;
  status: BulletStatus;
  version: number;
  check: StoredCheck | null;
  decisions: BulletDecisions;
};

export type Job = {
  id: string;
  company: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  kind: JobKind;
  companyContext: string;
  isConfidential: boolean | null;
  hasExternalClient: boolean | null;
  position: number;
  bullets: Bullet[];
};

export type EducationItem = {
  id: string;
  school: string;
  degree: string;
  field: string;
  certifications: string;
  position: number;
  bullets: Bullet[];
};

export type Skill = {
  id: string;
  name: string;
  state: SkillState;
  position: number;
};

export type MasterContact = {
  name: string;
  line: string;
};

export type DeleteMasterChoice = "delete" | "choose-another" | "clear-only";
