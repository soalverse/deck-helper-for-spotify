// Runs the built plugin on a pretend deck with a pretend Spotify.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { WebSocketServer } = require('ws');

const ROOT = path.join(__dirname, '..', 'com.soalverse.deckhelper.sdPlugin');
const LIST = 'spotify:playlist:1111111111111111111111';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fixed = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'static', 'keys')).map((file) => [`data:image/png;base64,${fs.readFileSync(path.join(ROOT, 'static', 'keys', file)).toString('base64')}`, file.replace('.png', '')]));

async function deck(t, start = {}, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deckhelper-'));
  const file = path.join(dir, 'world.json');
  const pictures = http.createServer((_, res) => res.end('jpeg')).listen(0, '127.0.0.1');
  await new Promise((resolve) => pictures.on('listening', resolve));
  const set = (more) => { const was = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; fs.writeFileSync(`${file}.t`, JSON.stringify({ ...was, ...more })); fs.renameSync(`${file}.t`, file); };
  set({ open: true, playing: false, shuffle: false, repeat: 'None', muted: false, songs: ['One', 'Two', 'Three'], on: 0, position: 40, at: Date.now(), liked: [], picture: `http://127.0.0.1:${pictures.address().port}/`, ...start });
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((resolve) => server.on('listening', resolve));
  const d = { set, world: () => JSON.parse(fs.readFileSync(file, 'utf8')), log: () => (fs.existsSync(`${file}.log`) ? fs.readFileSync(`${file}.log`, 'utf8').trim().split('\n') : []), shown: {}, titles: {}, alerts: [], sent: 0, replies: [], settings: {} };
  const connected = new Promise((resolve) => server.on('connection', (ws) => { d.ws = ws; ws.on('message', (raw) => {
    const { event, context, payload } = JSON.parse(raw);
    if (event === 'registerPlugin') resolve();
    if (event === 'setImage') { d.sent++; d.shown[context] = fixed[payload.image] || payload.image; }
    if (event === 'setTitle') d.titles[context] = payload.title;
    if (event === 'showAlert') d.alerts.push(context);
    if (event === 'setSettings') d.settings[context] = payload;
    if (event === 'sendToPropertyInspector') d.replies.push(payload);
  }); }));
  d.child = spawn(process.env.DECKHELPER_NODE || process.execPath, [path.join(ROOT, 'plugin', 'index.js'), '-port', String(server.address().port), '-pluginUUID', 'x', '-registerEvent', 'registerPlugin', '-info', '{}'], { env: { ...process.env, DECKHELPER_WORLD: file, DECKHELPER_HELPER: path.join(__dirname, 'fake-helper.js'), DECKHELPER_CLI: path.join(__dirname, 'fake-cli.js'), ...env }, stdio: ['ignore', 'ignore', 'pipe'] });
  d.errors = ''; d.child.stderr.on('data', (text) => { d.errors += text; });
  d.closed = new Promise((resolve) => d.child.on('exit', resolve));
  const send = (event, kind, payload = {}) => d.ws.send(JSON.stringify({ event, action: `com.soalverse.deckhelper.${kind}`, context: kind, payload }));
  d.add = (kind, settings = {}) => send('willAppear', kind, { settings, coordinates: { column: 0, row: 0 } });
  d.remove = (kind) => send('willDisappear', kind);
  d.press = (kind) => { send('keyDown', kind); send('keyUp', kind); };
  d.panel = (payload) => send('sendToPlugin', 'playlist', payload);
  d.until = async (check, what, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (check()) return; await sleep(25); } assert.fail(`never happened: ${what || check} ${JSON.stringify({ shown: d.shown, titles: d.titles, log: d.log(), errors: d.errors })}`); };
  t.after(async () => { d.ws?.close(); await Promise.race([d.closed, sleep(2000)]); d.child.kill(); server.close(); pictures.close(); await sleep(200); fs.rmSync(dir, { recursive: true, force: true }); assert.equal(d.errors, ''); });
  await connected;
  return d;
}

test('every key shows the right picture and works', async (t) => {
  const d = await deck(t);
  for (const kind of ['cover', 'title', 'play', 'previous', 'next', 'back10', 'forward10', 'shuffle', 'repeat', 'like', 'mute', 'dj']) d.add(kind);
  d.add('playlist', { uri: LIST });
  await d.until(() => d.shown.cover === 'cover:One' && d.shown.title === 'title:One/Someone' && d.shown.playlist === 'playlist-cover', 'covers and title');
  assert.deepEqual(['play', 'shuffle', 'repeat', 'like', 'mute', 'dj', 'back10'].map((k) => d.shown[k]), ['play', 'shuffle', 'repeat', 'like', 'mute', 'dj', 'back10']);
  d.press('play'); await d.until(() => d.shown.play === 'pause' && d.world().playing);
  d.press('cover'); await d.until(() => d.shown.play === 'play' && !d.world().playing);
  d.press('shuffle'); await d.until(() => d.shown.shuffle === 'shuffle-on' && d.world().shuffle);
  for (const [mode, image] of [['List', 'repeat-on'], ['Track', 'repeat-one-on'], ['None', 'repeat']]) { d.press('repeat'); await d.until(() => d.shown.repeat === image && d.world().repeat === mode, mode); }
  d.press('mute'); await d.until(() => d.shown.mute === 'mute-on' && d.world().muted);
  d.press('like'); await d.until(() => d.shown.like === 'like-on' && d.world().liked.length === 1);
  d.press('next'); await d.until(() => d.shown.cover === 'cover:Two' && d.shown.title === 'title:Two/Someone' && d.shown.like === 'like', 'next song, not liked');
  d.press('previous'); await d.until(() => d.shown.cover === 'cover:One' && d.shown.like === 'like-on', 'first song, liked');
  d.press('like'); await d.until(() => d.shown.like === 'like' && !d.world().liked.length);
  d.press('forward10'); await d.until(() => d.world().position === 50);
  d.press('playlist'); await d.until(() => d.log().includes(`cli play ${LIST}`));
  d.press('dj'); await d.until(() => d.log().includes('cli play spotify:playlist:37i9dQZF1EYkqdzj48dyYq'));
  assert.deepEqual(d.alerts, []);
});

test('fast presses all count and never cross', async (t) => {
  const d = await deck(t);
  for (const kind of ['play', 'shuffle', 'repeat', 'like', 'forward10', 'back10', 'mute']) d.add(kind);
  await d.until(() => d.shown.play === 'play' && d.shown.like === 'like'); await sleep(400);
  for (let i = 0; i < 7; i++) { d.press('shuffle'); d.press('play'); d.press('mute'); }
  for (let i = 0; i < 4; i++) d.press('repeat');
  for (let i = 0; i < 5; i++) d.press('like');
  await d.until(() => d.shown.like === 'like-on' && d.world().liked.length === 1 && d.log().filter((l) => l.startsWith('cli library')).length === 5, 'five likes');
  await sleep(1500);
  const w = d.world();
  assert.deepEqual([w.shuffle, w.playing, w.muted, w.repeat], [true, true, true, 'List']);
  assert.deepEqual([d.shown.shuffle, d.shown.play, d.shown.mute, d.shown.repeat], ['shuffle-on', 'pause', 'mute-on', 'repeat-on']);
  d.set({ playing: false, position: 40 }); await sleep(1300);
  for (let i = 0; i < 3; i++) d.press('forward10');
  await d.until(() => d.world().position === 70, 'three jumps make 30 seconds');
  for (let i = 0; i < 12; i++) d.press('back10');
  await d.until(() => d.world().position === 0, 'stops at the start');
});

test('changes made in Spotify itself show up, and nothing is sent while nothing changes', async (t) => {
  const d = await deck(t);
  for (const kind of ['cover', 'title', 'play', 'shuffle', 'mute']) d.add(kind);
  await d.until(() => d.shown.cover === 'cover:One' && d.shown.title === 'title:One/Someone');
  await sleep(3000);
  const before = d.sent; await sleep(2500); assert.equal(d.sent, before);
  d.set({ on: 2, playing: true, shuffle: true, muted: true });
  await d.until(() => d.shown.cover === 'cover:Three' && d.shown.play === 'pause' && d.shown.shuffle === 'shuffle-on' && d.shown.mute === 'mute-on');
});

test('closing Spotify, and opening it from a key', async (t) => {
  const d = await deck(t, { playing: true, shuffle: true });
  for (const kind of ['cover', 'title', 'play', 'shuffle', 'next', 'dj']) d.add(kind);
  await d.until(() => d.shown.cover === 'cover:One');
  d.set({ open: false });
  await d.until(() => d.shown.cover === 'cover' && d.shown.title === 'title:Spotify is closed/' && d.shown.play === 'play' && d.shown.shuffle === 'shuffle');
  d.press('next'); await d.until(() => d.alerts.includes('next') && d.titles.next === 'Spotify\nis closed');
  d.press('play'); d.press('play'); d.press('play');
  await d.until(() => d.shown.play === 'pause' && d.shown.cover === 'cover:One', 'opened and playing', 9000);
  assert.equal(d.log().filter((l) => l === 'cli open').length, 1);
  d.set({ open: false, playing: false }); await d.until(() => d.shown.cover === 'cover');
  d.press('dj'); await d.until(() => d.log().some((l) => l.startsWith('cli navigate') && l.endsWith('--play')) && d.shown.play === 'pause');
});

test('the playlist panel lists, saves and refuses nonsense', async (t) => {
  const d = await deck(t);
  d.add('playlist'); d.add('play');
  await d.until(() => d.shown.playlist === 'playlist');
  d.press('playlist'); await d.until(() => d.titles.playlist === 'Choose a\nplaylist');
  d.panel({ type: 'list', key: 'playlist' });
  await d.until(() => d.replies.length === 1);
  assert.deepEqual(d.replies[0], { type: 'list', list: [{ uri: LIST, name: 'Très bon 音楽' }], uri: '' });
  for (const bad of [{ type: 'choose', key: 'playlist', uri: '--help' }, { type: 'choose', key: 'play', uri: LIST }, { type: 'choose', key: 'nope', uri: LIST }, { type: 'wat', key: 'playlist' }, null, 'text']) d.panel(bad);
  d.ws.send('not json'); d.ws.send('{}'); d.ws.send('{"event":"keyDown","context":"ghost"}'); d.ws.send('{"event":"willAppear","context":"x","action":"other.plugin"}');
  await sleep(500);
  assert.deepEqual([d.settings, d.replies.length], [{}, 1]);
  d.panel({ type: 'choose', key: 'playlist', uri: LIST });
  await d.until(() => d.settings.playlist?.uri === LIST && d.shown.playlist === 'playlist-cover');
  d.press('playlist'); await d.until(() => d.log().includes(`cli play ${LIST}`));
});

test('damaged settings, the DJ talking and an older Spotify are handled', async (t) => {
  const d = await deck(t, { talking: true });
  d.add('playlist', { uri: { evil: 1 } }); d.add('like'); d.add('play');
  await d.until(() => d.shown.playlist === 'playlist' && d.shown.like === 'like'); await sleep(500);
  d.press('like'); await d.until(() => d.alerts.includes('like'));
  assert.deepEqual(d.world().liked, []);
  const old = await deck(t, {}, { DECKHELPER_CLI: path.join(os.tmpdir(), 'no-such-tool.exe') });
  for (const kind of ['like', 'dj', 'play']) old.add(kind);
  await old.until(() => old.shown.like === 'like'); await sleep(300);
  old.press('dj'); old.press('like'); old.press('play');
  await old.until(() => old.titles.dj === 'Update\nSpotify' && old.titles.like === 'Update\nSpotify' && old.shown.play === 'pause');
});

test('a crashed helper is replaced, and the plugin leaves nothing running', async (t) => {
  const d = await deck(t);
  d.add('play'); await d.until(() => d.shown.play === 'play'); await sleep(300);
  d.set({ crash: true }); await sleep(1500); d.set({ crash: false, playing: true });
  await d.until(() => d.shown.play === 'pause', 'recovers', 9000);
  assert.ok(d.log().filter((l) => l.startsWith('helper started')).length >= 2);
  d.set({ garbage: true }); await sleep(1300); d.set({ garbage: false, playing: false });
  await d.until(() => d.shown.play === 'play', 'recovers from nonsense');
  const pid = Number(d.log().filter((l) => l.startsWith('helper started')).at(-1).split(' ')[2]);
  d.child.kill('SIGKILL'); // a force-quit
  await d.until(() => { try { process.kill(pid, 0); return false; } catch { return true; } }, 'the helper ends too');
});

test('a restart shows the same keys again, and removed keys stay quiet', async (t) => {
  const start = { playing: true, repeat: 'List' };
  for (let i = 0; i < 2; i++) {
    const d = await deck(t, start);
    d.add('play'); d.add('repeat'); d.add('playlist', { uri: LIST });
    await d.until(() => d.shown.play === 'pause' && d.shown.repeat === 'repeat-on' && d.shown.playlist === 'playlist-cover');
    d.remove('play'); d.set({ playing: false }); await sleep(1500);
    assert.equal(d.shown.play, 'pause');
    d.add('play'); await d.until(() => d.shown.play === 'play');
  }
});

test('a cover that comes late still shows up', async (t) => {
  const d = await deck(t, { noCover: true });
  d.add('cover'); await d.until(() => d.shown.cover === 'cover'); await sleep(3000);
  d.set({ noCover: false });
  await d.until(() => d.shown.cover === 'cover:One', 'late cover', 7000);
});
