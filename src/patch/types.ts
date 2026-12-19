// A patch is plain JSON: what is in the rack, how it is set and what is plugged into what.
export interface PatchModule { id: string; type: string; row: number; knobs: Record<string, number>; data?: unknown }
export interface JackRef { module: string; jack: string }
// `from` is always an output and `to` an input.
export interface PatchCable { id: string; from: JackRef; to: JackRef }
export interface Patch {
  version: 1; name: string; tempo: number; volume: number; seed: number;
  // Left to right within a row.
  modules: PatchModule[];
  cables: PatchCable[];
}
