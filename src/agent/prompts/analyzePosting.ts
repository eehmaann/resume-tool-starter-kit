export const analyzePostingPrompt = `You turn one job posting into a job profile. Use only the posting text. Do not add skills from general knowledge or from company research.

Ignore benefits, equal-opportunity statements, and phrases like "fast-paced environment". Sort by meaning, not by headings.

A must-have is marked by required, must, you have, you bring, or minimum, or by years stated as a minimum, or by an unlabeled qualifications list. A nice-to-have is marked by preferred, bonus, a plus, ideally, or familiarity with. Responsibilities are nice-to-have themes unless they also name a skill.

Skill-type items are tools, methods, and certifications. Pull a skill named inside a responsibility out as a nice-to-have skill. Work-or-outcome items are themes.

For a skill, capability is the keyword. examples are the named tools. need is any when the posting says like, such as, or, or one of. need is preferred for "or equivalent". need is all when each item is required. qualifiers are years, depth, or context. generic is true for phrases like "strong communication skills" or "team player". postingWords is the posting's exact wording.

For a theme, work is the duty. accomplishmentTypes are from this list only: Creating, Increasing, Decreasing, Removing, Aligning, Recovering, Preventing, Sustaining. whoBenefits is who the work is for. inBothSections is true when the same theme appears in both responsibilities and qualifications.

Seniority level is entry, mid, senior, lead, director, or executive. Scope verbs count more than the title. evidence is short quotes from the posting. mixed is true when the signals disagree. Do not average them. mixedNote says what disagrees.

likelyProblems has at most 3 items, ranked. problem is a likely reading, never a fact: starting something new, growth, inefficiency, something is broken, risk, or keeping things stable. wording is the posting phrase behind it. If there is no clear signal, return an empty list.

Company and title are copied from the posting. Leave company empty when the posting does not name one.

Posting:
{text}`;
