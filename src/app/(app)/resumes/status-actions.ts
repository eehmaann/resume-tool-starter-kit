"use server";

import { revalidatePath } from "next/cache";
import { getSignedInUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isApplicationStatus } from "@/rules/tracking";

export async function updateStatus(formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!user || !isApplicationStatus(status)) {
    return;
  }

  const supabase = await createClient();
  await supabase.from("tailored_resumes").update({ status, updated_at: new Date().toISOString() }).eq("id", resumeId).eq("user_id", user.id);
  revalidatePath("/");
  revalidatePath("/resumes");
  revalidatePath(`/resumes/${resumeId}`);
}
