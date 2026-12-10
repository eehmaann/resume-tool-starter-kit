"use server";

import { redirect } from "next/navigation";
import { getSignedInUser, hasPublicSupabaseEnv, requestOrigin } from "@/lib/auth";
import {
  blankToNull,
  fieldErrors,
  passwordSchema,
  resetRequestSchema,
  signInSchema,
  signUpSchema,
  type ActionState,
} from "@/lib/forms";
import { safeNextPath } from "@/lib/paths";
import { createClient } from "@/lib/supabase/server";

function setupError(): ActionState {
  return {
    error: "Sign-in is not set up yet. Add the Supabase URL and publishable key to .env.local.",
  };
}

export async function signUp(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  if (!hasPublicSupabaseEnv()) {
    return setupError();
  }

  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    linkedinUrl: formData.get("linkedinUrl") ?? "",
    location: formData.get("location") ?? "",
    portfolioUrl: formData.get("portfolioUrl") ?? "",
  });

  if (!parsed.success) {
    return { error: "Check the fields and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/master`,
      data: {
        full_name: parsed.data.fullName,
        linkedin_url: blankToNull(parsed.data.linkedinUrl) ?? "",
        location: blankToNull(parsed.data.location) ?? "",
        portfolio_url: blankToNull(parsed.data.portfolioUrl) ?? "",
      },
    },
  });

  if (error) {
    const message = error.message.toLowerCase();

    if (message.includes("password")) {
      return { error: "That password wasn't accepted. Try a longer one." };
    }

    if (message.includes("already")) {
      return { error: "An account with that email already exists. Sign in instead." };
    }

    return { error: "The account could not be created. Try again." };
  }

  if (!data.session || data.user?.identities?.length === 0) {
    return {
      message: "Check your email to confirm your account. If you already have one, sign in.",
    };
  }

  redirect("/master");
}

export async function signIn(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  if (!hasPublicSupabaseEnv()) {
    return setupError();
  }

  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: "Check the fields and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return { error: "That email and password don't match." };
  }

  redirect(safeNextPath(formData.get("next"), "/"));
}

export async function requestPasswordReset(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  if (!hasPublicSupabaseEnv()) {
    return setupError();
  }

  const parsed = resetRequestSchema.safeParse({ email: formData.get("email") });

  if (!parsed.success) {
    return { error: "Check the fields and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error && error.message.toLowerCase().includes("rate")) {
    return { error: "Wait a moment, then try again." };
  }

  return {
    message: "If that email has an account, we sent a link to reset the password.",
  };
}

export async function updatePassword(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await getSignedInUser();

  if (!user) {
    return { error: "That reset link has expired. Request a new one." };
  }

  const parsed = passwordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });

  if (!parsed.success) {
    return { error: "Check the fields and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    return { error: "That password wasn't accepted. Try a longer one." };
  }

  redirect("/account");
}
