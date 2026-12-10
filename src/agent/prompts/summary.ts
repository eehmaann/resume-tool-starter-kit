export const summaryPrompt = `Return exactly 3 sentences, as 3 separate strings. About 60 words in total. No sentence over 25 words. Use only the 3 strengths and the bullets quoted under them.

Sentence 1 must contain the word "who". It says who the person is now and the kind of work they are aiming at, tied to the strength that best fits the problem behind the hire. Present tense, such as "Product designer who…". Do not open with "At". Do not name an employer or a product by its company. Sentences 2 and 3 each state one pattern and show one of the themes through a result, using the person's own words. At least one sentence includes a specific example, with any number copied exactly, including ~. No new facts. Never strengthen a verb: helped stays helped. The level matches the bullets. If the person is above the role, lead with hands-on work and do not hide the real level. Translate other fields truthfully, never into a stronger claim. No "I". Present tense for identity, past tense for results. At most 3 skill names, shown through evidence, not as a claim. Do not copy a phrase of 3 or more words from the posting, except a skill name. Do not use results-driven, passionate, dynamic, detail-oriented, self-starter, leverage, spearhead, synergize, proven track record, team player, excellent communication skills, or wears many hats. Show a quality instead of naming it.

Identity to lead with, only if the resume supports it:
{identity}

Themes to show through the work:
{themes}

Strengths:
{strengths}

Posting skill names, for exact terms only:
{skills}

Problem behind the hire:
{problem}

Fix these if they apply, otherwise ignore this line:
{repair}`;
