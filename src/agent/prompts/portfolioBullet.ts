export const portfolioBulletPrompt = `A fit check found must-haves that are not on the master resume. Each item below has one passage from the person's portfolio or case study. Draft one accomplishment bullet for that gap, using only the passage.

A bullet says what would be different because of the person, and what they did. A task is not a bullet. Do not invent a number, tool, employer, or outcome. Copy numbers exactly, including ~. Do not use a stronger verb than the passage. The evidence quote must be copied exactly from the passage. If the passage does not show the gap, return an empty bullet.

Gaps:
{gaps}`;
