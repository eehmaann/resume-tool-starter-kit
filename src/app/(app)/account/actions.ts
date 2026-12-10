"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSignedInUser } from "@/lib/auth";
import { blankToNull, fieldErrors, profileSchema, type ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { deleteAuthUser, hasSecretKey } from "@/lib/supabase/admin";

export async function updateProfile(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/account");
  }

  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    linkedinUrl: formData.get("linkedinUrl") ?? "",
    location: formData.get("location") ?? "",
    portfolioUrl: formData.get("portfolioUrl") ?? "",
  });

  if (!parsed.success) {
    return { error: "Check the fields and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  let email = parsed.data.email;
  let message = "Saved.";

  if (email.toLowerCase() !== user.email.toLowerCase()) {
    const { data, error } = await supabase.auth.updateUser({ email });

    if (error) {
      return { error: "That email couldn't be saved. Try a different one." };
    }

    if (data.user?.new_email) {
      email = user.email;
      message = "Check your email to confirm the new address. Your other details are saved.";
    }
  }

  const { error } = await supabase.from("profiles").upsert({
    user_id: user.id,
    full_name: parsed.data.fullName,
    email,
    linkedin_url: blankToNull(parsed.data.linkedinUrl),
    location: blankToNull(parsed.data.location),
    portfolio_url: blankToNull(parsed.data.portfolioUrl),
    updated_at: new Date().toISOString(),
  });

  if (error) {
    return { error: "Your contact details couldn't be saved. Try again." };
  }

  revalidatePath("/", "layout");
  return { message };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/signin");
}

export async function deleteAccount(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin");
  }

  if (formData.get("confirm") !== "yes") {
    return { error: "Check the box to confirm you understand this can't be undone." };
  }

  if (!hasSecretKey()) {
    return {
      error: "Add SUPABASE_SECRET_KEY to .env.local on the server, then try again.",
    };
  }

  try {
    await deleteAuthUser(user.id);
  } catch {
    return { error: "The account could not be deleted. Try again." };
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/signin");
}
