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

Needs the local server (`npm start`): it handles sign-in, stores the shared audit in `private/audit.db` and calls the AI API (Google Gemini or Claude, whichever key is in `.env`). On GitHub Pages the app runs as a browser-only demo instead: no passwords, no AI drafting, data kept in that browser. The AI instructions are in `server/prompt.md`. For development run `npm run api` and `npm run dev` side by side.
