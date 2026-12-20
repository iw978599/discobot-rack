import test from 'node:test';
import assert from 'node:assert/strict';
import { AccountApi, AccountError } from '../src/account/api.ts';
import { CloudRacks } from '../src/account/racks.ts';
import { SESSION_KEY, SessionStore } from '../src/account/session.ts';
import { openingPatch } from '../src/patch/opening.ts';
import { setKnob, setName } from '../src/patch/ops.ts';

// A stand-in for Discobot's server, by its docs/RACK_API.md.
function world({ racks = true } = {}) {
  const kept = new Map<string, string>(), shelf = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value); }, removeItem: (key: string) => { kept.delete(key); } };
  const people: Record<string, string> = { ann: 'correct horse', bob: 'battery staple' }, tokens = new Map<string, string>();
  interface Row { owner: string; id: string; name: string; revision: number; updatedAt: number; deleted: boolean; rack: unknown; savedBy: string; members: string[] }
  const rows: Row[] = [], asked: Array<{ method: string; path: string; token: string }> = [];
  let clock = 1000, count = 0, down = false, before: (() => void) | null = null;
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const fetcher = async (address: string | URL | Request, options: RequestInit = {}): Promise<Response> => {
    if (down) throw new TypeError('Failed to fetch');
    before?.(); before = null;
    const path = String(address).replace('https://api.test', ''), method = options.method ?? 'GET', body = options.body ? JSON.parse(String(options.body)) : {};
    const token = (new Headers(options.headers).get('Authorization') ?? '').replace('Bearer ', ''), me = tokens.get(token);
    asked.push({ method, path, token });
    if (path === '/signin') {
      if (people[body.username?.toLowerCase()] !== body.password) return answer(401, { error: 'Wrong username or password.' });
      const made = `token-${++count}`; tokens.set(made, body.username.toLowerCase());
      return answer(200, { token: made, user: { username: body.username, owner: false, createdAt: 5 } });
    }
    if (!me) return answer(401, { error: 'You have been signed out. Sign in again.' });
    if (path === '/signout') { tokens.delete(token); return answer(200, { ok: true }); }
    if (!racks) return answer(404, { error: 'Not found.' });
    const put = (row: Row | undefined, owner: string, id: string) => {
      if (!Array.isArray(body.rack?.modules)) return answer(400, { error: 'That is not a rack.' });
      if ((row?.revision ?? 0) !== body.baseRevision) return answer(409, { error: 'It was changed somewhere else.', revision: row?.revision ?? 0 });
      if (!row) { rows.push({ owner, id, name: body.name, revision: 1, updatedAt: clock++, deleted: false, rack: body.rack, savedBy: me, members: [] }); return answer(201, { revision: 1 }); }
      Object.assign(row, { name: body.name, rack: body.rack, revision: row.revision + 1, updatedAt: clock++, deleted: false, savedBy: me });
      return answer(200, { revision: row.revision });
    };
    const mine = /^\/racks(?:\/([^/]+)(?:\/(\w+))?)?$/.exec(path), others = /^\/shared-racks(?:\/([^/]+)\/([^/]+)(?:\/(\w+))?)?$/.exec(path);
    if (mine) {
      const [, id, action] = mine, row = rows.find(entry => entry.owner === me && entry.id === id);
      if (!id) return answer(200, { racks: rows.filter(entry => entry.owner === me).sort((a, b) => b.updatedAt - a.updatedAt).map(({ id, name, revision, updatedAt, deleted, members, savedBy }) => ({ id, name, revision, updatedAt, deleted, ...(members.length ? { sharedWith: members.length, savedBy } : {}) })) });
      if (method === 'PUT') return put(row, me, id);
      if (!row || row.deleted) return answer(404, { error: 'That rack is not in your account.' });
      if (method === 'GET' && !action) return answer(200, { id, name: row.name, revision: row.revision, updatedAt: row.updatedAt, rack: row.rack });
      if (action === 'sharing') return answer(200, { members: row.members });
      if (action === 'share') { if (!people[body.username.toLowerCase()]) return answer(404, { error: 'No account has that username.' }); row.members.push(body.username.toLowerCase()); return answer(200, { ok: true }); }
      if (action === 'unshare') { row.members = row.members.filter(name => name !== body.username); return answer(200, { ok: true }); }
      if (action === 'delete') { if (row.revision !== body.baseRevision) return answer(409, { error: 'It was changed somewhere else.', revision: row.revision }); row.deleted = true; row.revision++; return answer(200, { ok: true }); }
    }
    if (others) {
      const [, owner, id, action] = others, row = rows.find(entry => entry.owner === owner && entry.id === id && entry.members.includes(me) && !entry.deleted);
      if (!owner) return answer(200, { racks: rows.filter(entry => entry.members.includes(me) && !entry.deleted).map(({ owner, id, name, revision, updatedAt, savedBy }) => ({ owner, id, name, revision, updatedAt, savedBy })) });
      if (!row) return answer(404, { error: 'That rack is not shared with you.' });
      if (method === 'PUT') return put(row, owner, id);
      if (action === 'leave') { row.members = row.members.filter(name => name !== me); return answer(200, { ok: true }); }
      return answer(200, { id, name: row.name, revision: row.revision, updatedAt: row.updatedAt, rack: row.rack });
    }
    return answer(404, { error: 'Not found.' });
  };
  const sessions = new SessionStore(shelf), api = new AccountApi('https://api.test', sessions, fetcher as typeof fetch), cloud = new CloudRacks(api);
  return { kept, shelf, rows, asked, tokens, sessions, api, cloud, cut: (off: boolean) => { down = off; }, onNext: (then: () => void) => { before = then; } };
}
const named = (name: string, cutoff = 600) => setKnob(setName(openingPatch(), name), 'm3', 'cutoff', cutoff);
const refusal = async (work: Promise<unknown>) => { try { await work; } catch (error) { assert.ok(error instanceof AccountError); return error; } throw new Error('it was not refused'); };

test("signing in writes the session as the studio keeps it, and signing out takes it away", async () => {
  const { kept, api, sessions } = world();
  await api.signIn('Ann', 'correct horse');
  assert.deepEqual(JSON.parse(kept.get(SESSION_KEY)!), { token: 'token-1', user: { username: 'Ann', owner: false, createdAt: 5 } });
  assert.equal(sessions.user?.username, 'Ann');
  await api.signOut();
  assert.equal(kept.has(SESSION_KEY), false);
  assert.equal(sessions.user, null);
});

test('a wrong password is refused in words, and signs nobody out', async () => {
  const { api, sessions } = world();
  assert.equal((await refusal(api.signIn('Ann', 'nope'))).message, 'Wrong username or password.');
  await api.signIn('Ann', 'correct horse');
  await refusal(api.signIn('Ann', 'nope'));
  assert.equal(sessions.user?.username, 'Ann');
});

test('signed in to the studio is signed in here, and what the studio does later is noticed and not written back', () => {
  const { shelf, kept } = world();
  kept.set(SESSION_KEY, JSON.stringify({ token: 't', user: { username: 'Ann', owner: true, createdAt: 1 } }));
  let writes = 0, told = 0;
  const sessions = new SessionStore({ ...shelf, setItem: () => { writes++; }, removeItem: () => { writes++; } });
  sessions.subscribe(() => { told++; });
  assert.equal(sessions.user?.username, 'Ann');
  kept.delete(SESSION_KEY);
  sessions.changedElsewhere('something-else');
  assert.equal(sessions.user?.username, 'Ann');
  sessions.changedElsewhere(SESSION_KEY);
  assert.deepEqual([sessions.user], [null]);
  kept.set(SESSION_KEY, JSON.stringify({ token: 'u', user: { username: 'Bob' } }));
  sessions.changedElsewhere(null);
  assert.equal(sessions.user?.username, 'Bob');
  assert.deepEqual([writes, told], [0, 2]);
});

test('a session that makes no sense is nobody', () => {
  for (const bad of ['{', 'null', '7', '{}', '{"token":5,"user":{"username":"x"}}', '{"token":"x"}', '{"token":"","user":{"username":"x"}}']) {
    assert.equal(new SessionStore({ getItem: () => bad, setItem: () => {}, removeItem: () => {} }).user, null, bad);
  }
  assert.equal(new SessionStore({ getItem: () => { throw new Error('no'); }, setItem: () => {}, removeItem: () => {} }).user, null);
});

test('a session that is over is forgotten, but not one the studio has begun meanwhile', async () => {
  const { api, sessions, tokens, kept, onNext } = world();
  await api.signIn('Ann', 'correct horse');
  tokens.clear();
  await refusal(api.racks());
  assert.equal(sessions.user, null);
  await api.signIn('Ann', 'correct horse');
  tokens.clear();
  // While the request is on its way, the studio signs in again.
  onNext(() => { kept.set(SESSION_KEY, JSON.stringify({ token: 'newer', user: { username: 'Ann' } })); });
  await refusal(api.racks());
  assert.ok(kept.get(SESSION_KEY)!.includes('newer'));
  assert.equal(sessions.current?.token, 'newer');
});

test('a rack is saved to the account, saved again in its place, opened and deleted', async () => {
  const { api, cloud, rows } = world();
  await api.signIn('Ann', 'correct horse');
  const first = await cloud.save(named('Bass'), null);
  assert.ok(first.kind === 'saved');
  assert.match(first.home.id, /^[0-9a-f]{8}-[0-9a-f]{4}-/);
  const again = await cloud.save(named('Bass', 900), first.home);
  assert.ok(again.kind === 'saved' && again.home === first.home && first.home.revision === 2);
  const { own } = await cloud.list();
  assert.deepEqual(own.map(rack => [rack.name, rack.revision]), [['Bass', 2]]);
  const opened = await cloud.open(own[0].id, null);
  assert.ok(opened.ok && opened.patch.modules[2].knobs.cutoff === 900 && opened.home.revision === 2);
  await cloud.remove(own[0].id, 2);
  assert.deepEqual((await cloud.list()).own, []);
  assert.equal(rows.length, 1, 'a marker is left');
});

test('a save that has been overtaken replaces nothing until it is told to', async () => {
  const { api, cloud, rows } = world();
  await api.signIn('Ann', 'correct horse');
  const saved = await cloud.save(named('Bass', 100), null);
  assert.ok(saved.kind === 'saved');
  rows[0].revision = 5; (rows[0] as { rack: unknown }).rack = named('Bass', 777);
  const overtaken = await cloud.save(named('Bass', 200), saved.home);
  assert.deepEqual(overtaken, { kind: 'changed', revision: 5 });
  assert.equal((rows[0].rack as ReturnType<typeof named>).modules[2].knobs.cutoff, 777);
  assert.deepEqual([saved.home.revision], [1], 'it still knows what it was based on');
  const forced = await cloud.save(named('Bass', 200), saved.home, 5);
  assert.ok(forced.kind === 'saved' && saved.home.revision === 6);
});

test('two saves at once go one after the other, to the same place', async () => {
  const { api, cloud, rows } = world();
  await api.signIn('Ann', 'correct horse');
  const home = cloud.fresh();
  assert.equal(cloud.hasHome(home), false);
  const both = await Promise.all([cloud.save(named('Bass', 100), home), cloud.save(named('Bass', 200), home)]);
  assert.deepEqual(both.map(saved => saved.kind), ['saved', 'saved']);
  assert.deepEqual(rows.map(row => [row.revision, (row.rack as ReturnType<typeof named>).modules[2].knobs.cutoff]), [[2, 200]]);
  assert.equal(cloud.hasHome(home), true);
});

test('a save still waiting when someone else signs in does not go to them', async () => {
  const { api, cloud, rows, sessions } = world();
  await api.signIn('Ann', 'correct horse');
  const home = cloud.fresh(), waiting = refusal(Promise.all([cloud.save(named('Bass'), home), cloud.save(named('Bass', 200), home)]));
  sessions.begin({ token: 'b', user: { username: 'Bob', owner: false, createdAt: 0 } });
  assert.match((await waiting).message, /signed out before/);
  assert.equal(rows.filter(row => row.owner === 'bob').length, 0);
});

test('a rack is shared, opened and saved by someone else, and left', async () => {
  const ann = world();
  await ann.api.signIn('Ann', 'correct horse');
  const saved = await ann.cloud.save(named('Bass'), null);
  assert.ok(saved.kind === 'saved');
  const { id } = saved.home;
  assert.equal((await refusal(ann.api.share(id, 'nobody'))).message, 'No account has that username.');
  await ann.api.share(id, 'Bob');
  assert.deepEqual(await ann.api.members(id), ['bob']);
  await ann.api.signIn('Bob', 'battery staple');
  const { own, shared } = await ann.cloud.list();
  assert.deepEqual([own.length, shared.map(rack => [rack.owner, rack.name])], [0, [['ann', 'Bass']]]);
  const opened = await ann.cloud.open(id, 'ann');
  assert.ok(opened.ok && opened.home.owner === 'ann');
  assert.ok((await ann.cloud.save(named('Bass', 5000), opened.home)).kind === 'saved');
  assert.equal(ann.rows[0].savedBy, 'bob');
  await ann.api.leave('ann', id);
  assert.deepEqual((await ann.cloud.list()).shared, []);
});

test("a rack of someone else's account, or of one signed out of, is not saved over", async () => {
  const { api, cloud, rows } = world();
  await api.signIn('Ann', 'correct horse');
  const saved = await cloud.save(named('Bass'), null);
  assert.ok(saved.kind === 'saved');
  assert.equal(cloud.isHome(saved.home), true);
  await api.signOut();
  assert.equal(cloud.isHome(saved.home), false);
  await api.signIn('Bob', 'battery staple');
  assert.equal(cloud.isHome(saved.home), false);
  const mine = await cloud.save(named('Bass'), saved.home);
  assert.ok(mine.kind === 'saved' && mine.home !== saved.home);
  assert.deepEqual(rows.map(row => row.owner), ['ann', 'bob']);
});

test('a server that has no racks yet says so, and not that they are gone', async () => {
  const { api, cloud } = world({ racks: false });
  await api.signIn('Ann', 'correct horse');
  for (const work of [cloud.list(), cloud.save(named('Bass'), null)]) assert.match((await refusal(work)).message, /cannot keep racks yet/);
});

test('with no connection it says so', async () => {
  const { api, cloud, cut, sessions } = world();
  await api.signIn('Ann', 'correct horse');
  cut(true);
  const error = await refusal(cloud.list());
  assert.equal(error.status, 0);
  assert.match(error.message, /could not be reached/);
  assert.ok(sessions.user, 'and nobody is signed out');
  await api.signOut();
  assert.equal(sessions.user, null, 'signing out works without one');
});

test('what the server sends is not trusted', async () => {
  const { api, cloud, rows } = world();
  await api.signIn('Ann', 'correct horse');
  await cloud.save(named('Bass'), null);
  (rows[0] as { rack: unknown }).rack = { version: 9, modules: [], cables: [] };
  const opened = await cloud.open(rows[0].id, null);
  assert.deepEqual(opened, { ok: false, reason: 'This patch was made by a newer version of the rack.' });
  const odd = new AccountApi('https://api.test', new SessionStore({ getItem: () => '{"token":"x","user":{"username":"x"}}', setItem: () => {}, removeItem: () => {} }), (async () => new Response('{"racks":[null,{"id":7},{"id":"a","name":"b"},{"id":"a","name":"b","revision":1,"updatedAt":2,"deleted":false}]}')) as unknown as typeof fetch);
  assert.deepEqual((await odd.racks()).map(rack => rack.id), ['a']);
});

test('without an address for the server there are no accounts', () => {
  const { sessions } = world();
  assert.equal(new AccountApi('', sessions).enabled, false);
});
