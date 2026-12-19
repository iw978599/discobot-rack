import type { ModuleDef } from '../engine/types.ts';
import { amplifier } from './amplifier.ts';
import { envelope } from './envelope.ts';
import { filter } from './filter.ts';
import { oscillator } from './oscillator.ts';
import { output } from './output.ts';
import { sequencer } from './sequencer.ts';

const LIST: ModuleDef[] = [oscillator, filter, amplifier, envelope, sequencer, output];

// Every module there is, by its type. The order is the order they are offered in.
export const MODULES: Record<string, ModuleDef> = Object.fromEntries(LIST.map(def => [def.type, def]));
