import { expect, test, type Frame, type Page } from '@playwright/test';

// A page that frames the rack as Discobot does, and speaks its guest protocol from the other side.
const HOST = `<!doctype html><body style="margin:0"><iframe src="./" allow="autoplay" style="width:1300px;height:560px;border:0"></iframe><script>
  const frame = document.querySelector('iframe'), wallNow = () => performance.timeOrigin + performance.now();
  window.got = []; window.heard = {};
  window.say = message => frame.contentWindow.postMessage({ discobotGuest: 1, ...message }, location.origin);
  window.wallNow = wallNow;
  addEventListener('message', ({ source, data }) => {
    if (source !== frame.contentWindow || data?.discobotGuest !== 1) return;
    if (data.type !== 'audio') { got.push(data); return; }
    const key = data.source ?? 'rack', to = heard[key] ??= { blocks: 0, peak: 0, first: 0, gaps: 0, next: 0 };
    to.blocks++;
    if (to.next && Math.abs(data.wall - to.next) > 15) to.gaps++;
    to.next = data.wall + data.left.length / data.sampleRate * 1000;
    data.left.forEach((v, i) => { const far = Math.abs(v); to.peak = Math.max(to.peak, far); if (!to.first && far > 0.005) to.first = data.wall + i / data.sampleRate * 1000; });
  });
</script>`;

type Host = Window & { got: Array<Record<string, any>>; heard: Record<string, { blocks: number; peak: number; first: number; gaps: number }>; say(message: object): void; wallNow(): number };
const got = (page: Page, type: string) => page.evaluate(type => (window as unknown as Host).got.filter(message => message.type === type), type);
const heard = (page: Page, key: string) => page.evaluate(key => (window as unknown as Host).heard[key] ?? { blocks: 0, peak: 0, first: 0, gaps: 0 }, key);
const say = (page: Page, message: object) => page.evaluate(message => (window as unknown as Host).say(message), message);
const SOURCES = [{ id: 'synth:1', name: 'Synth 1', kind: 'synth' }, { id: 'drums', name: 'Drums', kind: 'drums' }];

let rack: Frame;
test.beforeEach(async ({ page }) => {
  await page.route('**/host.html', route => route.fulfill({ contentType: 'text/html', body: HOST }));
  await page.goto('host.html');
  await expect.poll(async () => (await got(page, 'ready')).length).toBe(1);
  rack = page.frames()[1];
  await say(page, { type: 'hello', host: 'discobot', latencyMs: 120 });
  await say(page, { type: 'audio', on: true });
  await say(page, { type: 'transport', playing: false });
});
const play = (page: Page, lead = 900, bpm = 120) => page.evaluate(([lead, bpm]) => {
  const host = window as unknown as Host, anchorWall = host.wallNow() + lead;
  host.say({ type: 'transport', playing: true, bpm, anchorWall, anchorBeat: 0 });
  return anchorWall;
}, [lead, bpm]);

test("Discobot's transport plays the rack, early by the latency, and stops it", async ({ page }) => {
  await expect(rack.getByText('With Discobot')).toBeVisible();
  await expect(rack.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0);
  const anchor = await play(page, 900, 93);
  await expect(rack.getByLabel('Tempo')).toHaveText('93');
  await expect.poll(async () => (await heard(page, 'rack')).peak, { timeout: 15_000 }).toBeGreaterThan(0.05);
  const { first } = await heard(page, 'rack');
  expect(Math.abs(first - (anchor - 120))).toBeLessThan(40);
  await say(page, { type: 'transport', playing: false });
  await page.waitForTimeout(300);
  await page.evaluate(() => { (window as unknown as Host).heard = {}; });
  await expect.poll(async () => (await heard(page, 'rack')).blocks).toBeGreaterThan(5);
  expect((await heard(page, 'rack')).peak).toBe(0);
});

test('Play With has the rack play a lane, and its sound goes back to that lane only', async ({ page }) => {
  await say(page, { type: 'sources', sources: SOURCES });
  await say(page, { type: 'offerNotes', source: 'synth:1' });
  await expect.poll(async () => (await got(page, 'selectNotes')).at(-1)?.sources).toEqual([{ id: 'synth:1', mode: 'play' }]);
  await say(page, { type: 'notesSelected', sources: [{ id: 'synth:1', mode: 'play' }] });
  await expect(rack.locator('.mod[data-type="discobot-lane"]')).toBeInViewport();
  await expect(rack.getByText('New here?')).toHaveCount(0);
  const anchor = await play(page);
  const wall = anchor + 500;
  await say(page, { type: 'notes', source: 'synth:1', events: [{ kind: 'note', id: 1, note: 64, velocity: 1, wall, durationMs: 300 }] });
  await expect.poll(async () => (await heard(page, 'synth:1')).peak, { timeout: 15_000 }).toBeGreaterThan(0.05);
  expect(Math.abs((await heard(page, 'synth:1')).first - (wall - 120))).toBeLessThan(40);
  expect((await heard(page, 'rack')).peak).toBe(0);
});

test('a key played while Discobot is stopped is heard', async ({ page }) => {
  await say(page, { type: 'sources', sources: SOURCES });
  await say(page, { type: 'offerNotes', source: 'synth:1' });
  await say(page, { type: 'notesSelected', sources: [{ id: 'synth:1', mode: 'play' }] });
  await page.evaluate(() => { const host = window as unknown as Host; host.say({ type: 'notes', source: 'synth:1', events: [{ kind: 'on', id: 7, note: 60, velocity: 1, wall: host.wallNow() }] }); });
  await expect.poll(async () => (await heard(page, 'synth:1')).peak, { timeout: 15_000 }).toBeGreaterThan(0.05);
  await page.evaluate(() => { const host = window as unknown as Host; host.say({ type: 'notes', source: 'synth:1', events: [{ kind: 'off', id: 7, wall: host.wallNow() }] }); });
  await page.waitForTimeout(3000);
  await page.evaluate(() => { (window as unknown as Host).heard = {}; });
  await expect.poll(async () => (await heard(page, 'synth:1')).blocks).toBeGreaterThan(5);
  expect((await heard(page, 'synth:1')).peak).toBeLessThan(0.001);
});

test('its settings are the patch, are told of when changed, and are not kept in this browser', async ({ page }) => {
  const before = await rack.evaluate(() => localStorage.getItem('discobot-rack:current'));
  const cutoff = rack.getByRole('textbox', { name: 'Filter Cutoff value' });
  await cutoff.fill('1.5k'); await cutoff.press('Enter');
  await expect.poll(async () => (await got(page, 'stateChanged')).length).toBeGreaterThan(0);
  await say(page, { type: 'getState', id: 'ask:1' });
  await expect.poll(async () => (await got(page, 'state')).length).toBe(1);
  const { state } = (await got(page, 'state'))[0];
  expect(state.modules.find((module: { type: string }) => module.type === 'filter').knobs.cutoff).toBe(1500);
  state.modules.find((module: { type: string }) => module.type === 'filter').knobs.cutoff = 300;
  await say(page, { type: 'setState', state });
  await expect(cutoff).toHaveValue('300 Hz');
  await expect(rack.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  await page.waitForTimeout(700);
  expect(await rack.evaluate(() => localStorage.getItem('discobot-rack:current'))).toBe(before);
});
