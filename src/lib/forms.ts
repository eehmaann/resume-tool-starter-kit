import { z } from "zod";
import { providers, searchServices } from "@/lib/providers";

const providerIds = providers.map((provider) => provider.id) as [
  (typeof providers)[number]["id"],
  ...(typeof providers)[number]["id"][],
];

const searchIds = searchServices.map((service) => service.id) as [
  (typeof searchServices)[number]["id"],
  ...(typeof searchServices)[number]["id"][],
];

const optionalText = z.string().trim();

function optionalLink(label: string) {
  return optionalText.refine((value) => value === "" || !/\s/.test(value), {
    error: `Enter a ${label} without spaces, or leave it blank.`,
  });
}

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your full name."),
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email."),
  password: z.string().min(1, "Enter a password."),
  linkedinUrl: optionalLink("LinkedIn profile"),
  location: optionalText,
  portfolioUrl: optionalLink("portfolio link"),
});

export const signInSchema = z.object({
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email."),
  password: z.string().min(1, "Enter your password."),
});

export const resetRequestSchema = z.object({
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email."),
});

export const passwordSchema = z
  .object({
    password: z.string().min(1, "Enter a new password."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    error: "Those passwords don't match.",
  });

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your full name."),
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email."),
  linkedinUrl: optionalLink("LinkedIn profile"),
  location: optionalText,
  portfolioUrl: optionalLink("portfolio link"),
});

export const aiSettingsSchema = z
  .object({
    provider: z.enum(providerIds),
    model: z.string().trim().min(1, "Enter the model name."),
    baseUrl: z.string().trim(),
    apiKey: z.string(),
    useSavedKey: z.boolean(),
    sameEvaluator: z.boolean(),
    evaluatorModel: z.string().trim(),
    searchProvider: z.union([z.enum(searchIds), z.literal("")]),
    searchKey: z.string(),
    useSavedSearchKey: z.boolean(),
  })
  .superRefine((value, context) => {
    if (value.provider === "openai-compatible") {
      try {
        const url = new URL(value.baseUrl);

        if (url.protocol !== "https:" && url.protocol !== "http:") {
          throw new Error("bad protocol");
        }
      } catch {
        context.addIssue({
          code: "custom",
          path: ["baseUrl"],
          message: "Enter a base address that starts with https://.",
        });
      }
    }

    if (!value.useSavedKey && value.apiKey.trim() === "") {
      context.addIssue({
        code: "custom",
        path: ["apiKey"],
        message: "Enter an API key.",
      });
    }

    if (!value.sameEvaluator && value.evaluatorModel === "") {
      context.addIssue({
        code: "custom",
        path: ["evaluatorModel"],
        message: "Enter the model that checks resumes.",
      });
    }

    if (value.searchProvider && !value.useSavedSearchKey && value.searchKey.trim() === "") {
      context.addIssue({
        code: "custom",
        path: ["searchKey"],
        message: "Enter the search key, or leave the search service blank.",
      });
    }
  });

export type ActionState = {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
};

export function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");

    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }

  return errors;
}

export function blankToNull(value: string) {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function checked(value: FormDataEntryValue | null) {
  return value === "yes" || value === "on" || value === "true";
}
