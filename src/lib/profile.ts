import "server-only";

import { databaseSetupMessage, isMissingTable } from "@/lib/database-setup";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  fullName: string;
  email: string;
  linkedinUrl: string;
  location: string;
  portfolioUrl: string;
};

export async function getProfile(userId: string): Promise<{
  profile: Profile | null;
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, email, linkedin_url, location, portfolio_url")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) {
      return { profile: null, error: databaseSetupMessage };
    }

    return {
      profile: null,
      error: "Your contact details couldn't be loaded. Try again.",
    };
  }

  if (!data) {
    return { profile: null, error: null };
  }

  return {
    profile: {
      fullName: data.full_name ?? "",
      email: data.email ?? "",
      linkedinUrl: data.linkedin_url ?? "",
      location: data.location ?? "",
      portfolioUrl: data.portfolio_url ?? "",
    },
    error: null,
  };
}
