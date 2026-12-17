const STOP = new Set(
  "a an the and or of to for in on with by from that this into over after before as at their its it was were be been is are had has have but not your you they them our we across".split(
    " ",
  ),
);

export type RepeatPrompt = {
  bulletId: string;
  otherId: string;
  label: string;
  otherLabel: string;
  otherText: string;
};

function tokens(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

function grams(words: string[]) {
  const phrases: string[] = [];

  for (let index = 0; index <= words.length - 4; index += 1) {
    phrases.push(words.slice(index, index + 4).join(" "));
  }

  return phrases;
}

export function findRepeatPairs(
  items: { id: string; text: string; label: string; skip: string[] }[],
): RepeatPrompt[] {
  const scored: { left: number; right: number; score: number }[] = [];

  for (let left = 0; left < items.length; left += 1) {
    for (let right = left + 1; right < items.length; right += 1) {
      const first = items[left];
      const second = items[right];

      if (first.skip.includes(second.id) || second.skip.includes(first.id)) {
        continue;
      }

      const score = wordingRepeats(first.text, second.text);

      if (score > 0) {
        scored.push({ left, right, score });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const used = new Set<string>();
  const pairs: RepeatPrompt[] = [];

  for (const pair of scored) {
    const first = items[pair.left];
    const second = items[pair.right];

    if (used.has(first.id) || used.has(second.id)) {
      continue;
    }

    used.add(first.id);
    used.add(second.id);
    pairs.push({
      bulletId: second.id,
      otherId: first.id,
      label: second.label,
      otherLabel: first.label,
      otherText: first.text,
    });
  }

  return pairs;
}

export function wordingRepeats(left: string, right: string) {
  const leftWords = tokens(left);
  const rightWords = tokens(right);

  if (leftWords.length < 4 || rightWords.length < 4) {
    return 0;
  }

  const leftGrams = new Set(grams(leftWords));
  const sharedGram = grams(rightWords).some((phrase) => leftGrams.has(phrase));
  const leftSet = new Set(leftWords);
  const shared = rightWords.filter((word) => leftSet.has(word));
  const union = new Set([...leftWords, ...rightWords]).size;
  const jaccard = union === 0 ? 0 : shared.length / union;

  if (sharedGram) {
    return 2;
  }

  if (jaccard >= 0.5 && shared.length >= 4) {
    return jaccard;
  }

  return 0;
}

export function jobMatchKey(company: string, title: string) {
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
  return `${normalize(company)}|${normalize(title)}`;
}
