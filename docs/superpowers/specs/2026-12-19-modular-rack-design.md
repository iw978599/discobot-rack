# Discobot Rack: design

Status: awaiting the owner's approval. "My call" marks a choice the owner has not made.

## What and why

A modular synth rack that runs in the browser: modules, knobs and patch cables. The owner wants a fun toy and a cheap way to learn modular synthesis. It is a complete instrument by itself. It can also be a guest in Discobot, where lanes can play it.

## Goals

- Opens with a few basic modules, and offers more from a wide library.
- Every module has mouseover help saying what it is and does.
- Looks modern, in Discobot's colours, with each module drawing what it is doing.
- Reuses open source modules, and adds some original, adventurous ones.
- Takes tempo and transport from Discobot, and notes from its lanes. The sound returns to those lanes.

## Not goals

- Sending sound to Discord.
- Loading VCV Rack plugins or patches.
- Accounts or a server.
- Chords through one cable. A cable carries one note at a time (my call).

It fails if a beginner opens it and cannot get a sound, or if it needs Discobot to be useful.

## Approaches considered

1. **Own rack with open source sound code inside. Chosen by the owner.** Full control of look, help and Discobot link; each module takes work to adapt.
2. Adapt Cardinal (VCV Rack in the browser). Over 1,300 modules at once, but overwhelming for a beginner, and the help and link mean changing a large C++ project.
3. Browser audio nodes only. Quick, but few ready-made modules and poor feedback patching.

## What the player sees

The approved direction is mockup A + C: graphite panels, amber values, Barlow Condensed lettering, and a live drawing at the top of each module.

- **Top bar:** tempo, Play/Stop, Add module, Clear cables, Undo, Redo, patch menu, master volume.
- **Rack:** rows of modules. Drag a module by its name to move it; rows are added as needed. Each module can be duplicated or removed.
- **Opening patch (my call):** Sequencer, Oscillator, Filter, Envelope, Amplifier and Output, already cabled. Pressing Play makes sound. Clear cables removes every cable, and Undo restores them.
- **Cables:** drag from jack to jack, or click one and then the other. Colour shows the signal: sound, pitch, gate or movement. Any output may go to any input, as on real hardware. An output can feed many inputs; an input takes one cable, and a new one replaces it. Pointing at a cable shows its live signal.
- **Help:** pointing at a module for a moment shows its name, a plain sentence or two on what it does, and one thing to try. Knobs and jacks have a one-line version. The same help opens on keyboard focus, and from a "?" on touch screens.
- **Add module:** a searchable panel grouped by job, with each module's help text and drawing. A new module lands at the end of the last row, uncabled.
- **Knobs:** Discobot's behaviour: drag, scroll, type a value, middle-click to reset.
- **Starter patches (my call):** about eight, each teaching one idea, such as "Wobble bass" or "Let the flock sing".
- **Saving:** the rack is kept in the browser as you work. Patches can be named, saved, exported and imported as files.
- Below 720px wide, the rack scrolls sideways. Patching works by tapping one jack and then another. Wide screens come first.

## Modules

Names of ported modules are ours, because Mutable Instruments asks that derivatives are renamed. Each one's help credits its source.

| Job | Modules |
|---|---|
| Makes sound | Oscillator, Wavetable, FM Pair, Super Saw, Noise, Kick, Snare, Hat, Clap; ported: Many Voices (Plaits), Resonator (Rings), Struck Objects (Elements) |
| Shapes sound | Filter, Ladder Filter, Vowel Filter, Amplifier, Wavefolder, Drive, Bit Crusher, Ring Mod, Mixer, Panner, Compressor |
| Adds space | Delay, Tape Echo, Reverb, Chorus, Phaser, Flanger; ported: Grain Cloud (Clouds), Blender (Warps) |
| Moves things | Envelope, Quick Envelope, LFO, Random, Sample and Hold, Slew, Attenuator, Offset; ported: Tidal Shapes (Tides) |
| Keeps time | Clock, Sequencer, Trigger Grid, Euclid, Divider, Chance, Logic; ported: Random Tunes (Marbles) |
| Helps with notes | Keyboard, MIDI In, Quantizer, Transpose, Arpeggiator |
| Connects and shows | Output, Scope, Tuner, Splitter, Switch, Note to self, Discobot Lane, Discobot Drums |
| Ours | Flock, Orbit, Coral, Parrot, Translator |

That is 66 modules. The original ones:

- **Flock.** 24 small oscillators steered like birds. With Follow low they swarm; turned up, they gather onto the played note. Position sets pan and pitch spread.
- **Orbit.** Planets fire a gate as they cross a line, and pull on each other. With Drift at zero, the rhythm repeats exactly, in time with the clock.
- **Coral.** A chemical growth simulation (reaction-diffusion) whose shape is the waveform, so a held note keeps changing. It reseeds itself if it dies out, and loudness is levelled.
- **Parrot.** Learns which notes tend to follow which, then improvises in the same style. Wander sets how far it strays.
- **Translator.** Plug in any cable and it says in plain words what the signal is: "a gate, opening twice a second" or "a pitch, holding at C3".

Randomness is seeded and saved, so Orbit, Parrot and Random can be reset to the same start.

## How it is built (my calls)

- **Its own repository**, `discobot-rack`, GPL-3.0 like Discobot, so code can move between them. React, TypeScript and Vite, as Discobot uses. Published on GitHub Pages and installable offline.
- **One audio processor runs the whole patch**, one sample at a time, with a one-sample delay per cable. This is what makes feedback patching work. Audio runs at 48 kHz, which the ported code expects.
- **Simple modules are TypeScript** with no browser dependencies, so tests can run them directly. **Ported modules are C++ compiled to WebAssembly** by a GitHub workflow, as Discobot does for Surge. They load only when first added.
- **Signals** follow VCV Rack's conventions: pitch at one volt per octave with 0 V at C4, gates at 0 or 10 V, sound about ±5 V. The final output has a safety limiter, and invalid numbers are replaced with silence.
- **A module is one definition:** name, job, help, knobs, jacks, sound code and drawing. The library, help and saving all read it, and a test fails if help is missing.
- **Drawings** use about 30 updates a second from the audio processor, only for modules on screen, and respect reduced-motion settings.
- **Borrowed from current Discobot:** knob behaviour, colour themes, fonts, drum voices, filters, effects, offline install, and the example guest's audio code.
- **Open source sources:** Mutable Instruments' STM32 projects (MIT), DaisySP (mostly MIT; some parts are under other terms, so each file is checked), Airwindows (MIT), and VCV Fundamental, Befaco and Bogaudio code (GPL-3.0-or-later). Only code is taken, never panel art or brand names. A credits file records each source.

## Working with Discobot

**Already possible with the guest protocol:** tempo, play, stop, mixer level and effects, settings saved with each scene, and audio export recorded in real time.

**Needs adding to Discobot,** as a new optional `notes` feature of the protocol. The owner's Discobot agent builds it from `docs/PROMPT_FOR_DISCOBOT_NOTES.md`, which holds the exact messages both sides follow:

- A lane can be played by the rack, chosen on the lane or on the Discobot Lane module. Discobot's own voice for that lane goes silent.
- The module can also just listen, so the lane keeps its own sound while Parrot, say, learns from it. Drums are always listened to.
- Discobot sends that lane's notes ahead of time, with start, length and velocity on the shared clock. Drum hits are sent as triggers.
- The **Discobot Lane** module outputs Pitch, Gate and Velocity. Sound plugged into its Sound jack goes back to that lane, so the lane's own level, pan, mute and effect sends apply. Its insert effects do not, because they are part of Discobot's own voice. Sound sent to Output goes to the rack's own mixer strip.
- **Discobot Drums** has one trigger output per drum.
- If a lane plays a chord, the module plays the newest note, or the highest when they start together.
- If the rack is removed, the lane returns to its own sound.

Known limits:

- Notes played live in Discobot arrive about 1/8 second late, because guest sound is buffered. Sequenced notes are sent early to stay in time.
- Discobot does not tell guests the time signature, so the rack follows beats, not bars.
- Guest settings are limited to 100,000 characters, so the rack warns before a patch gets that large.
- Discobot refuses guests from its own web address, and both would be on `iw978599.github.io`. Discobot needs an exception for the rack's exact address only. Because they would share browser storage, the rack prefixes everything it saves.

When a scene change swaps the patch, unchanged modules keep running and the rest crossfade, so there is no click.

## When things go wrong

- Sound blocked by the browser: a "Click to turn on sound" message.
- Too many modules for the computer: a load meter turns red and names the heaviest module.
- A ported module fails to load: its panel says so, and the rest keeps playing.
- A saved patch has an unknown module: a blank panel keeps its place, settings and cables.

## Checking it works

- Sound tests for every module: in tune, no invalid numbers, within level limits, silent when it should be.
- Patch tests: feedback, cable changes, save and reload giving the same rack.
- Browser tests: opening patch makes sound, adding and cabling modules, help on every module.
- Link tests against a real copy of Discobot: notes land on the beat, sound returns to the right lane.
- The owner listens. Tests cannot judge whether it sounds good.

## Order of work

Each stage gets its own plan and is usable when finished.

1. **The rack.** App, sound engine, cables, help, library, saving, and about 25 modules, including Flock and Translator.
2. **The big library.** The rest of the modules, the WebAssembly ports, and starter patches.
3. **Discobot.** The rack's side of the guest link and of `notes`. Discobot's side is done separately by the owner's agent, and can happen at any time before this stage. The old local copy of Discobot is left alone.

## Left to the builder

Exact knob ranges, drawing details, file layout, and which 25 modules come first, provided the opening patch and one module from each job are among them. Discobot Lane and Discobot Drums wait for stage 3.
