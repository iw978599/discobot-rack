# Prompt: let Discobot's accounts hold racks

Give everything below the line to the agent that works in the Discobot repository.

---

Discobot Rack (https://github.com/iw978599/discobot-rack) is the owner's modular synth, published at
`https://iw978599.github.io/discobot-rack/`. The owner wants people to sign in to it with their Discobot account, keep
their racks in that account, share them, and later work on one together live. Please add what Discobot's **server** needs
for that. The rack's side is built in its own repository.

Work from the current `main`. Follow `AGENTS.md`, `CLAUDE.md` and the `ship-change` and `live-sessions` skills. Read
`server/README.md` and `docs/LIVE_SESSIONS_PLAN.md` first.

**Nothing about projects may change:** their routes, answers, limits and stored rows stay exactly as they are.

The routes and fields below are a contract, because the rack is being built to them. If one cannot work, stop and tell
the owner what you would change and why. How you build it is up to you.

## What is already there, and must now be kept

Both apps are at `https://iw978599.github.io`, so they share `localStorage`, and `ALLOWED_ORIGINS` already lets the rack
in. The rack will read and write the studio's own session, so signing in or out in one is signing in or out in both.

Two things therefore become a contract between the apps. Say so in a comment beside each and in `AGENTS.md`:

- the key `discobot_session_v1`, holding `{ token, user: { username, owner, createdAt } }`;
- the sign-in, sign-out and "who am I" routes as they are today. List them, with their fields, in the new document
  described under "Done when", since the rack will call them.

Please also make the studio notice a change made by the other app: listen for the window's `storage` event on that key and
take up the new session, or the lack of one, as if it had been made there.

## What to add: racks

A rack is kept much as a project is, but apart from projects. **A rack must never appear in an answer about projects, nor
a project in one about racks.** A table of their own is the simplest way to be sure.

| Route | Body | Answer |
|---|---|---|
| `GET /racks` | | `{ racks: [{ id, name, revision, updatedAt, deleted, sharedWith?, savedBy? }] }`, newest first |
| `GET /racks/<id>` | | `{ id, name, revision, updatedAt, rack }` |
| `PUT /racks/<id>` | `{ name, baseRevision, rack }` | `{ revision }`, 201 when new |
| `POST /racks/<id>/delete` | `{ baseRevision }` | `{ ok: true }` |
| `GET /racks/<id>/sharing` | | `{ members: [username] }` |
| `POST /racks/<id>/share`, `/unshare` | `{ username }` | `{ ok: true }` |
| `GET /shared-racks` | | `{ racks: [{ owner, id, name, revision, updatedAt, savedBy }] }` |
| `GET /shared-racks/<owner>/<id>` | | `{ id, name, revision, updatedAt, rack }` |
| `PUT /shared-racks/<owner>/<id>` | `{ name, baseRevision, rack }` | `{ revision }` |
| `POST /shared-racks/<owner>/<id>/leave` | `{}` | `{ ok: true }` |
| `GET /live-racks/<owner>/<id>` | a WebSocket | the rack's room |

Each works as its counterpart for projects does, with the same checks and status codes:

- Ids have the same form as a project's, and are made by the browser.
- A save names the revision it is based on. One that has been overtaken gets 409 with `{ error, revision }`. A first save
  has `baseRevision: 0`.
- A deleted rack leaves a marker with no contents.
- Up to 100 racks for each account, of up to 400 KB each, shared with up to eight people. These are counted apart from
  projects.
- Only the owner of a rack can share, unshare or delete it.

`rack` must be an object with a whole number `version` from 1 to 1000, and arrays `modules` and `cables`. Anything else is
400 with "That is not a rack." Look no further into it: the rack checks whatever it downloads.

**The room** follows the rules in `server/src/live.ts` unchanged: the same messages, the same connection
(`['discobot', token]`), the same limits, and nothing kept. A rack's room must never be the same as a project's, even if
their ids are the same.

**Deleting an account** deletes its racks and their shares too.

## What not to do

- No change to how people sign up, sign in or recover an account, and no new secret.
- Nothing that costs money or needs a card.
- No list of racks in the studio. That may come later.
- No names, email addresses or IP addresses stored or logged.

## Deploying

Publishing the server and running a migration on the live database change something people already use. Once the pull
request is merged, **ask the owner before doing either**, and say which commands you would run. Run the migration before
deploying the code that needs it.

## Done when

- `docs/RACK_API.md` holds this contract, the session key, and the sign-in routes the rack will call.
- Server tests cover: saving, overtaken saves, limits, deletion, sharing and leaving, what someone without access gets, an
  account's deletion, a rack's room, and that racks and projects never appear in each other's answers.
- A studio test covers the `storage` event: signing in and out elsewhere is noticed.
- The local server (`server/dev.ts`, `server/devLive.ts`) has all of it, so that the rack can be tested against it.
- `server/README.md`, `AGENTS.md` and `docs/ROADMAP.md` are up to date.

When finished, tell the owner what you built, anything in the contract you had to change, and whether the live server has
been updated yet.
