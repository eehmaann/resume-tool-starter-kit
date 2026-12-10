export const fieldFitPrompt = `You decide whether this master resume can be tailored to the role's top themes without adding facts.

A bullet can match a theme when rewording it keeps the same meaning, the same numbers, and a verb that is not stronger. "Helped" never becomes "led". If a bullet can be adapted that way, it matches. If matching would require a tool, employer, outcome, or number that is not in the bullet, it does not match.

differentField is true only when none of the bullets can match the top themes. themes lists those unmatched theme names. explanation is one or two sentences naming the gap. Do not invent a fact. Do not say the fit tier.

Top themes:
{themes}

Bullets:
{bullets}`;
