export type NamedSkill = {
  name: string;
  evidence: string;
};

export function keepNamedSkills(skills: NamedSkill[], personWords: string[]) {
  const said = personWords.join("\n").toLowerCase();

  return skills.flatMap((skill) => {
    const name = skill.name.trim();
    const evidence = skill.evidence.trim();

    if (!name || !evidence) {
      return [];
    }

    if (!said.includes(evidence.toLowerCase()) || !evidence.toLowerCase().includes(name.toLowerCase())) {
      return [];
    }

    return [{ name, evidence }];
  });
}
