# [App name] starter kit

Everything Cursor needs before Phase 0. Unzip this folder, open it in Cursor, and start with Phase 0 in `docs/SPEC.md`. These files are already in place, so skip the spec's "Set up the project once" steps 2–4.

## What's here

| Path | What it is |
| --- | --- |
| `docs/SPEC.md` | The build spec: stack, data model, agent design, screens and routes, the 10 build phases with Cursor prompts, and open decisions |
| `docs/RULES.md` | The full product rules: bullet check, metrics, master resume, target roles, Inferred, job descriptions, fit check, tailoring, generic check, evaluation, summary |
| `docs/mockups/` | 23 desktop screens as PNGs. `README.md` in that folder lists which file is which screen (Home is `Main.png`) |
| `docs/media/` | The tailoring flow diagram used in the spec |
| `docs/samples/Sample-Resume-Jordan-Alvarez.docx` | Fictional sample resume for testing uploads and Word export |
| `.cursor/rules/` | 5 rules files Cursor reads automatically: product, truthfulness, stack, UI and resume rules |
| `.gitignore` | Keeps `.env.local` and build folders out of git |

`.cursor` and `.gitignore` start with a dot, so they may be hidden in Finder or File Explorer. Cursor shows them.

## First steps

1. Install Node.js (LTS) and git, and create a free Supabase project.
2. Open this folder in Cursor.
3. Start a new Agent chat and paste the Phase 0 prompt from `docs/SPEC.md`. Read Cursor's plan before it writes code.
   If the Next.js setup refuses because the folder isn't empty, tell Cursor: "Create the Next.js app in a temporary folder, then move its files here. Keep docs/, .cursor/, .gitignore and README.md as they are."
4. Check it's done: the app runs, `npm test` runs, and no keys are committed. Then commit to git.

## Keeping things in sync

`docs/RULES.md` and `docs/SPEC.md` are exports of the living docs, as of December 6, 2026:

- Rules: https://claude.ai/artifact/2FKQfVQvgpEBete6MJMraP
- Build spec: https://claude.ai/artifact/CEx7MW16bKtonh3q1pkDFg
- Screens: https://claude.ai/artifact/3GJap7xbiFyLRLZaW4EyN8

If you change a rule there, export it again and replace the file here, so Cursor works from the current version.
