# Working on Discobot Rack

- The design is `docs/superpowers/specs/`, the look is `docs/mockup.html`.
- The engine runs at 48 kHz, one sample at a time, with a one-sample delay per cable. Nothing in
  `src/engine`, `src/modules` or `src/patch` may need a browser, and `process` must not allocate.
- Pitch is 1 V per octave with 0 V at C4. Gates are 0 or 10 V, high above 1 V. Sound is about ±5 V.
  Envelopes give 0 to 10 V, LFOs ±5 V.
- To make or change a module, use the `new-module` skill, or give the job to the `module-maker` agent. A module is one file,
  one line in `src/modules/index.ts` and one test.
- Every module, knob and jack has help in plain words. A test fails if any is missing.
- Discobot shares this site's address. `localStorage` keys start `discobot-rack:`. Cache names start
  `rack-app-` and never `discobot-`, because Discobot deletes caches with that prefix.
- No requests to other sites, and nothing that costs money.
- Copied code is credited in `CREDITS.md`.
- **Never run Playwright on the owner's machine.** CI runs the browser tests. Locally run
  `npm run typecheck`, `npm test` and `npm run build`, and parse changed specs with
  `npx esbuild <spec> --log-level=error`.
- A module the player makes has the type `made`, and is only data (`src/patch/made.ts`). The engine unfolds it, so it must sound
  exactly as its parts do in the rack. Ask what a module is with `defOf(module)`, never `MODULES[type]`, or these are missed.
- Accounts are Discobot's: `src/account` is built to `docs/RACK_API.md` in that repository, which changes only together
  with this one. The session in `discobot_session_v1` is the studio's too. What the server sends is checked like a file.
- Never put a real name or email in a commit, code or docs. Stage files by name.
- Sound cannot be checked by tests. Say "not verified by ear" until the owner has listened.
