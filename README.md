# Shut the box

The game at billycampbell.dev. Plain HTML, CSS and JavaScript, no dependencies.

- `portfolio-x-2/public/index.html` is the whole game.
- `portfolio-x-2/public/config.js` holds the Supabase address and publishable key. While they are empty, playing from different houses is hidden.
- `supabase/schema.sql` creates the shared table that keeps phones in step.

`npm run build` in `portfolio-x-2` copies `public` to `build`.

The 2022 portfolio is still in the history: commit `f633867`.
