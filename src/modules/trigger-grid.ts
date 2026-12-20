import { GATE_VOLTS, type ModuleDef } from '../engine/types.ts';
import { AMBER, DIM, GREY, WHITE } from './draw.ts';
import { Stepper } from './parts.ts';

export interface GridData { rows: boolean[][] }
export const GRID_ROWS = 4, GRID_STEPS = 16;

export function gridData(data: unknown): GridData {
  const rows = (data as GridData | null)?.rows;
  return { rows: Array.from({ length: GRID_ROWS }, (_, row) => Array.from({ length: GRID_STEPS }, (_, step) => Array.isArray(rows) && Array.isArray(rows[row]) && rows[row][step] === true)) };
}

const beat = { rows: ['x...x...x...x...', '....x.......x...', 'x.x.x.x.x.x.x.x.', '..............x.'].map(row => [...row].map(step => step === 'x')) };

export const triggerGrid: ModuleDef = {
  type: 'trigger-grid', name: 'Trigger Grid', job: 'time', width: 400,
  help: 'Four rows of sixteen steps, for drums. Click a step to have it give a pulse.',
  tryThis: 'Try Row 1 into a Kick, Row 2 into a Snare and Row 3 into a Hat: it opens with a beat.',
  knobs: [],
  inputs: [
    { id: 'clock', label: 'Clock', signal: 'gate', does: 'Moves the grid on one step with each pulse.', help: 'Moves one step on each pulse. Empty, it runs in sixteenths at the tempo.' },
    { id: 'reset', label: 'Reset', signal: 'gate', does: 'Sends the grid back to its first step.', help: 'A pulse here sends it back to the first step.' },
  ],
  outputs: [1, 2, 3, 4].map(n => ({ id: `row${n}`, label: `Row ${n}`, signal: 'gate' as const, help: `A pulse for each lit step of row ${n}.` })),
  data: beat, checkData: gridData,
  create: ({ transport }) => {
    const stepper = new Stepper();
    let rows = beat.rows;
    return {
      setData(value) { rows = (value as GridData).rows; },
      process(inputs, outputs, _knobs, connected) {
        stepper.tick(transport, 4, inputs[0], connected[0], inputs[1]);
        for (let row = 0; row < GRID_ROWS; row++) outputs[row] = stepper.step >= 0 && stepper.phase < 0.5 && rows[row][stepper.step % GRID_STEPS] ? GATE_VOLTS : 0;
      },
      view(target) { target[0] = stepper.step < 0 ? -1 : stepper.step % GRID_STEPS; return 1; },
    };
  },
  draw(c, w, h, s) {
    const { rows } = gridData(s.data ?? beat), now = s.view.length ? s.view[0] : -1;
    rows.forEach((row, y) => row.forEach((on, x) => {
      c.fillStyle = on ? (x === now ? WHITE : AMBER) : x === now ? DIM : x % 4 ? '#1c1e20' : GREY;
      c.fillRect(x * w / GRID_STEPS + 2, y * h / GRID_ROWS + 2, w / GRID_STEPS - 4, h / GRID_ROWS - 4);
    }));
  },
};
