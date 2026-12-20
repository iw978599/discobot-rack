---
name: new-module
description: Make, change or port a module for Discobot Rack. Use for any request such as "make a module that...", "add a filter/oscillator/sequencer", "port this module", or to fix how a module sounds, looks or is explained.
---

# Making a module

A module is one file, one line in a list, and one test. If a change for one module needs more than that, stop and ask
whether the rack is missing something that every module could use; if it is, add that first, by itself.

## The steps

1. **Say what it is in one sentence** a beginner would understand. If it needs "and", it may be two modules. Look through
   `src/modules/index.ts`: if a module there nearly does it, a knob or an input on that one is better than a new one.
2. `npm run new-module -- <type> "<Name>" <job>`. It makes a module that works and a test that fails.
3. **Write the test first** (`test/<type>.module.test.ts`): what it does in numbers, with `renderModule` and what is in
   `test/helpers.ts`. Run it with `node --import tsx --test test/<type>.module.test.ts` and see it fail for the right reason.
4. Write the sound, then the words, then the drawing.
5. `npm run typecheck`, `npm test`, `npm run build`. `test/modules.test.ts` and `test/drawings.test.ts` check every module
   by themselves: help on everything, finite with every knob at either end, within 12 V, the same for the same seed.
6. Say that it is **not verified by ear**, and what to listen for.

## The rules

- **Volts.** Pitch is 1 V an octave with 0 V at C4. Gates are 0 or 10 V, open above 1. Sound is about ±5 V. Envelopes give
  0 to 10 V and LFOs ±5 V. A Move input adds its volts divided by 10 to a knob that runs from 0 to 1.
- **`process` runs 48,000 times a second and must not allocate:** no arrays, objects, closures, `fill` on short lists, or
  string work in it. Work out what depends on a knob only when the knob changes, or every 16 samples or so.
- **Nothing in `src/modules` may need a browser.** The same code runs in the audio thread, the export worker and the tests.
- **Chance comes from `Noise(seed)`,** never `Math.random`, so a rack exports the same every time.
- **Stopped means stopped.** With nothing in Clock, follow `transport` through `Stepper`. With it stopped, gates are shut.
- **Use the parts there are** in `src/modules/parts.ts` (`Edge`, `Trace`, `Approach`, `Stepper`, `DelayLine`, `HeldNotes`,
  `amount`) and `src/engine/dsp.ts` (filters, band-limited waves, fast maths) before writing another.
- **Width** has room for about 54 pixels a knob and 46 a jack, and 24 over.
- **Words** are plain and in the second person. `help` says what it does, `tryThis` gives one thing to do, and an input's
  `does` says what a cable into it makes happen, in under 80 letters. No jargon that the sentence does not explain.
- **The drawing** shows what the module is doing now, from `view`, in the colours in `draw.ts`. It is also the module's
  picture in the library, so it must look like something before it has run.
- **A plate** is the quick way to a face, and what most modules have: an entry in one of the files in `src/modules/plates/`
  with a colour, art from `src/modules/motifs.ts`, a window, the knobs that get a jack (`turns`) and more outputs (`gives`,
  in `src/modules/extras.ts`). The places are worked out, and `test/faces.test.ts` and `test/extras.test.ts` check it all.
- **A face drawn by hand** (`face` in the definition, helpers in `src/modules/faces.ts`) is a picture that says what the
  module does, in a colour of its own, with each knob where the picture has it. `oscillator.ts`, `filter.ts`, `orbit.ts` and `envelope.ts`
  show how. The part that moves is `live.draw`. `test/faces.test.ts` checks that nothing is on top of anything else; add
  the module to its list. Give it a jack for nearly everything it can do, and a test for each, since none is for show.
- **Changing a module that is in use:** keep the ids of its knobs and jacks, and have new ones do nothing until they are
  used, so that older racks sound exactly as they did. Prove it with a test.
- **What is touched on a screen** goes in `src/ui/overlays.tsx`, works from the keyboard, and keeps its settings in `data`,
  which `checkData` makes safe whatever it is given.
- **Other people's code:** check the licence of each file (GPL-3.0 must be able to take it in), credit it in `CREDITS.md`
  and in the module's `credit`, and never take panel art or a brand's name.
- **Porting C++:** follow `ports/README.md`. A wrapper in `ports/src` gives the code a plain shape, GitHub compiles it, and
  the module uses `runPort` (`src/modules/port.ts`). There is no compiler on the owner's machine, and none is to be put there.

## Mistakes that were made here, so as not to make them again

- **Waves of opposite sign** blended together cancelled the bottom of the note. Test with `frequencyOf`, not only `rms`.
- **A cable is one sample late.** A gate arrives just after its step has begun, or just before the next. Judge how a step
  ended by the sample before, and take a note in the last tenth of a step as the next one's.
- **Unplugging is a jump.** If "nothing plugged in" means something, as it does for the Amplifier's Move, slide to it.
- **Forces that balance** do nothing: three equal planets never moved the middle one.
- **A test of speed** must take the quickest of several runs. Once is noise.
- **Sounds that die away** can cost fifty times more at rest, as numbers too small to be worked out quickly. Measure a
  module for some seconds after its last note, and not only while it plays.
- **High notes fold back as noise** unless the wave is band-limited.
