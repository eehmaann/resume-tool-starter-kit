import { contentWords } from "@/rules/fit-check";

export type StandoutPick = {
  bulletId: string;
  resumeId: string;
  masterText: string;
  adapted: boolean;
  label: string;
};

export type StandoutTheme = {
  theme: string;
  resumeIds: string[];
};

export type StandoutSuggestion = {
  id: string;
  kind: "no-result" | "reworded" | "unstated";
  bulletId: string;
  label: string;
  affected: number;
  total: number;
  message: string;
  theme: string;
};

export function hasResult(text: string) {
  return /~?\$?\d/.test(text);
}

export function standoutSuggestions(input: {
  picks: StandoutPick[];
  themes: StandoutTheme[];
  resumeCount: number;
  declined: string[];
}) {
  const declined = new Set(input.declined);
  const byBullet = new Map<string, StandoutPick[]>();

  for (const pick of input.picks) {
    const list = byBullet.get(pick.bulletId) ?? [];
    list.push(pick);
    byBullet.set(pick.bulletId, list);
  }

  const suggestions: StandoutSuggestion[] = [];

  for (const [bulletId, picks] of byBullet) {
    const resumes = uniqueResumes(picks);
    const sample = picks[0];

    if (!sample || resumes.length < 2) {
      continue;
    }

    const idFor = (kind: StandoutSuggestion["kind"], extra = "") =>
      `${kind}:${bulletId}:${extra}:${sample.masterText.trim().toLowerCase().slice(0, 80)}`;

    if (!hasResult(sample.masterText)) {
      suggestions.push({
        id: idFor("no-result"),
        kind: "no-result",
        bulletId,
        label: sample.label,
        affected: resumes.length,
        total: input.resumeCount,
        theme: "",
        message: `This bullet was picked for ${resumes.length} of your ${input.resumeCount} tailored resumes but has no result. Want to talk it through?`,
      });
    }

    const adapted = uniqueResumes(picks.filter((pick) => pick.adapted));

    if (adapted.length >= 2 && adapted.length * 2 >= resumes.length) {
      suggestions.push({
        id: idFor("reworded"),
        kind: "reworded",
        bulletId,
        label: sample.label,
        affected: adapted.length,
        total: input.resumeCount,
        theme: "",
        message: "This bullet gets reworded for most jobs. A clearer master version could help. Want to see one?",
      });
    }
  }

  for (const theme of input.themes) {
    const asked = [...new Set(theme.resumeIds)];

    if (asked.length < 2) {
      continue;
    }

    const words = contentWords(theme.theme).filter((word) => word.length >= 5);

    if (words.length === 0) {
      continue;
    }

    const askedSet = new Set(asked);

    for (const [bulletId, picks] of byBullet) {
      const onTheme = picks.filter((pick) => askedSet.has(pick.resumeId));
      const resumes = uniqueResumes(onTheme);
      const sample = onTheme[0];

      if (!sample || resumes.length < 2) {
        continue;
      }

      const said = words.some((word) => sample.masterText.toLowerCase().includes(word));

      if (said) {
        continue;
      }

      suggestions.push({
        id: `unstated:${bulletId}:${theme.theme.trim().toLowerCase()}:${sample.masterText.trim().toLowerCase().slice(0, 80)}`,
        kind: "unstated",
        bulletId,
        label: sample.label,
        affected: resumes.length,
        total: input.resumeCount,
        theme: theme.theme,
        message: `${asked.length} jobs asked for ${theme.theme}. Your ${sample.label} shows it, but a reader might miss it. Want to make it clearer?`,
      });
    }
  }

  return suggestions
    .filter((item) => !declined.has(item.id))
    .sort((a, b) => b.affected - a.affected || a.label.localeCompare(b.label))
    .slice(0, 6);
}

function uniqueResumes(picks: StandoutPick[]) {
  return [...new Set(picks.map((pick) => pick.resumeId))];
}
