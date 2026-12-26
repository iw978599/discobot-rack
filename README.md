# Discobot Rack

A modular synth that runs in the browser: modules, knobs and patch cables. It is a toy for
learning how modular synthesis works, and a companion to
[Discobot](https://github.com/iw978599/discobot), though it needs nothing but itself.

It opens with six modules already cabled, so Play makes sound at once. Point at anything to
see what it does. Add module has the rest, more than sixty in all, found by name or by what they do.

- **Cables:** drag from jack to jack, or click one and then the other. Point at a cable to see
  and read what is going through it, and double-click it to unplug it.
- **Knobs:** drag, scroll, use the arrow keys, or type a value. The middle mouse button puts one back.
- **Playing:** add a Keyboard, and use A to K on the computer keyboard, with Z and X for the octave.
- **MIDI Out:** plays a real synth, or another program such as VCV Rack through a virtual MIDI cable, from any Pitch and Gate.
- **Tidy up**, in the Patch menu, puts a muddled rack in order: each voice together, read from left to right, and the
  Output last. In a busy rack, pointing at a module fades the cables that are not its own.
- **Your own modules:** Make a module, in the Patch menu, turns several modules into one, with the knobs and jacks you
  choose on its front. No code is needed. It can be opened up, unpacked, kept for other racks, or given to a friend as a file.
- **Formula:** a module whose sound you write, as a sum such as `low(saw(f), 200 + 4000 * x)`. Its question mark lists every
  word it knows. The language is its own and can do nothing but make sound (`src/modules/formula-language.ts`), so a rack
  from someone else is safe to open.
- **Singer:** a throat that sings the words you write, a syllable to each gate. It is Croon's
  (https://iw978599.github.io/discobot-croon/), worked out as air in a pipe, with no recording in it.
- **Sample patches:** seventeen racks to open, or to build step by step with a tutorial, in the Patch menu.
- **Audio:** Export audio, in the Patch menu, makes a WAV of up to 32 bars, or records what you play.
- **Saving:** the rack is kept in this browser as you work. The Patch menu saves racks by name and as files.
- **Live sessions:** a rack that is shared is live while several people have it open. Edits go both ways, and Undo
  takes back only your own (`src/live`).
- **Accounts:** sign in with a Discobot Studio account to keep racks in it, open them anywhere and share them.
  The server is Discobot's, by its `docs/RACK_API.md`; a build is given its address in `VITE_API_URL`, and has no accounts without one.
- **Ported:** Many Voices, Resonator, Struck Objects, Grain Cloud, Blender, Tidal Shapes and Random Tunes run Emilie
  Gillet's open source code, compiled for the browser (`ports/`). Each is fetched the first time it is used.
- **Our own:** **Flock**, a swarm of oscillators that gathers onto your note. **Orbit**, a sequencer of
  planets that tug on each other. **Coral**, which grows its own waveform. **Parrot**, which learns a tune
  and plays its own version. **Translator**, which says in words what any cable carries.

## With Discobot Studio

In Discobot, choose Project, Add Guest Instrument, and give `https://iw978599.github.io/discobot-rack/`.
The rack then follows Discobot's tempo and transport, is heard in its mixer, and is kept with each
scene. Play With, on a synth lane, has the rack play that lane's notes: a Discobot Lane module is
added and cabled in, and the sound goes back to the lane. Discobot Drums gives a pulse for each drum.

Nothing is sent anywhere else, and once opened it works offline.

## Running it

Node 22 or newer.

```
npm install
npm run dev         # http://localhost:3100/discobot-rack/
npm test
npm run typecheck
npm run build
```

The browser tests (`npm run test:browser`) are run by the checks on GitHub.

## Adding a module

`npm run new-module -- tape-echo "Tape Echo" space` makes one that works, with a test that fails until it does its
job. With Claude Code, ask for the module-maker agent, or use `/new-module`; what it knows is in `.claude`.

A module is one file in `src/modules`, added to the list in `index.ts`. It holds its words, knobs,
jacks, sound code and drawing: see `src/modules/amplifier.ts` for a short one. `process` is called
for every sample, with inputs and outputs in volts:

- pitch is 1 volt an octave, with 0 volts at C4;
- gates are 0 or 10 volts, and open above 1;
- sound is about 5 volts either side of 0, and movement is 0 to 10 or -5 to 5.

The tests check every module on the list: that everything on it has help, that it stays in range
with its knobs at either end, and that it draws.

## Licence

GPL-3.0. What is borrowed, and from whom, is in [CREDITS.md](CREDITS.md).
