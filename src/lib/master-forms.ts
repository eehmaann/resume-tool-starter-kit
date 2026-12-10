import { z } from "zod";
import { jobKinds } from "@/lib/master-types";

export const resumeNameSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Keep the name under 80 characters."),
});

export const jobSchema = z
  .object({
    company: z.string().trim().min(1, "Enter the company or organization."),
    title: z.string().trim().min(1, "Enter the title."),
    startDate: z.string().trim(),
    endDate: z.string().trim(),
    isCurrent: z.boolean(),
    kind: z.enum(jobKinds),
    companyContext: z.string().trim(),
    isConfidential: z.enum(["yes", "no", ""]).optional(),
    hasExternalClient: z.enum(["yes", "no", ""]).optional(),
  })
  .superRefine((value, context) => {
    const start = monthValue(value.startDate);
    const end = monthValue(value.endDate);

    if (value.startDate && !start) {
      context.addIssue({ code: "custom", path: ["startDate"], message: "Enter a real start month." });
    }

    if (!value.isCurrent && value.endDate && !end) {
      context.addIssue({ code: "custom", path: ["endDate"], message: "Enter a real end month." });
    }

    if (start && end && !value.isCurrent && end < start) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "The end month is before the start month.",
      });
    }
  });

export const bulletSchema = z.object({
  text: z.string().trim().min(1, "Enter the bullet."),
  isHonor: z.boolean(),
});

export const educationSchema = z.object({
  school: z.string().trim().min(1, "Enter the school."),
  degree: z.string().trim(),
  field: z.string().trim(),
  certifications: z.string().trim(),
});

export const skillSchema = z.object({
  name: z.string().trim().min(1, "Enter the skill.").max(80, "Keep the skill under 80 characters."),
});

export function monthValue(value: string) {
  if (!value) {
    return null;
  }

  const match = /^(\d{4})-(\d{2})/.exec(value);

  if (!match) {
    return null;
  }

  const month = Number(match[2]);

  if (month < 1 || month > 12) {
    return null;
  }

  return `${match[1]}-${match[2]}-01`;
}

export function yesNo(value: string | undefined) {
  if (value === "yes") {
    return true;
  }

  if (value === "no") {
    return false;
  }

  return null;
}
