// The computer keys that play notes, laid out as a piano is: the middle row is the white keys.
const KEYS = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK'];
export type KeyMessage = { type: 'on' | 'off'; volts: number };

export const isNoteKey = (code: string) => KEYS.includes(code);

export class HeldKeys {
  private held = new Set<string>();
  get size(): number { return this.held.size; }
  private say(type: 'on' | 'off', code: string): KeyMessage[] { return [{ type, volts: KEYS.indexOf(code) / 12 }]; }
  down(code: string): KeyMessage[] {
    if (!isNoteKey(code) || this.held.has(code)) return [];
    this.held.add(code);
    return this.say('on', code);
  }
  up(code: string): KeyMessage[] { return this.held.delete(code) ? this.say('off', code) : []; }
  releaseAll(): KeyMessage[] { return [...this.held].flatMap(code => this.up(code)); }
}
