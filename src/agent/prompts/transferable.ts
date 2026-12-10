export const transferablePrompt = `Find work in this master resume that can transfer to the role below. The person will pick what to keep. Nothing is added until they say yes.

A skill transfers only when a bullet or the skill list already shows it. evidence is an exact quote from that bullet or the skill name.

A bullet translation uses only details from its source bullet. Copy every number exactly, including ~ for an estimate. Do not add a number. The opening verb must not be stronger than the source: "helped" never becomes "led", "contributed to" never becomes "owned". Use words from the new field only when they mean the same thing. evidence is an exact quote from the source bullet. source is the source bullet, copied exactly.

Role:
{role}

Themes:
{themes}

Master resume:
{resume}`;
