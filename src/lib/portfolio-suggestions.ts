import "server-only";

import { draftPortfolioBullets } from "@/agent/portfolioBullets";
import { getModel } from "@/agent/model";
import { createClient } from "@/lib/supabase/server";
import { looselyCovers } from "@/rules/fit-check";
import { acceptPortfolioBullet, bestPortfolioPassage, portfolioParagraphs } from "@/rules/portfolio-gaps";

export type PortfolioSuggestion = {
  id: string | null;
  gap: string;
  text: string;
  evidence: string;
  fileName: string;
};

export type PortfolioJob = {
  id: string;
  label: string;
};

export async function suggestPortfolio(userId: string, masterId: string, gaps: string[]) {
  const uniqueGaps = [...new Set(gaps.map((gap) => gap.trim()).filter(Boolean))].slice(0, 6);

  if (uniqueGaps.length === 0) {
    return { suggestions: [] as PortfolioSuggestion[], jobs: [] as PortfolioJob[] };
  }

  const supabase = await createClient();
  const [uploads, inferred, jobs] = await Promise.all([
    supabase
      .from("uploads")
      .select("file_name, parsed, kind, parse_status")
      .eq("user_id", userId)
      .eq("master_id", masterId)
      .eq("kind", "artifact")
      .in("parse_status", ["parsed", "saved"]),
    supabase.from("inferred_items").select("id, content, evidence").eq("user_id", userId).eq("master_id", masterId).eq("kind", "bullet"),
    supabase.from("jobs").select("id, title, company").eq("user_id", userId).eq("master_id", masterId).order("position"),
  ]);
  const sources = (uploads.data ?? [])
    .map((row) => ({
      fileName: row.file_name ?? "Portfolio",
      text: sourceText(row.parsed),
    }))
    .filter((row) => row.text.length > 0);
  const drafts = inferred.data ?? [];
  const suggestions: PortfolioSuggestion[] = [];
  const needed: { gap: string; passage: string; fileName: string; source: string }[] = [];

  for (const gap of uniqueGaps) {
    const existing = drafts.find((item) => looselyCovers(gap, item.content ?? "") || looselyCovers(gap, item.evidence ?? ""));

    if (existing?.content && existing.evidence) {
      suggestions.push({
        id: existing.id,
        gap,
        text: existing.content,
        evidence: existing.evidence,
        fileName: "Portfolio",
      });
      continue;
    }

    let best: { text: string; fileName: string; source: string } | null = null;

    for (const source of sources) {
      const passage = bestPortfolioPassage(gap, portfolioParagraphs(source.text));

      if (passage && (!best || passage.length > best.text.length)) {
        best = { text: passage, fileName: source.fileName, source: source.text };
      }
    }

    if (best) {
      needed.push({ gap, passage: best.text, fileName: best.fileName, source: best.source });
    }
  }

  if (needed.length > 0) {
    try {
      const model = await getModel(userId, "writer");
      const written = await draftPortfolioBullets(
        model,
        needed.map((item) => ({ gap: item.gap, passage: item.passage })),
      );

      for (const item of needed) {
        const match = written.find((bullet) => bullet.gap.trim().toLowerCase() === item.gap.toLowerCase());
        const text = acceptPortfolioBullet(match?.text ?? "", match?.evidence ?? "", item.source);

        if (!text || !match?.evidence) {
          suggestions.push({ id: null, gap: item.gap, text: "", evidence: item.passage, fileName: item.fileName });
          continue;
        }

        const inserted = await supabase
          .from("inferred_items")
          .insert({
            user_id: userId,
            master_id: masterId,
            kind: "bullet",
            content: text,
            evidence: match.evidence.trim(),
            position: suggestions.length,
          })
          .select("id")
          .single();

        suggestions.push({
          id: inserted.data?.id ?? null,
          gap: item.gap,
          text,
          evidence: match.evidence.trim(),
          fileName: item.fileName,
        });
      }
    } catch {
      for (const item of needed) {
        suggestions.push({ id: null, gap: item.gap, text: "", evidence: item.passage, fileName: item.fileName });
      }
    }
  }

  return {
    suggestions,
    jobs: (jobs.data ?? []).map((job) => ({
      id: job.id,
      label: [job.title, job.company].filter(Boolean).join(" at ") || "Job",
    })),
  };
}

function sourceText(parsed: unknown) {
  if (!parsed || typeof parsed !== "object" || !("sourceText" in parsed)) {
    return "";
  }

  const text = parsed.sourceText;
  return typeof text === "string" ? text : "";
}
