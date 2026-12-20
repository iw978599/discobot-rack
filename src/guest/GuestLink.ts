import { playLane, wantedSources, type Hold } from '../patch/lanes.ts';
import { readPatch } from '../patch/sanitize.ts';
import type { Patch } from '../patch/types.ts';

// The rack as a guest instrument in Discobot Studio, by its guest protocol (Discobot's
// docs/GUEST_PROTOCOL.md, version 1). It knows nothing of the browser: what it is given and what it
// works on come from outside (guest/start.ts), so that the tests can stand in for Discobot.

const PROTOCOL = 1;
// Discobot keeps settings of up to 100,000 characters, and forgets a guest's settings if given more.
const MAX_STATE = 100_000;
const TELL_AFTER_MS = 400;

export interface Transport { bpm: number; anchorWall: number; anchorBeat: number }
export type NoteEvent =
  | { kind: 'note'; id: number; note: number; velocity: number; wall: number; durationMs: number }
  | { kind: 'on'; id: number; note: number; velocity: number; wall: number }
  | { kind: 'off'; id: number; wall: number }
  | { kind: 'drum'; id: number; drum: string; velocity: number; wall: number };

export interface LinkRack { patch(): Patch; load(patch: Patch): void; edit(change: (patch: Patch) => Patch): void; say(words: string): void }
export interface LinkSound {
  setLatency(ms: number): void;
  // Null is stop.
  follow(transport: Transport | null): void;
  stream(on: boolean): void;
  // What Discobot has given the rack, and what it wanted and was not given.
  setHeld(held: Record<string, Hold['mode']>, refused: string[]): void;
  notes(source: string, events: NoteEvent[]): void;
  stopNotes(source: string | null, wall: number): void;
}

type Loose = Record<string, unknown>;
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const object = (value: unknown): Loose | null => (value && typeof value === 'object' ? value as Loose : null);

function readEvent(value: unknown): NoteEvent | null {
  const event = object(value);
  if (!event || !number(event.id) || !number(event.wall)) return null;
  const { id, wall } = event;
  if (event.kind === 'off') return { kind: 'off', id, wall };
  if (!number(event.velocity)) return null;
  const velocity = Math.max(0, Math.min(1, event.velocity));
  if (event.kind === 'drum') return typeof event.drum === 'string' ? { kind: 'drum', id, drum: event.drum, velocity, wall } : null;
  if (!number(event.note) || event.note < 0 || event.note > 127) return null;
  if (event.kind === 'on') return { kind: 'on', id, note: event.note, velocity, wall };
  return event.kind === 'note' && number(event.durationMs) ? { kind: 'note', id, note: event.note, velocity, wall, durationMs: Math.max(1, event.durationMs) } : null;
}

export class GuestLink {
  // Discobot has answered: from here on the rack is its guest.
  linked = false;
  bpm = 120;
  playing = false;
  private held: Hold[] = [];
  private asked = '[]';
  private largeSaid = false;
  private quiet = false;
  private telling: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private version = 0;
  private readonly post: (message: object) => void;
  private readonly rack: LinkRack;
  private readonly sound: LinkSound;

  constructor(post: (message: object) => void, rack: LinkRack, sound: LinkSound) { this.post = post; this.rack = rack; this.sound = sound; }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.version;
  private changed() { this.version++; this.listeners.forEach(listener => listener()); }
  private send(message: object) { this.post({ discobotGuest: PROTOCOL, ...message }); }

  begin(): void { this.send({ type: 'ready', name: 'Discobot Rack', features: ['transport', 'state', 'audio', 'notes'] }); }

  receive(data: unknown): void {
    const message = object(data);
    if (!message || message.discobotGuest !== PROTOCOL) return;
    switch (message.type) {
      case 'hello':
        this.linked = true;
        this.sound.setLatency(number(message.latencyMs) ? Math.max(0, Math.min(1000, message.latencyMs)) : 0);
        this.changed();
        break;
      case 'transport': {
        const { playing, bpm, anchorWall, anchorBeat } = message;
        if (playing === true) {
          if (!number(bpm) || bpm < 1 || bpm > 1000 || !number(anchorWall) || !number(anchorBeat)) return;
          this.playing = true; this.bpm = bpm;
          this.sound.follow({ bpm, anchorWall, anchorBeat });
        } else if (playing === false) { this.playing = false; this.sound.follow(null); } else return;
        this.changed();
        break;
      }
      case 'audio': this.sound.stream(message.on === true); break;
      case 'getState': this.giveState(message.id); break;
      case 'setState': this.takeState(message.state); break;
      case 'sources':
        if (!Array.isArray(message.sources)) return;
        // After a reload, or when a lane has come back, what the patch names is asked for again.
        if (JSON.stringify(wantedSources(this.rack.patch())) !== JSON.stringify(this.held)) this.ask(true);
        break;
      case 'notesSelected':
        if (!Array.isArray(message.sources)) return;
        this.held = message.sources.flatMap((entry): Hold[] => {
          const hold = object(entry);
          return typeof hold?.id === 'string' && (hold.mode === 'play' || hold.mode === 'listen') ? [{ id: hold.id, mode: hold.mode }] : [];
        });
        this.tellSound();
        break;
      case 'offerNotes': {
        const lane = /^synth:([1-5])$/.exec(String(message.source));
        if (!lane) return;
        const asked = this.asked;
        this.rack.edit(patch => playLane(patch, Number(lane[1])));
        // It may have been taken back before, and the patch want it just as it did.
        if (this.asked === asked && !this.held.some(hold => hold.id === message.source && hold.mode === 'play')) this.ask(true);
        break;
      }
      case 'notes':
        if (typeof message.source === 'string' && Array.isArray(message.events)) {
          const events = message.events.flatMap(event => readEvent(event) ?? []);
          if (events.length) this.sound.notes(message.source, events);
        }
        break;
      case 'notesStop':
        if (number(message.wall) && (message.source === null || typeof message.source === 'string')) this.sound.stopNotes(message.source, message.wall);
        break;
    }
  }

  // The lanes the patch asks for that Discobot has not given.
  refused(): string[] { return this.linked ? wantedSources(this.rack.patch()).filter(want => !this.held.some(hold => hold.id === want.id)).map(want => want.id) : []; }

  // Notes are reaching the rack too late to be played on time.
  notesLate(ms: number): void { this.send({ type: 'notesLate', ms: Math.round(ms) }); }
  audio(source: string | null, wall: number, sampleRate: number, left: Float32Array, right: Float32Array): object {
    return { discobotGuest: PROTOCOL, type: 'audio', ...(source === null ? {} : { source }), wall, sampleRate, left, right };
  }

  // Called after every change to the patch.
  patchChanged(): void {
    if (!this.linked) return;
    this.ask(false);
    this.tellSound();
    if (this.quiet) return;
    clearTimeout(this.telling);
    this.telling = setTimeout(() => this.send({ type: 'stateChanged' }), TELL_AFTER_MS);
  }

  private tellSound() { this.sound.setHeld(Object.fromEntries(this.held.map(hold => [hold.id, hold.mode])), this.refused()); this.changed(); }
  private ask(again: boolean) {
    const wanted = wantedSources(this.rack.patch()), text = JSON.stringify(wanted);
    if (!again && text === this.asked) return;
    this.asked = text;
    this.send({ type: 'selectNotes', sources: wanted });
  }
  private giveState(id: unknown) {
    if (typeof id !== 'string') return;
    const state = this.rack.patch();
    if (JSON.stringify(state).length > MAX_STATE) {
      if (!this.largeSaid) this.rack.say('This rack is too large for Discobot to keep with its project. Save it with Export file, in the Patch menu.');
      this.largeSaid = true;
      return;
    }
    this.largeSaid = false;
    this.send({ type: 'state', id: id.slice(0, 200), state });
  }
  private takeState(state: unknown) {
    const read = readPatch(state);
    if (!read.ok || JSON.stringify(read.patch) === JSON.stringify(this.rack.patch())) return;
    clearTimeout(this.telling);
    this.quiet = true;
    this.rack.load(read.patch);
    this.quiet = false;
    this.ask(false);
    this.tellSound();
  }
}
