import "server-only";

import { generateText, Output } from "ai";
import { searchCompany } from "@/agent/company-search";
import { describeProviderFailure } from "@/agent/errors";
import { writerContext } from "@/agent/model";
import { researchCompanyPrompt } from "@/agent/prompts/researchCompany";
import { companyResearchSchema } from "@/agent/schemas/job-profile";
import { keepFacts, type CompanyCandidate, type CompanyFact } from "@/rules/job-profile";

export type CompanyResearch = {
  status: "facts" | "choose" | "skipped" | "error";
  facts: CompanyFact[];
  companies: CompanyCandidate[];
  note: string | null;
};

const noName =
  "This posting doesn't name the company, so I skipped company research. The fit check and tailoring still work from the posting itself.";

export async function researchCompany(userId: string, company: string, clues: string): Promise<CompanyResearch> {
  if (!company.trim()) {
    return { status: "skipped", facts: [], companies: [], note: noName };
  }

  try {
    const writer = await writerContext(userId);
    const found = await searchCompany(
      writer.model,
      writer.searchTools,
      writer.searchKey,
      `${company}. ${clues}`.slice(0, 500),
    );

    if (found.note || found.hits.length === 0) {
      return {
        status: "skipped",
        facts: [],
        companies: [],
        note: found.note ?? "I couldn't find dated sources for this company, so company research was skipped.",
      };
    }

    const sources = found.hits
      .map((hit) => `${hit.url} | ${hit.title} | ${hit.date || "no date"} | ${hit.snippet}`)
      .join("\n");
    const result = await generateText({
      model: writer.model,
      output: Output.object({ schema: companyResearchSchema }),
      prompt: researchCompanyPrompt
        .replace("{company}", company)
        .replace("{clues}", clues.slice(0, 2_000) || "None")
        .replace("{sources}", sources.slice(0, 12_000)),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(60_000),
    });
    const parsed = companyResearchSchema.parse(result.output);
    const companies = parsed.companies
      .map((item) => ({
        name: item.name.trim(),
        place: item.place.trim(),
        description: item.description.trim(),
      }))
      .filter((item) => item.name);

    if (companies.length > 1) {
      return { status: "choose", facts: [], companies, note: null };
    }

    const facts = keepFacts(parsed.facts, found.hits).slice(0, 8);

    if (facts.length === 0) {
      return {
        status: "skipped",
        facts: [],
        companies,
        note: "I found pages about this company, but none had a source and a date I could keep.",
      };
    }

    return { status: "facts", facts, companies, note: null };
  } catch (error) {
    return {
      status: "error",
      facts: [],
      companies: [],
      note: describeProviderFailure(error instanceof Error ? { name: error.name, message: error.message } : {}, ""),
    };
  }
}
