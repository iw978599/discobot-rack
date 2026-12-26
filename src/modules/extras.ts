import { fastExp2 } from '../engine/dsp.ts';
import { GATE_VOLTS, type JackDef, type KnobDef, type ModuleDef } from '../engine/types.ts';

// More jacks for a module, without touching its own code: an input for a knob, which turns it, and
// outputs worked out from what it already gives. They come after its own, so that nothing that was
// there has moved, and do nothing to its sound until something is plugged in.

export type Give = 'follow' | 'loud' | 'flipped' | 'under' | 'rising' | 'shut' | 'half' | 'up' | 'down';
export interface Extras {
  // The knobs that get an input of their own.
  turns?: string[];
  // More outputs, each from one of its own outputs, or, for a module that has none, from an input.
  // With a name of its own where the module has several it could be from.
  gives?: Array<[give: Give, from: string, label?: string]>;
}

const GIVES: Record<Give, Omit<JackDef, 'id'>> = {
  follow: { label: 'Follow', signal: 'move', help: 'How loud it is at each moment, from 0 to 10 volts. Plug it into a Move to have one sound shape another.' },
  loud: { label: 'Loud', signal: 'gate', help: 'Opens while there is something to hear, and shuts when it goes quiet.' },
  flipped: { label: 'Flipped', signal: 'move', help: 'The same movement the other way up: one goes down as the other goes up.' },
  // For one that runs from 0 to 10 volts, where the other way up is not below nothing.
  under: { label: 'Flipped', signal: 'move', help: 'The same movement upside down, from 10 volts to 0.' },
  rising: { label: 'Rising', signal: 'gate', help: 'Opens while it is on its way up, and shuts on the way down.' },
  shut: { label: 'Shut', signal: 'gate', help: 'Open whenever the other is shut, to fill the gaps it leaves.' },
  half: { label: 'Half', signal: 'gate', help: 'Opens every second time, for something at half the speed.' },
  up: { label: 'Up', signal: 'pitch', help: 'The same notes an octave higher.' },
  down: { label: 'Down', signal: 'pitch', help: 'The same notes an octave lower, for a bass that follows the tune.' },
};

// Where a knob is with so many volts in its jack: 10 volts is all the way across it.
export function turnedBy(knob: KnobDef, value: number, volts: number): number { return turn(turnOf(knob), value, volts); }
// What that takes, worked out once, since a knob can be turned on every sample.
interface Turn { exp: boolean; whole: boolean; min: number; max: number; range: number }
function turnOf({ curve, options, step, min, max }: KnobDef): Turn {
  const exp = curve === 'exp';
  return { exp, whole: options !== undefined || (step >= 1 && !curve), min, max, range: exp ? Math.log2(max / min) : max - min };
}
function turn({ exp, whole, min, max, range }: Turn, value: number, volts: number): number {
  const moved = exp ? value * fastExp2(volts / 10 * range) : value + volts / 10 * range;
  const kept = moved < min ? min : moved > max ? max : moved;
  return whole ? Math.round(kept) : kept;
}

// How many samples pass between two looks at an output that nothing is plugged into.
const SELDOM = 16;

export const turnId = (knob: string) => `turn-${knob}`;
export const giveId = (give: Give, label?: string) => (label ? `${give}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : give);

export function enrich(def: ModuleDef, { turns = [], gives = [] }: Extras): ModuleDef {
  const knobs = turns.map(id => { const at = def.knobs.findIndex(knob => knob.id === id); if (at < 0) throw new Error(`${def.type} has no knob ${id}`); return at; });
  const sources = gives.map(([give, from]) => {
    const output = def.outputs.findIndex(jack => jack.id === from), input = def.inputs.findIndex(jack => jack.id === from);
    if (output < 0 && input < 0) throw new Error(`${def.type} has no jack ${from}`);
    return { give, output: output >= 0, at: output >= 0 ? output : input };
  });
  const ways = knobs.map(at => turnOf(def.knobs[at])), own = def.inputs.length, made = def.outputs.length;
  return {
    ...def,
    inputs: [...def.inputs, ...knobs.map((at): JackDef => {
      const { id, label } = def.knobs[at];
      return { id: turnId(id), label, signal: 'move', does: `Turns the ${label} knob for you.`, help: `Added to the ${label} knob. Ten volts is all the way across.` };
    })],
    outputs: [...def.outputs, ...gives.map(([give, from, label]): JackDef => ({ ...GIVES[give], id: giveId(give, label), ...(label ? { label, help: `From ${[...def.outputs, ...def.inputs].find(jack => jack.id === from)!.label}. ${GIVES[give].help}` } : {}) }))],
    create(context) {
      const inner = def.create(context), turned = new Float64Array(def.knobs.length), { sampleRate } = context;
      const volts = new Float64Array(knobs.length).fill(NaN), values = new Float64Array(knobs.length).fill(NaN), reached = new Float64Array(knobs.length);
      // By how much a level falls, and a follower catches up, from one look to the next.
      const pace = (samples: number) => ({ fall: Math.exp(-samples / (0.08 * sampleRate)), drift: 1 - Math.exp(-samples / (0.004 * sampleRate)) });
      const always = pace(1), seldom = pace(SELDOM), all = sources.map((_, n) => n);
      // Which knobs are turned, and which outputs are worked out on every sample and which now and then.
      let turning = knobs.map((_, n) => n), heard = all, seen: number[] = [], wait = 0;
      // One number and one switch for each of the outputs, which is all any of them needs.
      const level = new Float64Array(sources.length), open = new Uint8Array(sources.length), odd = new Uint8Array(sources.length);
      const give = (list: number[], { fall, drift }: typeof always, inputs: Float64Array, outputs: Float64Array) => {
        for (let i = 0; i < list.length; i++) {
          const n = list[i], { give: kind, output, at } = sources[n], now = output ? outputs[at] : inputs[at];
          let out = 0;
          switch (kind) {
            case 'follow': case 'loud': {
              const far = now < 0 ? -now : now, held = level[n] * fall;
              level[n] = far > held ? far : held;
              if (kind === 'follow') out = level[n] > 5 ? 10 : level[n] * 2;
              else { open[n] = level[n] > (open[n] ? 0.25 : 0.5) ? 1 : 0; out = open[n] ? GATE_VOLTS : 0; }
              break;
            }
            case 'flipped': out = -now; break;
            case 'under': out = 10 - now; break;
            case 'rising': {
              level[n] += (now - level[n]) * drift;
              const ahead = now - level[n];
              if (ahead > 0.002) open[n] = 1; else if (ahead < -0.002) open[n] = 0;
              out = open[n] ? GATE_VOLTS : 0;
              break;
            }
            case 'shut': out = now > 1 ? 0 : GATE_VOLTS; break;
            case 'half': {
              const high = now > 1 ? 1 : 0;
              if (high && !open[n]) odd[n] ^= 1;
              open[n] = high;
              out = high && odd[n] ? GATE_VOLTS : 0;
              break;
            }
            case 'up': out = now + 1; break;
            case 'down': out = now - 1; break;
          }
          outputs[made + n] = out;
        }
      };
      const run: ReturnType<ModuleDef['create']> = {
        wired(connected, plugged) {
          turning = knobs.flatMap((_, n) => (connected[own + n] ? [n] : []));
          heard = all.filter(n => plugged[made + n]);
          seen = all.filter(n => !plugged[made + n]);
          inner.wired?.(connected, plugged);
        },
        process(inputs, outputs, given, connected) {
          let used = given;
          for (let t = 0; t < turning.length; t++) {
            const n = turning[t], at = knobs[n];
            if (!connected[own + n]) continue;
            // By hand, since `set` takes longer on a list this short.
            if (used === given) { for (let k = 0; k < turned.length; k++) turned[k] = given[k]; used = turned; }
            // Worked out again only when one of them has changed.
            if (inputs[own + n] !== volts[n] || given[at] !== values[n]) { volts[n] = inputs[own + n]; values[n] = given[at]; reached[n] = turn(ways[n], given[at], volts[n]); }
            turned[at] = reached[n];
          }
          inner.process(inputs, outputs, used, connected);
          if (heard.length) give(heard, always, inputs, outputs);
          if (seen.length && --wait < 0) { wait = SELDOM - 1; give(seen, seldom, inputs, outputs); }
        },
      };
      // Only what the module itself can do, since the engine asks by whether it is there.
      if (inner.setData) run.setData = data => inner.setData!(data);
      if (inner.message) run.message = message => inner.message!(message);
      if (inner.view) run.view = target => inner.view!(target);
      if (inner.sent) run.sent = inner.sent;
      return run;
    },
  };
}
