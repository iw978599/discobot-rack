import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../pwa/service-worker.js', import.meta.url), 'utf8');

// Runs the worker with caches and a network made of maps.
function worker(stored: Record<string, string[]>, online = true) {
  const asked: string[] = [];
  const caches = new Map(Object.entries(stored).map(([name, urls]) => [name, new Map(urls.map(url => [url, `${name} ${url}`]))]));
  const heard: Record<string, (event: unknown) => void> = {}, base = 'https://site.test/discobot-rack/';
  const open = async (name: string) => {
    if (!caches.has(name)) caches.set(name, new Map());
    const cache = caches.get(name)!, urlOf = (item: string | { url: string }) => new URL(typeof item === 'string' ? item : item.url, base).href;
    return { addAll: async (list: Array<{ url: string }>) => { for (const { url } of list) cache.set(urlOf(url), `${name} ${url.slice(base.length)}`); }, match: async (item: string) => cache.get(urlOf(item)), put: async (item: string, value: { body: string }) => { cache.set(urlOf(item), value.body); } };
  };
  const self = { location: new URL(`${base}sw.js`), skipWaiting: async () => {}, clients: { claim: async () => {} }, addEventListener: (type: string, listener: (event: unknown) => void) => { heard[type] = listener; } };
  vm.runInNewContext(source.replace('__VERSION__', 'new').replace('__FILES__', '["./","assets/app.js","audio-worklet.js"]'), {
    self, URL, Promise, Request: class { url: string; cache: string; constructor(url: URL, options: { cache: string }) { this.url = url.href; this.cache = options.cache; asked.push(this.cache); } }, caches: { open, keys: async () => [...caches.keys()], delete: async (name: string) => caches.delete(name) },
    fetch: async (item: { url: string }) => { if (!online) throw new Error('offline'); return { ok: true, body: `network ${item.url}`, clone() { return this; } }; },
  });
  const run = async (type: string, more: object = {}) => { let result: unknown; const wait = (value: unknown) => { result = value; }; heard[type]({ waitUntil: wait, respondWith: wait, ...more }); return result as Promise<any>; };
  return { caches, asked, run, get: (url: string, mode = 'cors') => run('fetch', { request: { url: new URL(url, base).href, method: 'GET', mode } }) };
}

test("Discobot's caches, which share this address, are never touched", async () => {
  const { caches, run } = worker({ 'discobot-abc': [], 'rack-app-old': [], other: [] });
  await run('install'); await run('activate');
  assert.deepEqual([...caches.keys()].sort(), ['discobot-abc', 'other', 'rack-app-new']);
  // Discobot's worker clears out every cache that starts with its own name.
  assert.ok(![...caches.keys()].some(name => name.startsWith('discobot-rack')));
});

test('with no network the rack opens from what was kept', async () => {
  const { run, get } = worker({}, false);
  await run('install');
  assert.equal(await get('./', 'navigate'), 'rack-app-new ');
  assert.equal(await get('audio-worklet.js'), 'rack-app-new audio-worklet.js');
});

test('with a network the page is the newest, and files that never change are not fetched again', async () => {
  const { run, get } = worker({});
  await run('install');
  assert.match((await get('./', 'navigate')).body, /^network/);
  assert.equal(await get('assets/app.js'), 'rack-app-new assets/app.js');
});

test('what is kept is fetched anew, not taken from an older build', async () => {
  const { run, asked } = worker({});
  await run('install');
  assert.deepEqual(asked, ['reload', 'reload', 'reload']);
});

test('the code of a module is fetched when first used, and kept', async () => {
  const { caches, run, get } = worker({});
  await run('install');
  assert.match((await get('assets/voices-abc.wasm')).body, /^network/);
  assert.match(await get('assets/voices-abc.wasm'), /^network/);
  await get('assets/other.js');
  assert.ok(![...caches.get('rack-app-new')!.keys()].some(url => url.endsWith('other.js')));
});

test('other addresses are left to the browser', async () => {
  const { run } = worker({});
  assert.equal(await run('fetch', { request: { url: 'https://elsewhere.test/x', method: 'GET', mode: 'cors' } }), undefined);
  assert.equal(await run('fetch', { request: { url: 'https://site.test/discobot/', method: 'GET', mode: 'navigate' } }), undefined);
});
