import type { Shelf } from '../patch/files.ts';

// Who is signed in. Discobot is at the same address and keeps its session under the same key, so that
// signing in or out of either counts for both (docs/RACK_API.md in Discobot).
export const SESSION_KEY = 'discobot_session_v1';

export interface User { username: string; owner: boolean; createdAt: number }
export interface Session { token: string; user: User }

export function readSession(value: unknown): Session | null {
  const { token, user } = (value ?? {}) as { token?: unknown; user?: Partial<User> | null };
  if (typeof token !== 'string' || !token || typeof user?.username !== 'string' || !user.username) return null;
  return { token, user: { username: user.username, owner: user.owner === true, createdAt: typeof user.createdAt === 'number' ? user.createdAt : 0 } };
}

export class SessionStore {
  private readonly storage: Shelf;
  private readonly listeners = new Set<() => void>();
  current: Session | null;
  constructor(storage: Shelf) { this.storage = storage; this.current = this.stored(); }

  get user(): User | null { return this.current?.user ?? null; }
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };

  private stored(): Session | null { try { return readSession(JSON.parse(this.storage.getItem(SESSION_KEY) ?? 'null')); } catch { return null; } }
  private take(session: Session | null): void {
    if (session?.token === this.current?.token && session?.user.username === this.current?.user.username) return;
    this.current = session;
    for (const listener of this.listeners) listener();
  }

  // With storage turned off, the session lasts until the page is closed.
  begin(session: Session): void {
    try { this.storage.setItem(SESSION_KEY, JSON.stringify(session)); } catch { /* as above */ }
    this.take(session);
  }
  // Ends this session only: the studio may have begun another since.
  end(token: string): void {
    const stored = this.stored();
    if (stored && stored.token !== token) { this.take(stored); return; }
    try { this.storage.removeItem(SESSION_KEY); } catch { /* there was none */ }
    if (this.current?.token === token) this.take(null);
  }
  // From the window's `storage` event; a null key is the whole of storage being cleared.
  changedElsewhere(key: string | null): void { if (key === null || key === SESSION_KEY) this.take(this.stored()); }
}
