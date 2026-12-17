"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { judgeAndCheck } from "@/agent/checkBullet";
import { readUpload } from "@/agent/parseUpload";
import { uploadDraftSchema, uploadEditsSchema } from "@/agent/schemas/upload";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable } from "@/lib/database-setup";
import type { ActionState } from "@/lib/forms";
import { readDocumentFile } from "@/lib/read-document";
import { readDecisions } from "@/lib/bullet-record";
import { createClient } from "@/lib/supabase/server";
import { blocksFromPlainText, chosenTitle, keptArtifact, withShownSkills, type UploadDraft, type UploadJob } from "@/rules/parse-resume";
import { jobMatchKey } from "@/rules/repeats";
import { readMonthYear } from "@/rules/upload-dates";

const uploadsSetupMessage =
  "Uploads are not set up yet. Run supabase/migrations/20261208180000_uploads.sql in the Supabase SQL editor, then reload.";

const MAX_BYTES = 8 * 1024 * 1024;

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/master");
  }

  return user;
}

function refresh(masterId: string) {
  revalidatePath("/master");
  revalidatePath(`/master/${masterId}`);
}

async function destination(masterId: string, jobId?: string) {
  const supabase = await createClient();
  const user = await requireUser();
  const { data } = await supabase
    .from("master_resumes")
    .select("is_default")
    .eq("id", masterId)
    .eq("user_id", user.id)
    .maybeSingle();
  const base = data?.is_default ? "/master" : `/master/${masterId}`;

  return jobId ? `${base}?job=${jobId}` : base;
}

export async function uploadDocument(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const checkAfter = formData.get("checkAfter") === "yes";
  const documentKind = formData.get("documentKind");
  const pasted = String(formData.get("text") ?? "");

  if (documentKind !== "resume" && documentKind !== "artifact") {
    return {
      error: "Say whether this is a resume or a portfolio, case study, or project write-up.",
    };
  }
  const file = formData.get("file");
  const supabase = await createClient();
  const owned = await supabase
    .from("master_resumes")
    .select("id")
    .eq("id", masterId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!owned.data) {
    return { error: "That master resume could not be found." };
  }

  let name = "Pasted text";
  let bytes: Uint8Array | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) {
      return { error: "This file is larger than 8 MB. Paste the text instead." };
    }

    const lower = file.name.toLowerCase();

    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx") && !lower.endsWith(".txt") && !lower.endsWith(".md")) {
      return { error: "Upload a PDF, a Word file, or a text file." };
    }

    name = file.name;
    bytes = new Uint8Array(await file.arrayBuffer());
  } else if (!pasted.trim()) {
    return { error: "Choose a file or paste the text." };
  } else if (pasted.length > 200_000) {
    return { error: "That text is too long. Split it into a smaller paste." };
  }

  let blocks;
  let text;

  try {
    if (bytes) {
      const read = await readDocumentFile(name, bytes);
      blocks = read.blocks;
      text = read.text;
    } else {
      text = pasted;
      blocks = blocksFromPlainText(pasted);
    }
  } catch {
    return { error: "This file could not be read. Paste the text instead." };
  }

  if (!text.trim()) {
    return { error: "This file has no text to read. Paste the text instead." };
  }

  const draft =
    documentKind === "artifact"
      ? keptArtifact(name, text)
      : await readUpload({
          userId: user.id,
          sourceName: name,
          blocks,
          sourceText: text,
          kind: "resume",
          knownSkillNames: await knownSkillNames(supabase, user.id, masterId),
        });
  const uploadId = crypto.randomUUID();
  let filePath: string | null = null;

  if (bytes) {
    filePath = await storeFile(user.id, uploadId, name, bytes);
  }

  const inserted = await supabase.from("uploads").insert({
    id: uploadId,
    user_id: user.id,
    master_id: masterId,
    file_path: filePath,
    file_name: name,
    kind: draft.kind,
    parse_status: draft.kind === "artifact" ? "saved" : "parsed",
    parsed: draft,
    check_after: draft.kind === "artifact" ? false : checkAfter,
  });

  if (inserted.error) {
    if (filePath) {
      await supabase.storage.from("uploads").remove([filePath]);
    }

    return {
      error: isMissingTable(inserted.error)
        ? uploadsSetupMessage
        : "The upload could not be saved for review. Try again.",
    };
  }

  if (draft.kind === "artifact") {
    refresh(masterId);
    redirect(`${await destination(masterId)}?kept=${encodeURIComponent(name)}`);
  }

  redirect(`/master/${masterId}/uploads/${uploadId}`);
}

async function knownSkillNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  masterId: string,
) {
  const knownSkills = await supabase.from("skills").select("name").eq("master_id", masterId).eq("user_id", userId);
  const waitingSkills = await supabase
    .from("inferred_items")
    .select("content")
    .eq("master_id", masterId)
    .eq("user_id", userId)
    .eq("kind", "skill");

  return [
    ...(knownSkills.data ?? []).map((skill) => skill.name),
    ...(waitingSkills.data ?? []).map((item) => item.content),
  ];
}

export async function discardUpload(formData: FormData) {
  const user = await requireUser();
  const uploadId = String(formData.get("uploadId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");
  const supabase = await createClient();
  const row = await supabase
    .from("uploads")
    .select("file_path, parse_status")
    .eq("id", uploadId)
    .eq("master_id", masterId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row.data || row.data.parse_status !== "parsed") {
    redirect(await destination(masterId));
  }

  if (row.data.file_path) {
    await supabase.storage.from("uploads").remove([row.data.file_path]);
  }

  await supabase.from("uploads").delete().eq("id", uploadId).eq("user_id", user.id);
  redirect(await destination(masterId));
}

export async function removeKeptPortfolio(formData: FormData) {
  const user = await requireUser();
  const uploadId = String(formData.get("uploadId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");
  const supabase = await createClient();
  const row = await supabase
    .from("uploads")
    .select("file_path, kind")
    .eq("id", uploadId)
    .eq("master_id", masterId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row.data || row.data.kind !== "artifact") {
    redirect(await destination(masterId));
  }

  if (row.data.file_path) {
    await supabase.storage.from("uploads").remove([row.data.file_path]);
  }

  await supabase.from("uploads").delete().eq("id", uploadId).eq("user_id", user.id).eq("kind", "artifact");
  refresh(masterId);
  redirect(await destination(masterId));
}

export async function saveUpload(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const uploadId = String(formData.get("uploadId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");
  const checkAfter = formData.get("checkAfter") === "yes";
  const supabase = await createClient();
  const row = await supabase
    .from("uploads")
    .select("parsed, parse_status, kind")
    .eq("id", uploadId)
    .eq("master_id", masterId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row.data) {
    return { error: "That upload could not be found." };
  }

  if (row.data.parse_status === "saved") {
    redirect(await destination(masterId));
  }

  const stored = uploadDraftSchema.safeParse(row.data.parsed);

  if (row.data.kind === "artifact" || (stored.success && stored.data.kind === "artifact")) {
    await supabase
      .from("uploads")
      .update({ parse_status: "saved", kind: "artifact", updated_at: new Date().toISOString() })
      .eq("id", uploadId)
      .eq("user_id", user.id);
    refresh(masterId);
    redirect(`${await destination(masterId)}?kept=${encodeURIComponent(stored.success ? stored.data.sourceName : "Portfolio")}`);
  }

  const edits = uploadEditsSchema.safeParse(readJson(formData.get("draft")));

  if (!stored.success || !edits.success) {
    return { error: "This upload could not be saved. Try the file again." };
  }

  const draft = withShownSkills({
    ...stored.data,
    ...edits.data,
    inferred: stored.data.inferred,
  });

  for (const job of draft.jobs) {
    if (!job.company.trim() || !chosenTitle(job).trim()) {
      return { error: "Each role needs a company and a title before it can be saved." };
    }
  }

  const saved = await writeDraft(user.id, masterId, uploadId, draft);

  if (saved.error) {
    return { error: saved.error };
  }

  if (checkAfter) {
    await checkAdded(user.id, saved.bullets);
  }

  await supabase
    .from("uploads")
    .update({
      parse_status: "saved",
      check_after: checkAfter,
      kind: draft.kind,
      updated_at: new Date().toISOString(),
    })
    .eq("id", uploadId)
    .eq("user_id", user.id);

  refresh(masterId);
  redirect(await destination(masterId, saved.firstJobId));
}

export async function answerRepeat(formData: FormData) {
  const user = await requireUser();
  const bulletId = String(formData.get("bulletId") ?? "");
  const otherId = String(formData.get("otherId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");
  const choice = formData.get("choice") === "same" ? "same" : "different";
  const supabase = await createClient();
  const rows = await supabase
    .from("bullets")
    .select("id, decisions")
    .in("id", [bulletId, otherId])
    .eq("user_id", user.id);

  if ((rows.data ?? []).length !== 2) {
    return;
  }

  if (choice === "same") {
    await supabase.from("bullets").delete().eq("id", bulletId).eq("user_id", user.id);
  } else {
    const current = rows.data?.find((row) => row.id === bulletId);
    const decisions = {
      ...readDecisions(current?.decisions),
      repeat: { otherId, choice: "different" as const },
    };
    await supabase
      .from("bullets")
      .update({ decisions, updated_at: new Date().toISOString() })
      .eq("id", bulletId)
      .eq("user_id", user.id);
  }

  refresh(masterId);
}

export async function addInferredItems(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const jobId = String(formData.get("jobId") ?? "");
  const ids = formData.getAll("itemId").map(String).filter(Boolean);
  const supabase = await createClient();

  if (ids.length === 0) {
    return { error: "Choose at least one item to add." };
  }

  const items = await supabase
    .from("inferred_items")
    .select("id, kind, content, evidence, upload_id, job_id")
    .in("id", ids)
    .eq("master_id", masterId)
    .eq("user_id", user.id);

  if (items.error || !items.data?.length) {
    return {
      error: isMissingTable(items.error)
        ? uploadsSetupMessage
        : "Those items could not be added. Try again.",
    };
  }

  const needsJob = items.data.some((item) => item.kind === "bullet" && !item.job_id && !jobId);

  if (needsJob) {
    return { error: "Choose the job a draft bullet belongs to." };
  }

  for (const item of items.data) {
    if (item.kind === "skill") {
      const added = await addInferredSkill(user.id, masterId, item);

      if (added) {
        return { error: added };
      }
    } else {
      const parent = item.job_id || jobId;
      const position = await nextBulletPosition(parent, user.id);
      const inserted = await supabase.from("bullets").insert({
        user_id: user.id,
        job_id: parent,
        text: item.content,
        is_honor: false,
        status: "review",
        version: 1,
        source: "upload",
        position,
      });

      if (inserted.error) {
        return { error: "A draft bullet could not be added. Try again." };
      }
    }

    await supabase.from("inferred_items").delete().eq("id", item.id).eq("user_id", user.id);
  }

  refresh(masterId);
  return { message: ids.length === 1 ? "Added." : "Added the selected items." };
}

export async function removeInferredItems(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const ids = formData.getAll("itemId").map(String).filter(Boolean);
  const supabase = await createClient();

  if (ids.length === 0) {
    return { error: "Choose at least one item to delete." };
  }

  const removed = await supabase
    .from("inferred_items")
    .delete()
    .in("id", ids)
    .eq("master_id", masterId)
    .eq("user_id", user.id);

  if (removed.error) {
    return {
      error: isMissingTable(removed.error)
        ? uploadsSetupMessage
        : "Those items could not be deleted. Try again.",
    };
  }

  refresh(masterId);
  return { message: ids.length === 1 ? "Deleted." : "Deleted the selected items." };
}

async function addInferredSkill(
  userId: string,
  masterId: string,
  item: { id: string; content: string; evidence: string; upload_id: string | null },
) {
  const supabase = await createClient();
  const existing = await supabase
    .from("skills")
    .select("id, name, state")
    .eq("master_id", masterId)
    .eq("user_id", userId);
  const found = (existing.data ?? []).find(
    (skill) => skill.name.trim().toLowerCase() === item.content.trim().toLowerCase(),
  );
  let skillId = found?.id;

  if (!skillId) {
    const position = await nextPosition("skills", masterId, userId);
    const inserted = await supabase
      .from("skills")
      .insert({
        user_id: userId,
        master_id: masterId,
        name: item.content.trim(),
        state: "shown",
        position,
      })
      .select("id")
      .single();

    if (inserted.error || !inserted.data) {
      return "That skill could not be added. Try again.";
    }

    skillId = inserted.data.id;
  } else if (found?.state !== "shown") {
    await supabase.from("skills").update({ state: "shown", updated_at: new Date().toISOString() }).eq("id", skillId);
  }

  const bulletId = await evidenceBullet(userId, masterId, item.evidence);
  await supabase.from("skill_evidence").insert({
    user_id: userId,
    skill_id: skillId,
    bullet_id: bulletId,
    upload_id: item.upload_id,
    note: item.evidence,
  });

  return null;
}

async function writeDraft(userId: string, masterId: string, uploadId: string, draft: UploadDraft) {
  const supabase = await createClient();
  const existing = await supabase
    .from("jobs")
    .select("id, company, title, company_context, start_date, end_date, is_current, position")
    .eq("master_id", masterId)
    .eq("user_id", userId);
  const added: { id: string; text: string; title: string; isHonor: boolean }[] = [];
  let firstJobId: string | undefined;
  let jobPosition = Math.max(-1, ...(existing.data ?? []).map((job) => job.position)) + 1;

  if (existing.error) {
    return { error: "The master resume could not be updated. Try again.", bullets: added, firstJobId };
  }

  for (const job of draft.jobs) {
    const title = chosenTitle(job);
    const dates = savedDates(job);
    const match = (existing.data ?? []).find(
      (row) => jobMatchKey(row.company, row.title) === jobMatchKey(job.company, title),
    );
    let jobId = match?.id;

    if (match) {
      const patch: Record<string, string | boolean | null> = {};

      if (!match.company_context && job.companyContext.trim()) {
        patch.company_context = job.companyContext.trim();
      }

      if (!match.start_date && dates.start_date) {
        patch.start_date = dates.start_date;
      }

      if (!match.is_current && !match.end_date && dates.end_date) {
        patch.end_date = dates.end_date;
      }

      if (!match.is_current && !match.end_date && dates.is_current) {
        patch.is_current = true;
      }

      if (Object.keys(patch).length > 0) {
        await supabase
          .from("jobs")
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq("id", match.id)
          .eq("user_id", userId);
      }
    } else {
      const inserted = await supabase
        .from("jobs")
        .insert({
          user_id: userId,
          master_id: masterId,
          company: job.company.trim(),
          title,
          start_date: dates.start_date,
          end_date: dates.end_date,
          is_current: dates.is_current,
          kind: job.kind,
          company_context: job.companyContext.trim(),
          position: jobPosition,
        })
        .select("id")
        .single();
      jobPosition += 1;

      if (inserted.error || !inserted.data) {
        return { error: "A role could not be saved. Try again.", bullets: added, firstJobId };
      }

      jobId = inserted.data.id;
    }

    firstJobId ??= jobId;
    const wrote = await insertBullets(
      userId,
      "job_id",
      jobId!,
      bulletsForSave(job).map((bullet) => ({ ...bullet, title })),
    );

    if (wrote.error) {
      return { error: wrote.error, bullets: added, firstJobId };
    }

    added.push(...wrote.bullets);
  }

  let educationPosition = await nextPosition("education", masterId, userId);
  let firstEducationId: string | null = null;

  for (const item of draft.education) {
    if (!item.school.trim()) {
      continue;
    }

    const current = await supabase
      .from("education")
      .select("id, school, degree, field")
      .eq("master_id", masterId)
      .eq("user_id", userId);
    const match = (current.data ?? []).find(
      (row) =>
        row.school.trim().toLowerCase() === item.school.trim().toLowerCase() &&
        row.degree.trim().toLowerCase() === item.degree.trim().toLowerCase() &&
        row.field.trim().toLowerCase() === item.field.trim().toLowerCase(),
    );
    let educationId = match?.id ?? null;

    if (!educationId) {
      const inserted = await supabase
        .from("education")
        .insert({
          user_id: userId,
          master_id: masterId,
          school: item.school.trim(),
          degree: item.degree.trim(),
          field: item.field.trim(),
          position: educationPosition,
        })
        .select("id")
        .single();
      educationPosition += 1;

      if (inserted.error || !inserted.data) {
        return { error: "Education could not be saved. Try again.", bullets: added, firstJobId };
      }

      educationId = inserted.data.id;
    }

    firstEducationId ??= educationId;
    const honors = [...item.honors, ...(firstEducationId === educationId ? draft.honors : [])];
    const wrote = await insertBullets(
      userId,
      "education_id",
      educationId,
      honors
        .filter((honor) => honor.text.trim())
        .map((honor) => ({ text: honor.text.trim(), isHonor: true, title: item.school })),
    );

    if (wrote.error) {
      return { error: wrote.error, bullets: added, firstJobId };
    }

    added.push(...wrote.bullets);
  }

  const skills = await supabase.from("skills").select("id, name, state").eq("master_id", masterId).eq("user_id", userId);
  const waiting = await supabase
    .from("inferred_items")
    .select("kind, content")
    .eq("master_id", masterId)
    .eq("user_id", userId);
  const takenSkills = new Set<string>();
  const takenBullets = new Set<string>();

  for (const row of skills.data ?? []) {
    takenSkills.add(row.name.trim().toLowerCase());
  }

  for (const row of waiting.data ?? []) {
    const key = row.content.trim().toLowerCase();

    if (!key) {
      continue;
    }

    if (row.kind === "skill") {
      takenSkills.add(key);
    } else {
      takenBullets.add(key);
    }
  }

  let skillPosition = await nextPosition("skills", masterId, userId);

  if (!skills.error) {
    for (const skill of draft.skills) {
      const name = skill.name.trim();
      const key = name.toLowerCase();

      if (!name) {
        continue;
      }

      const found = (skills.data ?? []).find((row) => row.name.trim().toLowerCase() === key);

      if (found || takenSkills.has(key)) {
        if (found && found.state !== "shown" && skill.shownInBullet) {
          await supabase.from("skills").update({ state: "shown", updated_at: new Date().toISOString() }).eq("id", found.id);
        }

        takenSkills.add(key);
        continue;
      }

      await supabase.from("skills").insert({
        user_id: userId,
        master_id: masterId,
        name,
        state: skill.shownInBullet ? "shown" : "listed not yet shown",
        position: skillPosition,
      });
      takenSkills.add(key);
      skillPosition += 1;
    }
  }

  let inferredPosition = await nextPosition("inferred_items", masterId, userId);

  for (const item of draft.inferred) {
    const content = item.content.trim();
    const key = content.toLowerCase();

    if (!content || !item.evidence.trim()) {
      continue;
    }

    if (item.kind === "skill" ? takenSkills.has(key) : takenBullets.has(key)) {
      continue;
    }

    await supabase.from("inferred_items").insert({
      user_id: userId,
      master_id: masterId,
      upload_id: uploadId,
      kind: item.kind,
      content,
      evidence: item.evidence.trim(),
      position: inferredPosition,
    });

    if (item.kind === "skill") {
      takenSkills.add(key);
    } else {
      takenBullets.add(key);
    }

    inferredPosition += 1;
  }

  return { error: null, bullets: added, firstJobId };
}

function bulletsForSave(job: UploadJob) {
  if (job.splitOriginal && job.splitConfirmed === null) {
    return [
      ...job.bullets.filter((bullet) => !bullet.fromSplit && bullet.text.trim()).map(plainBullet),
      { text: job.splitOriginal.trim(), isHonor: false },
    ];
  }

  return job.bullets.filter((bullet) => bullet.text.trim()).map(plainBullet);
}

function plainBullet(bullet: { text: string; isHonor: boolean }) {
  return { text: bullet.text.trim(), isHonor: bullet.isHonor };
}

function savedDates(job: UploadJob) {
  const start = readMonthYear(job.startText);
  const end = readMonthYear(job.endText);

  return {
    start_date: start.unclear ? null : start.iso,
    end_date: end.current || end.unclear ? null : end.iso,
    is_current: end.current,
  };
}

async function insertBullets(
  userId: string,
  parent: "job_id" | "education_id",
  parentId: string,
  bullets: { text: string; isHonor: boolean; title: string }[],
) {
  const supabase = await createClient();
  const added: { id: string; text: string; title: string; isHonor: boolean }[] = [];
  let position = await nextBulletPosition(parentId, userId);

  for (const bullet of bullets) {
    const inserted = await supabase
      .from("bullets")
      .insert({
        user_id: userId,
        [parent]: parentId,
        text: bullet.text,
        is_honor: bullet.isHonor,
        status: "review",
        version: 1,
        source: "upload",
        position,
      })
      .select("id")
      .single();
    position += 1;

    if (inserted.error || !inserted.data) {
      return { error: "A bullet could not be saved. Try again.", bullets: added };
    }

    added.push({ id: inserted.data.id, text: bullet.text, title: bullet.title, isHonor: bullet.isHonor });
  }

  return { error: null, bullets: added };
}

async function checkAdded(
  userId: string,
  bullets: { id: string; text: string; title: string; isHonor: boolean }[],
) {
  const supabase = await createClient();

  for (let index = 0; index < bullets.length; index += 4) {
    await Promise.all(
      bullets.slice(index, index + 4).map(async (bullet) => {
        const check = await judgeAndCheck({
          userId,
          text: bullet.text,
          isHonor: bullet.isHonor,
          confidential: false,
          title: bullet.title,
          decisions: {},
        });
        await supabase
          .from("bullets")
          .update({
            check_result: check,
            status: check.status,
            accomplishment_types: check.accomplishmentTypes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", bullet.id)
          .eq("user_id", userId);
      }),
    );
  }
}

async function evidenceBullet(userId: string, masterId: string, evidence: string) {
  const supabase = await createClient();
  const jobs = await supabase.from("jobs").select("id").eq("master_id", masterId).eq("user_id", userId);
  const ids = (jobs.data ?? []).map((job) => job.id);

  if (ids.length === 0) {
    return null;
  }

  const bullets = await supabase.from("bullets").select("id, text").in("job_id", ids).eq("user_id", userId);
  const match = (bullets.data ?? []).find(
    (bullet) => bullet.text.includes(evidence) || evidence.includes(bullet.text),
  );

  return match?.id ?? null;
}

async function nextBulletPosition(parentId: string, userId: string) {
  const supabase = await createClient();
  const jobBullets = await supabase
    .from("bullets")
    .select("position")
    .eq("job_id", parentId)
    .eq("user_id", userId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const educationBullets = await supabase
    .from("bullets")
    .select("position")
    .eq("education_id", parentId)
    .eq("user_id", userId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  return Math.max(jobBullets.data?.position ?? -1, educationBullets.data?.position ?? -1) + 1;
}

async function nextPosition(table: "education" | "skills" | "inferred_items", masterId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from(table)
    .select("position")
    .eq("master_id", masterId)
    .eq("user_id", userId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data?.position ?? -1) + 1;
}

async function storeFile(userId: string, uploadId: string, name: string, bytes: Uint8Array) {
  const supabase = await createClient();
  const path = `${userId}/${uploadId}/${safeName(name)}`;
  const { error } = await supabase.storage.from("uploads").upload(path, new Blob([Buffer.from(bytes)]), {
    contentType: contentType(name),
    upsert: false,
  });

  return error ? null : path;
}

function contentType(name: string) {
  const lower = name.toLowerCase();

  if (lower.endsWith(".pdf")) {
    return "application/pdf";
  }

  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  return "text/plain";
}

function safeName(name: string) {
  const cleaned = name.replace(/[^\w.\- ()]+/g, "").slice(0, 120);
  return cleaned || "upload";
}

function readJson(value: FormDataEntryValue | null) {
  if (typeof value !== "string") {
    return null;
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
