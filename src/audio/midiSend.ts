// The way out for what MIDI Out modules send: to one place, at the moment each is heard. It knows which notes it has
// started, so that none is left ringing when the rack stops, or its module or its way out goes.
export interface MidiTo { send(bytes: number[], at?: number): void; clear?(): void }
export interface MidiSent { module: string; frame: number; bytes: number[] }

export class MidiSend {
  private to: MidiTo | null = null;
  private readonly held = new Map<string, { module: string; bytes: number[] }>();

  use(to: MidiTo | null): void { if (to === this.to) return; this.quiet(); this.to = to; }
  // `at` is on the clock of performance.now().
  send(one: MidiSent, at: number): void {
    if (!this.to) return;
    const [status, note] = one.bytes, kind = status & 0xf0, key = `${one.module} ${status & 0x0f} ${note}`;
    if (kind === 0x90) this.held.set(key, { module: one.module, bytes: [0x80 | (status & 0x0f), note, 0] }); else if (kind === 0x80) this.held.delete(key);
    this.pass(one.bytes, at);
  }
  // Ends every note, or only those of the modules that are not in `stay`.
  quiet(stay?: Set<string>): void {
    if (!stay) this.to?.clear?.();
    for (const [key, { module, bytes }] of [...this.held]) if (!stay?.has(module)) { this.held.delete(key); this.pass(bytes); }
  }
  // What it is sent to can be unplugged at any time.
  private pass(bytes: number[], at?: number): void { try { this.to?.send(bytes, at); } catch { this.to = null; this.held.clear(); } }
}
