import { readPatch } from '../patch/sanitize.ts';
import type { Patch } from '../patch/types.ts';
import { AccountError, type AccountApi, type KeptRack, type SharedRack } from './api.ts';

// Where in an account a rack came from or was saved to: whose session it was, whose rack it is when it
// is someone else's, and the revision that what is open was based on.
export interface CloudHome { id: string; owner: string | null; account: string; revision: number }
export type Saved = { kind: 'saved'; home: CloudHome } | { kind: 'changed'; revision: number };

export class CloudRacks {
  readonly api: AccountApi;
  private line: Promise<unknown> = Promise.resolve();
  constructor(api: AccountApi) { this.api = api; }

  private account(): string {
    const { user } = this.api.sessions;
    if (!user) throw new AccountError('Sign in first.', 401);
    return user.username.toLowerCase();
  }
  // Whether a save can go back there: not after signing out, nor as someone else.
  isHome(home: CloudHome | null): home is CloudHome { return home !== null && home.account === this.api.sessions.user?.username.toLowerCase(); }

  // Whether a rack has been saved there, so that Save need not ask where to.
  hasHome(home: CloudHome | null): boolean { return this.isHome(home) && home.revision > 0; }
  // A place for a rack that has none. It is the rack's before the save is done, so that a second save goes there too.
  fresh(): CloudHome { return { id: crypto.randomUUID(), owner: null, account: this.account(), revision: 0 }; }

  async list(): Promise<{ own: KeptRack[]; shared: SharedRack[] }> {
    // Both are asked for at once, and so for the same person.
    const [own, shared] = await Promise.all([this.api.racks(), this.api.sharedRacks()]);
    return { own: own.filter(rack => !rack.deleted), shared };
  }
  // `over` is the revision that was said to be in the way, once the person has chosen to replace it.
  async save(patch: Patch, home: CloudHome | null, over?: number): Promise<Saved> {
    const into = this.isHome(home) ? home : this.fresh(), before = this.line;
    let done = () => {};
    // One at a time, since each is based on the one before.
    this.line = new Promise<void>(resolve => { done = resolve; });
    try {
      await before;
      if (!this.isHome(into)) throw new AccountError('You were signed out before this was saved. Sign in and save again.', 401);
      into.revision = await this.api.put(into.id, into.owner, patch.name, over ?? into.revision, patch);
      return { kind: 'saved', home: into };
    } catch (error) {
      if (error instanceof AccountError && error.status === 409 && error.revision !== null) return { kind: 'changed', revision: error.revision };
      throw error;
    } finally { done(); }
  }
  async open(id: string, owner: string | null): Promise<{ ok: true; patch: Patch; home: CloudHome } | { ok: false; reason: string }> {
    const account = this.account(), { revision, rack } = await this.api.rack(id, owner), read = readPatch(rack);
    return read.ok ? { ok: true, patch: read.patch, home: { id, owner, account, revision } } : read;
  }
  remove(id: string, revision: number): Promise<void> { return this.api.remove(id, revision); }
}
