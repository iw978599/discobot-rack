import { readSession, type SessionStore } from './session.ts';

// Discobot's server, by its docs/RACK_API.md. What it sends is checked here, or where it is used.
export class AccountError extends Error {
  readonly status: number; // 0 when the server could not be reached.
  readonly revision: number | null;
  constructor(message: string, status: number, revision: number | null = null) { super(message); this.status = status; this.revision = revision; }
}

export interface KeptRack { id: string; name: string; revision: number; updatedAt: number; deleted: boolean; sharedWith: number; savedBy: string | null }
export interface SharedRack { owner: string; id: string; name: string; revision: number; updatedAt: number; savedBy: string | null }

const UNREACHED = 'Discobot’s server could not be reached. Check your connection and try again.';
const ODD = 'Discobot’s server sent something unexpected. Try again in a moment.';
const NO_RACKS = 'Discobot’s server cannot keep racks yet. Keep this one in this browser, or as a file, for now.';
const WAIT = 20_000;

type Json = Record<string, unknown>;
const isRack = (entry: Json | null): entry is Json & { id: string; name: string; revision: number; updatedAt: number } =>
  typeof entry?.id === 'string' && typeof entry.name === 'string' && typeof entry.revision === 'number' && typeof entry.updatedAt === 'number';
const entries = (value: unknown): Array<Json | null> => Array.isArray(value) ? value : [];
const word = (value: unknown) => typeof value === 'string' ? value : null;
const part = encodeURIComponent;

export class AccountApi {
  readonly sessions: SessionStore;
  private readonly address: string;
  private readonly fetcher: typeof fetch;
  constructor(address: string, sessions: SessionStore, fetcher: typeof fetch = (...request) => fetch(...request)) {
    this.address = address.replace(/\/+$/, ''); this.sessions = sessions; this.fetcher = fetcher;
  }
  get enabled(): boolean { return this.address !== ''; }

  private async ask(method: string, path: string, body?: unknown, token?: string): Promise<Json> {
    let response: Response, answer: unknown = null;
    try {
      response = await this.fetcher(this.address + path, {
        method, signal: AbortSignal.timeout(WAIT),
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new AccountError(UNREACHED, 0); }
    try { answer = await response.json(); } catch { /* refused below */ }
    const said = answer !== null && typeof answer === 'object' ? answer as Json : null;
    if (response.ok && said) return said;
    if (response.status === 401 && token) this.sessions.end(token);
    throw new AccountError(word(said?.error) ?? ODD, response.status, typeof said?.revision === 'number' ? said.revision : null);
  }
  // `always`: a route that any server with racks has, so that a 404 from it means the server is an older one.
  private async signed(method: string, path: string, body?: unknown, always = false): Promise<Json> {
    const { current } = this.sessions;
    if (!current) throw new AccountError('Sign in first.', 401);
    try { return await this.ask(method, path, body, current.token); } catch (error) {
      if (always && error instanceof AccountError && error.status === 404) throw new AccountError(NO_RACKS, 404);
      throw error;
    }
  }

  async signIn(username: string, password: string): Promise<void> {
    const session = readSession(await this.ask('POST', '/signin', { username, password }));
    if (!session) throw new AccountError(ODD, 200);
    this.sessions.begin(session);
  }
  // Signed out here at once, whether or not the server can be told.
  async signOut(): Promise<void> {
    const { current } = this.sessions;
    if (!current) return;
    this.sessions.end(current.token);
    try { await this.ask('POST', '/signout', {}, current.token); } catch { /* the session runs out by itself */ }
  }

  // The token goes as the second protocol name, never in the address. A refusal is only seen as a close.
  liveSocket(owner: string, id: string, was?: string): WebSocket | null {
    const { current } = this.sessions;
    if (!current || !this.enabled) return null;
    try { return new WebSocket(`${this.address.replace(/^http/, 'ws')}/live-racks/${part(owner)}/${part(id)}${was ? `?was=${part(was)}` : ''}`, ['discobot', current.token]); } catch { return null; }
  }

  async racks(): Promise<KeptRack[]> {
    return entries((await this.signed('GET', '/racks', undefined, true)).racks).filter(isRack).map(entry => ({
      id: entry.id, name: entry.name, revision: entry.revision, updatedAt: entry.updatedAt, deleted: entry.deleted === true,
      sharedWith: typeof entry.sharedWith === 'number' ? entry.sharedWith : 0, savedBy: word(entry.savedBy),
    }));
  }
  async sharedRacks(): Promise<SharedRack[]> {
    return entries((await this.signed('GET', '/shared-racks', undefined, true)).racks).filter(isRack).flatMap(entry => typeof entry.owner === 'string'
      ? [{ owner: entry.owner, id: entry.id, name: entry.name, revision: entry.revision, updatedAt: entry.updatedAt, savedBy: word(entry.savedBy) }] : []);
  }
  private path(id: string, owner: string | null): string { return owner === null ? `/racks/${part(id)}` : `/shared-racks/${part(owner)}/${part(id)}`; }
  async rack(id: string, owner: string | null): Promise<{ revision: number; rack: unknown }> {
    const { revision, rack } = await this.signed('GET', this.path(id, owner));
    if (typeof revision !== 'number') throw new AccountError(ODD, 200);
    return { revision, rack };
  }
  async put(id: string, owner: string | null, name: string, baseRevision: number, rack: unknown): Promise<number> {
    const { revision } = await this.signed('PUT', this.path(id, owner), { name, baseRevision, rack }, owner === null);
    if (typeof revision !== 'number') throw new AccountError(ODD, 200);
    return revision;
  }
  async remove(id: string, baseRevision: number): Promise<void> { await this.signed('POST', `/racks/${part(id)}/delete`, { baseRevision }); }
  async members(id: string): Promise<string[]> { return entries((await this.signed('GET', `/racks/${part(id)}/sharing`)).members).filter(name => typeof name === 'string') as unknown as string[]; }
  async share(id: string, username: string): Promise<void> { await this.signed('POST', `/racks/${part(id)}/share`, { username }); }
  async unshare(id: string, username: string): Promise<void> { await this.signed('POST', `/racks/${part(id)}/unshare`, { username }); }
  async leave(owner: string, id: string): Promise<void> { await this.signed('POST', `/shared-racks/${part(owner)}/${part(id)}/leave`, {}); }
}
