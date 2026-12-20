import { readPatch } from '../patch/sanitize.ts';
import type { Patch } from '../patch/types.ts';
import { applyChanges, changesBetween, modulesOf, readChanges, together, type Change } from './changes.ts';

// Several people in one rack, through the room that Discobot's server has for it (docs/RACK_API.md and
// server/src/live.ts there). The room keeps nothing, and passes every edit to everyone, the sender
// too, in one order. `agreed` is the rack by that order. What is shown is that with this browser's own
// edits that are not yet in it, so one's own hand is never waited for, and all end with the same rack.
//
// What is sent:
//   op        { n, changes }      edits made here
//   state     { to, patch }       the agreed rack, for someone joining
//   presence  { saved }           the rack was saved to the account, as this revision
// `replace` { patch } is understood, but not sent: Undo is an edit like any other, which takes back
// one's own and leaves the others'. Playing is each person's own, so `transport` is not sent.

export interface LiveMember { id: string; user: string; colour: number; since: number }
export interface LiveSocket { send(text: string): void; close(): void }
export interface LiveDeps {
  // `was` is who this was before the connection was lost. `shut` is called once, when it closes or cannot be made.
  open(was: string | undefined, hear: (text: string) => void, shut: () => void): LiveSocket;
  later(run: () => void, ms: number): () => void;
  patch(): Patch;
  show(patch: Patch): void;
  touched(modules: string[], member: LiveMember | undefined): void;
  saved(revision: number): void;
  changed(): void;
}
export type LiveState = 'joining' | 'live' | 'lost' | 'over';

const SEND_MS = 50, STATE_MS = 8000, RETRY_FIRST_MS = 1000, RETRY_MOST_MS = 30_000, RUN_MS = 800, STEPS = 100;
interface Step { back: Change[]; forward: Change[] }

const readMember = (value: unknown): LiveMember | null => {
  const { id, user, colour, since } = (value ?? {}) as Partial<LiveMember>;
  return typeof id === 'string' && typeof user === 'string' && typeof colour === 'number' && typeof since === 'number' ? { id, user, colour, since } : null;
};

export class LiveSession {
  state: LiveState = 'joining';
  me: LiveMember | null = null;
  others: LiveMember[] = [];
  // Put in the ids of what is added here, so that two people's are never the same.
  readonly tag = crypto.randomUUID().slice(0, 6);
  private readonly deps: LiveDeps;
  private socket: LiveSocket | null = null;
  private line = 0;
  private agreed: Patch;
  private sent: Array<{ n: number; changes: Change[] }> = [];
  private unsent: Change[] = [];
  private count = 0;
  // Who was there first and was asked for the rack, until it comes, and the edits that come before it.
  private asked: { host: string; there: string[]; early: Change[] } | null = null;
  private past: Step[] = [];
  private future: Step[] = [];
  private run: string | undefined;
  private at = -Infinity;
  private retry = RETRY_FIRST_MS;
  private stopSending: (() => void) | null = null;
  private stopWaiting: (() => void) | null = null;

  constructor(deps: LiveDeps) { this.deps = deps; this.agreed = deps.patch(); }

  begin(): void { this.connect(); }
  end(): void {
    if (this.state === 'over') return;
    this.flush();
    this.state = 'over';
    this.line++;
    this.stopSending?.(); this.stopWaiting?.();
    this.socket?.close();
    this.deps.changed();
  }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }

  // An edit that has been made here and is already shown. `run` names the control being moved.
  edited(before: Patch, after: Patch, run?: string, now = Date.now()): void {
    const forward = changesBetween(before, after), last = this.past.at(-1);
    if (!forward.length) return;
    if (last && run !== undefined && run === this.run && now - this.at <= RUN_MS) last.forward = together(last.forward, forward);
    else this.past = [...this.past, { back: changesBetween(after, before), forward }].slice(-STEPS);
    this.run = run; this.at = now; this.future = [];
    this.queue(forward);
  }
  undo(): void { this.step(this.past, this.future, 'back'); }
  redo(): void { this.step(this.future, this.past, 'forward'); }
  private step(from: Step[], to: Step[], way: keyof Step): void {
    const step = from.pop();
    this.run = undefined;
    if (!step) return;
    to.push(step);
    this.queue(step[way]);
    this.deps.show(applyChanges(this.deps.patch(), step[way]));
  }
  tellSaved(revision: number): void { this.say({ t: 'presence', saved: revision }); }

  private say(message: object): void { if (this.state === 'live') this.socket?.send(JSON.stringify(message)); }
  private queue(changes: Change[]): void {
    this.unsent = together(this.unsent, changes);
    this.stopSending ??= this.deps.later(() => { this.stopSending = null; this.flush(); }, SEND_MS);
  }
  private flush(): void {
    if (this.state !== 'live' || !this.unsent.length) return;
    const changes = this.unsent, n = ++this.count;
    this.unsent = [];
    this.sent.push({ n, changes });
    this.say({ t: 'op', n, changes });
  }
  private showNow(): void { this.deps.show(applyChanges(this.sent.reduce((patch, { changes }) => applyChanges(patch, changes), this.agreed), this.unsent)); }

  private connect(): void {
    const line = ++this.line, mine = <T extends unknown[]>(then: (...given: T) => void) => (...given: T) => { if (line === this.line) then(...given); };
    this.socket = this.deps.open(this.me?.id, mine((text: string) => this.hear(text)), mine(() => this.lost()));
  }
  private lost(): void {
    this.line++;
    this.stopWaiting?.();
    this.state = 'lost'; this.asked = null; this.others = [];
    this.stopWaiting = this.deps.later(() => { this.stopWaiting = null; this.connect(); }, this.retry);
    this.retry = Math.min(this.retry * 2, RETRY_MOST_MS);
    this.deps.changed();
  }
  private goLive(agreed: Patch): void {
    this.stopWaiting?.(); this.stopWaiting = null;
    this.agreed = agreed; this.asked = null; this.state = 'live'; this.retry = RETRY_FIRST_MS;
    // What was sent and not heard back may have been lost with the connection: it is sent again.
    this.unsent = [...this.sent.flatMap(entry => entry.changes), ...this.unsent];
    this.sent = [];
    this.showNow();
    this.flush();
    this.deps.changed();
  }
  // With nobody to ask, the rack is the one that is here, with all that was done to it.
  private ownCopy(): void { this.sent = []; this.unsent = []; this.goLive(this.deps.patch()); }
  private askAgain(): void { this.socket?.close(); this.lost(); }

  private hear(text: string): void {
    let message: Record<string, unknown>;
    try { message = JSON.parse(text); } catch { return; }
    if (!message || typeof message !== 'object') return;
    const from = this.others.find(other => other.id === message.from);
    switch (message.t) {
      case 'welcome': {
        this.me = readMember(message.you);
        this.others = Array.isArray(message.members) ? message.members.flatMap(entry => readMember(entry) ?? []) : [];
        const [host] = [...this.others].sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
        if (!host) { this.ownCopy(); break; }
        this.state = 'joining';
        this.asked = { host: host.id, there: this.others.map(other => other.id), early: [] };
        this.stopWaiting?.();
        this.stopWaiting = this.deps.later(() => { this.stopWaiting = null; this.askAgain(); }, STATE_MS);
        break;
      }
      case 'join': { const member = readMember(message.member); if (member) this.others = [...this.others.filter(other => other.id !== member.id), member]; break; }
      case 'leave':
        this.others = this.others.filter(other => other.id !== message.id);
        // The one who was to send the rack has gone. Someone else there has it, or nobody does.
        if (this.asked?.host === message.id) { const { there } = this.asked!; if (this.others.some(other => there.includes(other.id))) this.askAgain(); else this.ownCopy(); return; }
        break;
      // One who is waiting for it too says nothing, and is asked again.
      case 'send-state': if (typeof message.to === 'string') this.say({ t: 'state', to: message.to, patch: this.agreed }); return;
      case 'state': {
        const read = this.asked ? readPatch(message.patch) : null;
        if (read?.ok) this.goLive(applyChanges(read.patch, this.asked!.early));
        return;
      }
      case 'op': {
        const changes = readChanges(message.changes);
        if (this.asked) { this.asked.early.push(...changes); return; }
        if (this.state !== 'live') return;
        this.agreed = applyChanges(this.agreed, changes);
        // One's own is in its place now, and nothing looks any different.
        if (message.from === this.me?.id) { this.sent = this.sent.filter(entry => entry.n !== message.n); return; }
        if (!changes.length) return;
        this.showNow();
        this.deps.touched(modulesOf(changes), from);
        return;
      }
      case 'replace': {
        const read = readPatch(message.patch);
        if (!read.ok) return;
        if (this.asked) { this.goLive(read.patch); return; }
        this.agreed = read.patch;
        this.showNow();
        return;
      }
      case 'presence': if (Number.isInteger(message.saved) && (message.saved as number) > 0) this.deps.saved(message.saved as number); return;
      default: return;
    }
    this.deps.changed();
  }
}
