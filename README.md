# CBI

A resume tool with an AI agent. A person keeps one or more **master resumes** (every job and accomplishment), then creates a **tailored resume** for one job description. The agent coaches. The person decides.

Desktop only. Sample data is the fictional Jordan Alvarez resume in `docs/samples/`.

## What it does

- **Master resume.** Add jobs, bullets, education, and skills by hand or from an upload. One master resume is the default. The nav label for this page is **Background**.
- **Bullet check, Talk it through, and Brainstorm.** Rules with a clear right answer run in code. The model is used only for judgment. Talk it through coaches one bullet. Brainstorm talks through a whole job and offers draft bullets. A draft is added only when the person chooses it.
- **Uploads.** A resume upload waits for review before anything is saved. A portfolio is kept as a document. Draft bullets from it appear on the fit check and reach the master resume only after the person adds them.
- **Job description and fit check.** Paste, upload, or give a link. The fit check is Great fit, Good fit, or Weaker fit. The line under the person's name is the job title from the posting. If the posting has no title, the resume uses the master resume's target title. If that is missing too, the app asks for a title.
- **Tailoring.** The agent picks and orders bullets, writes a three-sentence summary from the chosen patterns, and records each stage. The master resume is not changed.
- **Summary.** Written in the voice of a professional resume writer: confident, specific, and plain. It starts with the job title and states the work. It does not describe the resume or narrate the career. Choose up to three patterns on Choose strengths, then rewrite. A pattern has to show up in more than one bullet. A general word such as "fluency" is left off. The last sentence keeps one or two results copied from the master resume.
- **Score.** The tailored resume has a score out of 100. **Recheck score** scores the resume as it is. **Use this** applies a score note to that tailored resume: its summary, the order of its bullets, or a bullet already on it. A note can include an optional detail. Neither action changes the master resume.
- **Export.** Download as Word or Download PDF. Both are text files in the same order: name, title, summary, contact, jobs, skills, education. Each job shows its company context under the company name, before the bullets, in quieter type. No tables.

## Docs

| Path | What it is |
| --- | --- |
| `docs/SPEC.md` | Stack, data model, screens and routes, build phases, and open decisions |
| `docs/RULES.md` | Product rules: bullet check, metrics, master resume, fit check, tailoring, summary, and scoring |
| `docs/mockups/` | Desktop wireframes from December 4, 2026. `README.md` in that folder lists which file is which screen |
| `docs/media/tailoring-flow.png` | The tailoring flow diagram used in the spec |
| `docs/samples/Sample-Resume-Jordan-Alvarez.docx` | Fictional sample resume for upload and Word export tests |
| `.cursor/rules/` | Product, truthfulness, stack, UI, and resume rules |

`docs/SPEC.md` and `docs/RULES.md` in this repo are the current docs. The mockups are the original screens. Later screens, including Recheck score and Use this, are in the app and in the spec.

## Run it locally

1. Install Node.js (LTS).
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL, publishable key, and secret key. AI keys are not set there. Each person adds their own in the app at `/account/ai`.
3. In the Supabase project, allow `http://localhost:3000/auth/callback` as an auth redirect.
4. Run the SQL files in `supabase/migrations/` in filename order, in the Supabase SQL editor. `20261210200000_plans_and_standout.sql` is required before Form a plan and Make it stand out can save.
5. Install and start:

```bash
npm install
npm run dev
```

The app is at `http://localhost:3000`. `npm test` runs the rule checks. `npm run build` builds the app.

## Still open

- Phone layouts.
