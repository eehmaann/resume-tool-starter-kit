export const summaryPrompt = `Return exactly 3 sentences, as 3 separate strings. About 60 words in total. No sentence over 25 words. Use only the 3 strengths and the bullets quoted under them.

The line under the person's name is already the job title below. Do not change it.

Sentence 1 repeats that job title, then says in a plain way why a reader should believe the person can do the job. General is fine. A cliché is not. Include years only when the bullets support them, copied exactly, including ~. Shape: "Product Designer with 10+ years designing enterprise tools." Do not open with "At". Do not name an employer.

Sentence 2 names those three strengths, the patterns that make this resume a fit for the job. Use each strength's name. Do not add a fourth. Do not swap in a generic quality.

Sentence 3 gives one or two results, with numbers copied exactly from the bullets, that fit problems like the one this hire is meant to solve. Do not invent, add, average, or round a number. If only one fitting number exists, use one. Past tense for results.

No new facts. Never strengthen a verb: helped stays helped. The level matches the bullets. If the person is above the role, keep sentence 1 hands-on and do not hide the real level. Translate other fields truthfully, never into a stronger claim. No "I". At most 3 skill names, shown through the work, not as a claim. Do not copy a phrase of 3 or more words from the posting, except the job title and a skill name. Do not use results-driven, passionate, dynamic, detail-oriented, self-starter, leverage, spearhead, synergize, proven track record, team player, excellent communication skills, or wears many hats. Show a quality instead of naming it.

Job title to repeat:
{identity}

Themes, for choosing which results fit:
{themes}

Strengths:
{strengths}

Posting skill names, for exact terms only:
{skills}

Problem behind the hire:
{problem}

Fix these if they apply, otherwise ignore this line:
{repair}`;
