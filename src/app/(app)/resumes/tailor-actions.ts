"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeSummary } from "@/agent/tailor";
import { getModel } from "@/agent/model";
import { describeProviderFailure, type ProviderFailure } from "@/agent/errors";
import { APICallError } from "ai";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable } from "@/lib/database-setup";
import { getAiSettingsRecord } from "@/lib/ai-settings";
import { loadJobProfile } from "@/lib/job-data";
import { applyApprovedFixes, rescoreTailored, runTailoring } from "@/lib/run-tailor";
import { createClient } from "@/lib/supabase/server";
import { readAiSecret } from "@/lib/supabase/admin";
import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { contentWords } from "@/rules/fit-check";
import { isPatternStrength, isVaguePatternName, ensureResultSentence, limitSummaryResults, resumePatterns, skillNames, summaryProblems, normalizeSummary, patternLabel } from "@/rules/tailor";

const STALE_MS = 4 * 60 * 1000;

export async function ensureTailoredResume(userId: string, profileId: string) {
  const user = await getSignedInUser();

  if (!user || user.id !== userId) {
    redirect("/signin?next=/resumes");
  }

  const loaded = await loadJobProfile(userId, profileId);

  if (loaded.setup) {
    return { setup: "profiles" as const };
  }

  if (!loaded.profile || loaded.profile.purpose !== "application") {
    return { missing: true as const };
  }

  const supabase = await createClient();
  const existing = await supabase
    .from("tailored_resumes")
    .select("id")
    .eq("user_id", userId)
    .eq("job_profile_id", profileId)
    .maybeSingle();

  if (existing.error) {
    return isMissingTable(existing.error)
      ? { setup: "tailored" as const }
      : { error: "Tailored resumes could not be loaded. Try again." };
  }

  if (existing.data) {
    return { resumeId: existing.data.id as string };
  }

  const profile = loaded.profile;
  const name = profile.name.trim() || [profile.title, profile.company].filter(Boolean).join(" at ") || "Tailored resume";
  const inserted = await supabase
    .from("tailored_resumes")
    .insert({
      user_id: userId,
      master_id: profile.masterId,
      job_profile_id: profileId,
      name: name.slice(0, 120),
      status: "Not applied yet",
      summary: "",
      strengths: [],
      content: {},
      remaining: [],
      run_state: "idle",
    })
    .select("id")
    .single();

  if (inserted.error || !inserted.data) {
    return isMissingTable(inserted.error)
      ? { setup: "tailored" as const }
      : { error: "The tailored resume could not be created. Try again." };
  }

  return { resumeId: inserted.data.id as string };
}

export async function launchTailoring(userId: string, resumeId: string) {
  const user = await getSignedInUser();

  if (!user || user.id !== userId) {
    return { error: "You need to be signed in." };
  }

  const settings = await getAiSettingsRecord(userId);

  if (!settings?.apiKeySecretId || !settings.verifiedAt) {
    return { error: "Add your own model in AI settings." };
  }

  const supabase = await createClient();
  const current = await supabase
    .from("tailored_resumes")
    .select("id, run_state, updated_at")
    .eq("id", resumeId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!current.data) {
    return { error: "This tailored resume could not be found." };
  }

  if (current.data.run_state === "done" || current.data.run_state === "stopped") {
    return {};
  }

  const updatedAt = new Date(current.data.updated_at ?? 0).getTime();
  const fresh = current.data.run_state === "running" && Date.now() - updatedAt < STALE_MS;

  if (fresh) {
    return {};
  }

  let writer;
  let evaluator;

  try {
    writer = await getModel(userId, "writer");
    evaluator = await getModel(userId, "evaluator");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Add your own model in AI settings.";
    return { error: message };
  }

  const secret = await readAiSecret(userId, settings.apiKeySecretId);
  const cutoff = new Date(Date.now() - STALE_MS).toISOString();
  const locked = await supabase
    .from("tailored_resumes")
    .update({
      run_state: "running",
      provider: settings.provider,
      model: settings.model,
      updated_at: new Date().toISOString(),
    })
    .eq("id", resumeId)
    .eq("user_id", userId)
    .or(`run_state.eq.idle,run_state.eq.error,and(run_state.eq.running,updated_at.lt."${cutoff}")`)
    .select("id");

  if (!locked.data?.length) {
    return {};
  }

  const provider = settings.provider;
  const model = settings.model;
  const evaluatorModel = settings.evaluatorModel || settings.model;

  after(() =>
    runTailoring({
      userId,
      resumeId,
      writer,
      evaluator,
      provider,
      model,
      evaluatorModel,
      secret,
    }),
  );

  return {};
}

export async function stopTailoring(formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");

  if (!user || !resumeId) {
    return;
  }

  const supabase = await createClient();
  await supabase
    .from("tailored_resumes")
    .update({ run_state: "stopped", updated_at: new Date().toISOString() })
    .eq("id", resumeId)
    .eq("user_id", user.id)
    .eq("run_state", "running");
  revalidatePath(`/resumes/${resumeId}/progress`);
}

export async function resumeTailoring(formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");

  if (!user || !resumeId) {
    return;
  }

  const supabase = await createClient();
  await supabase
    .from("tailored_resumes")
    .update({ run_state: "idle", updated_at: new Date().toISOString() })
    .eq("id", resumeId)
    .eq("user_id", user.id)
    .in("run_state", ["stopped", "error"]);
  await launchTailoring(user.id, resumeId);
  revalidatePath(`/resumes/${resumeId}/progress`);
}

export async function rewriteSummary(_previous: { error?: string } | null, formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const picked = formData.getAll("strength").map(String);

  if (!user) {
    return { error: "You need to be signed in." };
  }

  if (picked.length < 1 || picked.length > 3) {
    return { error: "Pick up to 3 patterns." };
  }

  const supabase = await createClient();
  const resume = await supabase.from("tailored_resumes").select("id, summary, strengths, content, job_profile_id, run_state").eq("id", resumeId).eq("user_id", user.id).maybeSingle();

  if (!resume.data) {
    return { error: "This tailored resume could not be found." };
  }

  if (resume.data.run_state === "running") {
    return { error: "Wait until tailoring finishes, then rewrite the summary." };
  }

  const strengths = Array.isArray(resume.data.strengths) ? resume.data.strengths : [];
  const profile = await loadJobProfile(user.id, resume.data.job_profile_id);

  if (!profile.profile) {
    return { error: "The job profile could not be loaded." };
  }

  const jobs = resume.data.content && typeof resume.data.content === "object" ? (resume.data.content as { jobs?: { company?: string; bullets?: { id?: string; sourceText?: string; text?: string }[] }[] }).jobs ?? [] : [];
  const stored = strengths.filter((item) => item && typeof item === "object" && picked.includes(String((item as { id?: string }).id)));
  const storedPatterns = stored.filter((item) => {
    const evidence = (item as { evidence?: { bulletId?: string }[] }).evidence ?? [];
    return isPatternStrength({ evidence: evidence.flatMap((piece) => (piece.bulletId ? [{ bulletId: piece.bulletId }] : [])) });
  });
  const derived = resumePatterns(jobs.map((job) => ({
    company: job.company ?? "",
    bullets: (job.bullets ?? []).flatMap((bullet) => (bullet.id ? [{ id: bullet.id, text: bullet.text ?? "", sourceText: bullet.sourceText }] : [])),
  })));
  const selected = storedPatterns.length === picked.length
    ? storedPatterns
    : derived.filter((item) => picked.includes(item.id));

  if (selected.length !== picked.length) {
    return { error: "Pick a pattern that shows up in more than one bullet." };
  }
  const sources = jobs.flatMap((job) => (job.bullets ?? []).map((bullet) => bullet.sourceText || bullet.text || ""));

  try {
    const identity = profile.profile.title.trim();

    if (!identity) {
      return { error: "This job description has no title, and this master resume has no target title. Add the job title, then rewrite the summary." };
    }

    const model = await getModel(user.id, "writer");
    const themes = [...profile.profile.themes]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3)
      .map((theme) => theme.work)
      .filter(Boolean)
      .join("; ");
    const strengthText = selected
      .map((item) => {
        const strength = item as { name?: string; kind?: string; fit?: string; evidence?: { quote?: string }[] };
        const label = patternLabel(strength.name ?? "");
        const heading = label && !isVaguePatternName(label) ? label : "Pattern in the quotes";
        return `${heading} (${strength.kind ?? "pattern"}): ${strength.fit ?? ""}\n${(strength.evidence ?? []).map((piece) => piece.quote ?? "").join("\n")}`;
      })
      .join("\n\n");
    const skills = profile.profile.skills.flatMap(skillNames);
    const strengthNames = selected
      .map((item) => patternLabel((item as { name?: string }).name ?? ""))
      .filter((name) => name && !isVaguePatternName(name));
    const extra = {
      themes: themes.split("; ").filter(Boolean),
      skills,
      posting: profile.profile.sourceText,
      sources,
      targetTitle: profile.profile.title,
      strengthNames,
    };
    const companies = [profile.profile.company].filter((company) => company.trim().length > 2);
    let written = await writeSummary(
      model,
      strengthText,
      skills.join(", "),
      profile.profile.likelyProblems[0]?.problem || "Not stated",
      identity,
      themes,
    );
    let summary = ensureResultSentence(
      limitSummaryResults(stripUngivenNumbers(normalizeSummary(written.sentences), sources).text),
      sources,
      companies,
    );
    let problems = summaryProblems(summary, companies, contentWords(identity), extra);

    if (problems.length > 0) {
      written = await writeSummary(
        model,
        strengthText,
        skills.join(", "),
        profile.profile.likelyProblems[0]?.problem || "Not stated",
        identity,
        themes,
        problems.join(" "),
      );
      summary = ensureResultSentence(
        limitSummaryResults(stripUngivenNumbers(normalizeSummary(written.sentences), sources).text),
        sources,
        companies,
      );
      problems = summaryProblems(summary, companies, contentWords(identity), extra);
    }

    if (problems.length > 0) {
      return { error: problems[0] };
    }
    const nextStrengths = (storedPatterns.length === picked.length ? strengths : derived).map((item) => {
      const strength = item as { id?: string };
      return { ...strength, chosen: picked.includes(String(strength.id)) };
    });
    const saved = await supabase
      .from("tailored_resumes")
      .update({ summary, strengths: nextStrengths, updated_at: new Date().toISOString() })
      .eq("id", resumeId)
      .eq("user_id", user.id);

    if (saved.error) {
      return { error: "The summary could not be saved. Try again." };
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Add your own model in AI settings.") {
      return { error: error.message };
    }

    const failure: ProviderFailure = APICallError.isInstance(error)
      ? { name: error.name, statusCode: error.statusCode, message: error.message }
      : error instanceof Error
        ? { name: error.name, message: error.message }
        : {};
    return { error: describeProviderFailure(failure, "") };
  }

  revalidatePath(`/resumes/${resumeId}`);
  revalidatePath(`/resumes/${resumeId}/strengths`);
  redirect(`/resumes/${resumeId}/strengths`);
}

export async function recheckScore(_previous: { error?: string } | null, formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");

  if (!user) {
    return { error: "You need to be signed in." };
  }

  const supabase = await createClient();
  const resume = await supabase.from("tailored_resumes").select("id, run_state").eq("id", resumeId).eq("user_id", user.id).maybeSingle();

  if (!resume.data) {
    return { error: "This tailored resume could not be found." };
  }

  if (resume.data.run_state === "running") {
    return { error: "Wait until tailoring finishes, then recheck the score." };
  }

  try {
    const model = await getModel(user.id, "evaluator");
    const settings = await getAiSettingsRecord(user.id);
    await rescoreTailored({
      userId: user.id,
      resumeId,
      evaluator: model,
      provider: settings?.provider ?? "",
      model: settings?.evaluatorModel || settings?.model || "",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Add your own model in AI settings.") {
      return { error: error.message };
    }

    if (error instanceof Error && error.message === "The score could not be saved. Try again.") {
      return { error: error.message };
    }

    const failure: ProviderFailure = APICallError.isInstance(error)
      ? { name: error.name, statusCode: error.statusCode, message: error.message }
      : error instanceof Error
        ? { name: error.name, message: error.message }
        : {};
    return { error: describeProviderFailure(failure, "") };
  }

  revalidatePath(`/resumes/${resumeId}`);
  redirect(`/resumes/${resumeId}`);
}

export async function useScoreNotes(_previous: { error?: string } | null, formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const area = String(formData.get("area") ?? "");

  if (!user) {
    return { error: "You need to be signed in." };
  }

  if (!["all", "notes", "fit", "strength", "differentiation", "clarity", "skim"].includes(area)) {
    return { error: "That note could not be used." };
  }

  const supabase = await createClient();
  const resume = await supabase.from("tailored_resumes").select("id, run_state").eq("id", resumeId).eq("user_id", user.id).maybeSingle();

  if (!resume.data) {
    return { error: "This tailored resume could not be found." };
  }

  if (resume.data.run_state === "running") {
    return { error: "Wait until tailoring finishes, then use a note." };
  }

  try {
    const model = await getModel(user.id, "writer");
    await applyApprovedFixes({
      userId: user.id,
      resumeId,
      writer: model,
      area,
      detail: String(formData.get("detail") ?? ""),
    });
  } catch (error) {
    if (error instanceof Error && (error.message === "Add your own model in AI settings." || error.message === "There is no note to use." || error.message === "The resume could not be saved. Try again." || error.message === "That note did not change this tailored resume. Add a detail if the note asks for a fact you have.")) {
      return { error: error.message };
    }

    const failure: ProviderFailure = APICallError.isInstance(error)
      ? { name: error.name, statusCode: error.statusCode, message: error.message }
      : error instanceof Error
        ? { name: error.name, message: error.message }
        : {};
    return { error: describeProviderFailure(failure, "") };
  }

  revalidatePath(`/resumes/${resumeId}`);
  redirect(`/resumes/${resumeId}?score=used`);
}
