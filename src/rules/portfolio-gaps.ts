import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { contentWords, looselyCovers } from "@/rules/fit-check";
import { containsWording } from "@/rules/parse-resume";

export function portfolioParagraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph.length >= 80 && paragraph.length <= 900);
}

export function bestPortfolioPassage(gap: string, paragraphs: string[]) {
  const words = contentWords(gap);

  if (words.length === 0) {
    return "";
  }

  let best = "";
  let bestScore = 0;

  for (const paragraph of paragraphs) {
    const hay = paragraph.toLowerCase();
    const hits = words.filter((word) => hay.includes(word));
    const ratio = hits.length / words.length;
    const covered = looselyCovers(gap, paragraph);
    const score = covered ? hits.length + 2 : hits.length >= 2 && ratio >= 0.34 ? hits.length : 0;

    if (score > bestScore) {
      best = paragraph;
      bestScore = score;
    }
  }

  return best;
}

export function acceptPortfolioBullet(text: string, evidence: string, source: string) {
  const quote = evidence.trim();
  const draft = text.trim();

  if (!draft || !quote || !containsWording(source, quote)) {
    return "";
  }

  const stripped = stripUngivenNumbers(draft, [quote]);

  if (!stripped.text || stripped.removed.length > 0) {
    return "";
  }

  return stripped.text;
}
