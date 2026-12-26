// What a module is. Each one is a single definition (src/modules/<name>.ts) holding its words, its
// controls, its sound code and its drawing. Nothing here may need a browser: the sound code runs in
// the audio worklet and in the tests.

export type Signal = 'sound' | 'pitch' | 'gate' | 'move';
export type Job = 'make' | 'shape' | 'space' | 'move' | 'time' | 'notes' | 'connect' | 'ours';

export interface KnobDef {
  id: string; label: string; help: string;
  min: number; max: number; default: number; step: number;
  curve?: 'exp';
  unit?: string;
  // With options the value is an index into them.
  options?: string[];
}
export interface JackDef {
  id: string; label: string; help: string; signal: Signal;
  // For an input: what a cable plugged in here makes happen, in a few words.
  does?: string;
}

// Shared by every module of a rack. `beat` counts quarter notes and moves on every sample.
export interface Transport { playing: boolean; bpm: number; beat: number }
export interface ProcessorContext { sampleRate: number; seed: number; transport: Transport }

export interface Processor {
  // Called for every sample. The arrays are in the definition's order, in volts and knob values;
  // `connected[i]` is 1 when input i has a cable. It must not allocate.
  process(inputs: Float64Array, outputs: Float64Array, knobs: Float64Array, connected: Uint8Array): void;
  // Told when cables change: which inputs have one, and which outputs. What nothing is plugged into is
  // only seen, as a lamp, and need not be worked out on every sample.
  wired?(connected: Uint8Array, heard: Uint8Array): void;
  setData?(data: unknown): void;
  // Live events, such as keys.
  message?(message: unknown): void;
  // Fills numbers for the drawing and returns how many.
  view?(target: Float32Array): number;
  // What it has for things outside the rack, collected after every block.
  sent?: { count: number; now: number; at: Int32Array; bytes: Uint8Array };
}

export interface DrawState { time: number; knobs: Record<string, number>; data: unknown; view: Float32Array }
export type Draw = (c: CanvasRenderingContext2D, w: number, h: number, s: DrawState) => void;

// A panel with a picture, in place of the plain one. Everything is measured from its top left corner;
// it is as wide as the module and 368 high. The inputs and outputs are in two rows along the bottom.
export type KnobPlace = { x: number; y: number; r: number } | { x: number; top: number; travel: number };
export interface Face {
  ground: string; ink: string;
  // SVG, drawn once.
  art: string;
  knobs: Record<string, KnobPlace>;
  // The part of the picture that moves, drawn over the rest.
  live?: { x: number; y: number; w: number; h: number; draw: Draw };
  // Or the module's own screen, set into the picture. `shape` is how its corners are cut.
  window?: { x: number; y: number; w: number; h: number; shape: string };
}

export interface ModuleDef {
  type: string; name: string; job: Job; width: number;
  face?: Face;
  help: string; tryThis: string; credit?: string;
  // What can be written in it, for one that is written in. Its question mark lists them.
  words?: Array<{ id: string; label: string; help: string }>;
  // The compiled code it runs, if it is someone else's (modules/port.ts).
  port?: string;
  knobs: KnobDef[]; inputs: JackDef[]; outputs: JackDef[];
  // Settings that are not knobs, and what makes anything at all into safe ones.
  data?: unknown;
  checkData?(data: unknown): unknown;
  create(context: ProcessorContext): Processor;
  draw: Draw;
}

// One volt an octave, with 0 V at C4.
export const C4_HZ = 261.6255653;
export const voltsToHz = (volts: number) => C4_HZ * 2 ** volts;
export const GATE_VOLTS = 10;
export const isHigh = (volts: number) => volts > 1;
