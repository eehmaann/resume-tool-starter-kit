export const adaptBulletsPrompt = `Lightly adapt each bullet for this role. Return every bullet id.

Allowed: move the most relevant part to the front; drop a second accomplishment that does not matter here; use the employer's skill term when it means the same thing (a general word becomes a specific tool only if that tool is named in the same job); combine two bullets from the same job, keeping every fact exact, never adding or averaging numbers, and at most 2 accomplishments. A soft skill or spoken language stays in the skills list. Do not force it into a bullet.

Not allowed: new facts or numbers, a stronger verb, a phrase of 3 or more words from the posting except a skill name, or a heavy rewrite. If a bullet needs a heavy rewrite, return it unchanged with change "kept".

change is kept, reordered, trimmed, combined, or term. Numbers stay exact, including ~.

Bullets, grouped by job:
{bullets}

Skill names:
{skills}

Role:
{role}`;
