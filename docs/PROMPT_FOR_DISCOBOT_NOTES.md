# Prompt: let Discobot's lanes play a guest instrument

Give everything below the line to the agent that works in the Discobot repository.

---

Add an optional feature called **`notes`** to Discobot's guest protocol. It lets a synth lane's notes play a guest instrument, with the guest's sound coming back through that lane. The first guest to use it is Discobot Rack, a browser modular synth being built in a separate repository (`discobot-rack`). It is not published yet, so build and test against `docs/guest-example.html`.

Work from the current `main`. Follow `AGENTS.md`, `CLAUDE.md` and the `ship-change` skill. Read `docs/GUEST_PROTOCOL.md` first, above all "Input": `notes` is its counterpart and should follow its patterns.

The message names and fields below are a contract, because the rack is being built to them. If one cannot work, stop and tell the owner what you would change and why. How you build it inside Discobot is up to you.

## What the owner should be able to do

- Choose "Play with <guest>" on a synth lane, or pick the lane from inside the guest. The lane's steps, chords, arpeggiator and live keys then play the guest, and Discobot's own voice for that lane is silent.
- Still use that lane's level, pan, mute, solo, ducking and effect sends on the sound that comes back.
- See "→ <guest>" on the lane and its mixer strip, as with `input`, and take the lane back from Discobot.
- Let a guest only listen to a lane or a drum, which keeps sounding as normal.

## The contract

A guest opts in by listing `'notes'` in `ready.features`. One that does not sees no change at all. Every message keeps the usual `discobotGuest: 1` envelope and origin checks.

### Guest to host

| `type` | Fields | Meaning |
|---|---|---|
| `selectNotes` | `sources`: array of `{ id, mode }` | The complete list the guest now wants, replacing the last one. `id` is from `sources`. `mode` is `'play'` (take the lane over) or `'listen'` (a copy of its notes). An empty array gives everything back. |
| `notesLate` | `ms` (number) | Notes are arriving too late to play on time, by about this much. Treat it as `inputLate` is treated. |
| `audio` | the existing fields, plus optional `source` | With `source`, this block is the sound for that lane, which the guest must hold in `'play'` mode. Without it, the block goes to the guest's own strip, as now. |

### Host to guest

| `type` | Fields | Meaning |
|---|---|---|
| `sources` | unchanged | Now also sent to guests that list `notes`. |
| `notesSelected` | `sources`: array of `{ id, mode }` | What the guest now has. Sent in answer to every `selectNotes`, and unasked whenever it changes. |
| `offerNotes` | `source` (id) | The user chose "Play with <guest>" on this lane. The guest accepts by sending `selectNotes` with that lane included. |
| `notes` | `source` (id), `events` (array, below) | Notes to play. |
| `notesStop` | `source` (id, or `null` for all), `wall` | At `wall`, let go of held notes and drop any that start at or after it. |

Each event is one of:

```js
{ kind: 'note', id, note, velocity, wall, durationMs }  // a whole note whose length is known
{ kind: 'on',   id, note, velocity, wall }              // a live key pressed
{ kind: 'off',  id, wall }                              // that key released
{ kind: 'drum', id, drum, velocity, wall }              // a drum hit; drum is 'kick', 'snare' and so on
```

- `id` is a number, unique while the guest is loaded. An `off` carries the `id` of its `on`.
- `note` is a MIDI note number (60 is C4). `velocity` is above 0 and at most 1.
- A chord is several events with the same `wall`, sent in one message.

### Timing

- `wall` is when the note should be **heard in Discobot's mix**, on the shared clock. The guest plays it at `wall - latencyMs`, as it does beats.
- Send sequenced notes as soon as they are scheduled, and at least `latencyMs + 120` ms before `wall`. The scheduler's look-ahead must grow to allow this, as `guestInputs.reachSeconds()` makes it do for `input`. Do not shift `wall` itself.
- Live keys cannot be early. Send them at once with `wall` as now. They sound late by about the latency, which is accepted.
- Apply swing, late steps, chance, repeats, strum and the arpeggiator first. The guest gets the notes the lane would really have played.

### Rules

- `'play'` is for synth lanes only. Asked for on a drum, it becomes `'listen'`.
- One guest at a time may play a lane, and a lane handed over with `input` cannot also be played with `notes`, or the reverse. Whoever has it keeps it. Any number of guests may listen.
- A muted lane, or one silenced by another's solo, sends no notes.
- Muting Discobot's browser sound does not stop notes being sent.
- The guest keeps its choices in its own `state`, which is per scene, and asks again with `selectNotes` after `setState`. Store nothing new in the project.
- If the guest is removed, reloaded, fails to load or never answers, the lane plays Discobot's own voice again at once. Release every note. Nothing may be left hanging.
- A change of holder affects notes not yet scheduled. Notes already sent may finish.
- Send `notesStop` with `null` on Stop, and with the lane's id when that lane is muted, removed or taken back.
- Treat everything from the guest as untrusted: cap the list at the number of sources, ignore unknown ids and modes, and drop `audio` whose `source` the guest does not hold in `'play'` mode.

## Sound returning to a lane

Each lane played by a guest needs its own block player, like the guest's main one, feeding the lane's channel before its level. The lane's inserts run inside its synth voice, so they do not apply to this sound; say so in the docs. All of a guest's players share one `latencyMs`. If any of them keeps running late, raise it for all and send `hello` again.

## Export

Exports already play the music through to record guests. While a lane is played by a guest:

- leave Discobot's own voice for that lane out of the render, in the bars where that was so, as `leaveOutHanded` does for `input`;
- record the blocks with a `source` as that lane's own take, and mix it with that lane's level, pan and sends;
- put it in that lane's stem;
- leave MIDI export and MIDI out as they are.

## The rack's address

`guestUrl` refuses any page on Discobot's own origin. The rack will be at `https://iw978599.github.io/discobot-rack/`, the same origin as Discobot. Allow **that exact address only**, as a short named list of first-party guests. Every other same-origin address must still be refused, and so must the bare origin, which `receiveSounds.ts` checks with the same function.

A same-origin frame can reach Discobot's storage and page, so the frame's sandbox does not protect against it. That is accepted only because the owner writes both apps. Say so in a comment beside the list. Check that no content security policy blocks the frame.

Do not add the rack to the featured guests yet. The owner will ask once it is published.

## Where things are

Seen on `main` at `9f2fb52`; check them, as the code moves quickly.

- `ui/src/rack/GuestModule.tsx`: the guest's messages.
- `ui/src/services/guestInput.ts`: who holds which voice, leads, and `leaveOutHanded`.
- `ui/src/services/guests.ts`: `guestUrl`, the shared clock, `guestCapture`.
- `ui/src/hooks/guestAudio.ts`: the block player.
- `ui/src/studio/useStudio.tsx`: `triggerStep`, where sequenced notes go to the voice and to MIDI out; also the live arpeggiator's `play`.
- `ui/src/studio/useStudioNotes.ts`: live keys and MIDI in.
- `ui/src/studio/useStudioTransport.ts`: drum hits, ducking and the look-ahead.
- `ui/src/studio/useStudioExport.ts`: recording guests.

## Done when

- `docs/GUEST_PROTOCOL.md` has a "Notes" section with this contract, and its "Notes" line under "What the host does not do yet" is corrected.
- `docs/guest-example.html` supports it with `?notes=1`: it plays a simple tone for a chosen lane, sends it back with `source`, and can switch to listening.
- Unit tests cover choosing and refusing lanes, the two modes, conflicts with `input`, release when a guest goes, bad messages, event times, and the address exception with its refusals.
- Browser tests with the example guest show that: the lane's own voice is silent and the guest's is heard; notes land on the beat after a start and a tempo change; Stop leaves nothing sounding; mute, level and pan work on the returned sound; removing the guest brings the lane's own voice back; a WAV export has the lane once.
- Guests that do not list `notes` behave exactly as before.
- `AGENTS.md`, the relevant file in `docs/agents/`, `docs/ROADMAP.md` and Help are up to date.

When finished, tell the owner what you built, anything in the contract you had to change, and what still needs checking by ear.
