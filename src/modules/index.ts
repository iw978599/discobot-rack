import type { ModuleDef } from '../engine/types.ts';
import { amplifier } from './amplifier.ts';
import { attenuator } from './attenuator.ts';
import { chorus } from './chorus.ts';
import { clock } from './clock.ts';
import { delay } from './delay.ts';
import { discobotDrums } from './discobot-drums.ts';
import { discobotLane } from './discobot-lane.ts';
import { divider } from './divider.ts';
import { drive } from './drive.ts';
import { envelope } from './envelope.ts';
import { euclid } from './euclid.ts';
import { filter } from './filter.ts';
import { flock } from './flock.ts';
import { hat } from './hat.ts';
import { keyboard } from './keyboard.ts';
import { kick } from './kick.ts';
import { lfo } from './lfo.ts';
import { mixer } from './mixer.ts';
import { noise } from './noise.ts';
import { oscillator } from './oscillator.ts';
import { output } from './output.ts';
import { panner } from './panner.ts';
import { quantizer } from './quantizer.ts';
import { reverb } from './reverb.ts';
import { sampleHold } from './sample-hold.ts';
import { scope } from './scope.ts';
import { sequencer } from './sequencer.ts';
import { snare } from './snare.ts';
import { translator } from './translator.ts';
import { wavefolder } from './wavefolder.ts';
import { orbit } from './orbit.ts';
import { coral } from './coral.ts';
import { parrot } from './parrot.ts';
import { wavetable } from './wavetable.ts';
import { fmPair } from './fm-pair.ts';
import { superSaw } from './super-saw.ts';
import { clap } from './clap.ts';
import { ladder } from './ladder.ts';
import { vowel } from './vowel.ts';
import { crusher } from './crusher.ts';
import { ringMod } from './ring-mod.ts';
import { compressor } from './compressor.ts';
import { tapeEcho } from './tape-echo.ts';
import { phaser } from './phaser.ts';
import { flanger } from './flanger.ts';
import { quickEnvelope } from './quick-envelope.ts';
import { random } from './random.ts';
import { slew } from './slew.ts';
import { triggerGrid } from './trigger-grid.ts';
import { chance } from './chance.ts';
import { logic } from './logic.ts';
import { transpose } from './transpose.ts';
import { arpeggiator } from './arpeggiator.ts';
import { midiIn } from './midi-in.ts';
import { midiOut } from './midi-out.ts';
import { switcher } from './switch.ts';
import { crossfader } from './crossfader.ts';
import { tuner } from './tuner.ts';
import { note } from './note.ts';
import { formula } from './formula.ts';
import { singer } from './singer.ts';
import { manyVoices } from './many-voices.ts';
import { resonator } from './resonator.ts';
import { struckObjects } from './struck-objects.ts';
import { grainCloud } from './grain-cloud.ts';
import { blender } from './blender.ts';
import { tidalShapes } from './tidal-shapes.ts';
import { randomTunes } from './random-tunes.ts';

import { dress } from './plates.ts';

const LIST: ModuleDef[] = [
  oscillator, manyVoices, wavetable, fmPair, superSaw, formula, singer, resonator, struckObjects, noise, kick, snare, hat, clap,
  filter, ladder, vowel, amplifier, wavefolder, drive, crusher, ringMod, blender, mixer, panner, compressor,
  delay, tapeEcho, reverb, grainCloud, chorus, phaser, flanger,
  envelope, quickEnvelope, lfo, tidalShapes, random, sampleHold, slew, attenuator,
  clock, sequencer, triggerGrid, euclid, divider, chance, logic,
  keyboard, midiIn, midiOut, quantizer, transpose, arpeggiator, randomTunes,
  output, scope, tuner, crossfader, switcher, note, discobotLane, discobotDrums,
  flock, orbit, coral, parrot, translator,
];

// Every module there is, by its type. The order is the order they are offered in.
export const MODULES: Record<string, ModuleDef> = Object.fromEntries(LIST.map(def => [def.type, dress(def)]));
// The same before they are given faces and more jacks, for the tests to compare with.
export const PLAIN: Record<string, ModuleDef> = Object.fromEntries(LIST.map(def => [def.type, def]));
