# Karbon Shunya

Carbon intelligence prototype for manufacturing MSMEs. React + Vite, hosted on GitHub Pages.

    npm install
    cp .env.example .env              # then set the API key and both passwords
    npm start                         # build and run at http://127.0.0.1:8787/app/
    npx playwright install chromium   # once, for the checks
    npm run dev                       # local preview
    npm test && npm run build && npm run check    # unit and headless browser checks

Data format, sample data and how to swap in real data: [DATA.md](DATA.md).

Pushing to main builds, checks and deploys through GitHub Actions.

## Energy audit module

Needs the local server (`npm start`). It handles sign-in, stores accounts, sessions and the shared audit in `private/audit.db`, and calls the AI API. On GitHub Pages the app runs as a browser-only demo instead: no passwords, no AI drafting, data kept in that browser. The AI instructions are in `server/prompt.md`. For development run `npm run api` and `npm run dev` side by side.

**Sign-in.** Two accounts are seeded from `.env`: username `manager` (`MANAGER_PASSWORD`) and username `auditor` (`AUDITOR_PASSWORD`). Passwords are stored as scrypt hashes; sessions last 8 hours and are kept in the database.

**AI drafting (free).** Set `GEMINI_API_KEY` in `.env`. Create the key at https://aistudio.google.com/apikey; Gemini's free tier needs no billing. Sign in as `auditor`, open *Audit report* and click *Run AI drafting*. Managers cannot run it.

**PDF export.** *Export PDF* opens the print dialog set to A4 landscape. See the hint under the button for the two settings to tick.
