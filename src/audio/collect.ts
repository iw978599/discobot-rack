// Gathers the engine's sound into blocks to be sent to Discobot: the rack's own, and each lane's.

export interface Sound { source: string | null; left: Float32Array; right: Float32Array }
export interface Block { frame: number; sounds: Sound[] }

export class Collector {
  private readonly size: number;
  private sounds: Sound[] = [];
  private key = '';
  private at = 0;
  private start = 0;
  constructor(size = 1024) { this.size = size; }

  // Takes one quantum that began at `frame`; gives a block whenever one is full, or the lanes change.
  push(frame: number, left: Float32Array, right: Float32Array, lanes: Array<{ source: string; left: Float32Array; right: Float32Array }>): Block | null {
    const key = lanes.map(lane => lane.source).join();
    let done: Block | null = null;
    if (this.at > 0 && key !== this.key) done = this.finish();
    if (this.at === 0) {
      this.key = key; this.start = frame;
      this.sounds = [null, ...lanes.map(lane => lane.source)].map(source => ({ source, left: new Float32Array(this.size), right: new Float32Array(this.size) }));
    }
    this.sounds[0].left.set(left, this.at); this.sounds[0].right.set(right, this.at);
    for (let n = 0; n < lanes.length; n++) {
      this.sounds[n + 1].left.set(lanes[n].left.subarray(0, left.length), this.at);
      this.sounds[n + 1].right.set(lanes[n].right.subarray(0, left.length), this.at);
    }
    this.at += left.length;
    return this.at + left.length > this.size ? this.finish() : done;
  }
  // What there is of a block that is not yet full.
  flush(): Block | null { return this.at > 0 ? this.finish() : null; }
  private finish(): Block {
    const { at, start } = this;
    this.at = 0;
    return { frame: start, sounds: this.sounds.map(sound => (at === this.size ? sound : { ...sound, left: sound.left.slice(0, at), right: sound.right.slice(0, at) })) };
  }
}
