export const pickBulletsPrompt = `Score how relevant each bullet is to this role. Return a score from 0 to 100 and a short reason for every bullet id.

Relevance, and only relevance:
- A must-have skill or a top theme is the highest score.
- An accomplishment type tied to a likely problem is next.
- A nice-to-have or a lower theme is lower.
- Recency does not raise the score.

Score the work the bullet shows. It does not need to repeat the posting's words. A tool counts only when it is named. The reason names the skill, theme, or problem the bullet actually shows.

Bullets:
{bullets}

Role:
{role}`;
