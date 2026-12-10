const ladder = [
  ["helped", "assisted", "supported", "contributed", "aided"],
  ["worked", "collaborated", "participated", "joined"],
  ["designed", "built", "created", "wrote", "developed", "researched", "ran", "improved", "made"],
  ["led", "managed", "owned", "directed", "supervised", "headed"],
  ["defined", "established"],
];

const rank = new Map<string, number>();

for (const [index, verbs] of ladder.entries()) {
  for (const verb of verbs) {
    rank.set(verb, index);
  }
}

export function openingVerb(text: string) {
  return text.trim().toLowerCase().match(/^[a-z]+/)?.[0] ?? "";
}

export function verbIsStronger(original: string, adapted: string) {
  const from = rank.get(openingVerb(original));
  const to = rank.get(openingVerb(adapted));

  if (from === undefined || to === undefined) {
    return false;
  }

  return to > from;
}
