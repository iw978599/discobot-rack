import type { Patch } from './types.ts';

const STEPS = 100, RUN_MS = 800;

// Undo. A run of changes to one control, each soon after the last, is one step.
export class History {
  private past: Patch[] = [];
  private future: Patch[] = [];
  private run: string | undefined;
  private at = -Infinity;
  current: Patch;
  constructor(patch: Patch) { this.current = patch; }

  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }

  push(patch: Patch, run?: string, now = Date.now()): void {
    if (patch === this.current) return;
    const joins = run !== undefined && run === this.run && now - this.at <= RUN_MS && this.past.length > 0;
    if (!joins) this.past = [...this.past, this.current].slice(-STEPS);
    this.run = run;
    this.at = now;
    this.future = [];
    this.current = patch;
  }
  undo(): Patch { return this.step(this.past, this.future); }
  redo(): Patch { return this.step(this.future, this.past); }

  private step(from: Patch[], to: Patch[]): Patch {
    const next = from.pop();
    if (next) { to.push(this.current); this.current = next; }
    this.run = undefined;
    return this.current;
  }
}
