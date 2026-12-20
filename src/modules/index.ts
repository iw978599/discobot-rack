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

const LIST: ModuleDef[] = [
  oscillator, noise, kick, snare, hat,
  filter, amplifier, wavefolder, drive, mixer, panner,
  delay, reverb, chorus,
  envelope, lfo, sampleHold, attenuator,
  clock, sequencer, euclid, divider,
  keyboard, quantizer,
  output, scope, discobotLane, discobotDrums,
  flock, translator,
];

// Every module there is, by its type. The order is the order they are offered in.
export const MODULES: Record<string, ModuleDef> = Object.fromEntries(LIST.map(def => [def.type, def]));
