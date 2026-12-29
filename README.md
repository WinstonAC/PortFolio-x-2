# Shut the box

The game at billycampbell.dev. Plain HTML, CSS and JavaScript, no dependencies.

- `portfolio-x-2/public/index.html` is the page and `game.js` is the game.
- `portfolio-x-2/public/config.js` holds the Supabase address and publishable key. While they are empty, playing from different houses is hidden.
- `supabase/*.sql`, in order, set up the shared tables, leaderboard, alerts and limits. `supabase/functions/stb-notify` sends the alerts.
- `portfolio-x-2/vercel.json` holds the security headers. A new outside service has to be added there first.

`npm run build` in `portfolio-x-2` copies `public` to `build`.

The 2022 portfolio is still in the history: commit `f633867`.
