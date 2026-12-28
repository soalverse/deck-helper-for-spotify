const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');
const { ask } = require('./helper');
const spotify = require('./spotify');
const { updater } = require('./update');
const { nextRepeat, pictureFor, positionAt, jump, plain, songOf } = require('./keys');

const PREFIX = 'com.soalverse.deckhelper.';
const KINDS = ['cover', 'title', 'play', 'previous', 'next', 'back10', 'forward10', 'shuffle', 'repeat', 'like', 'mute', 'playlist', 'dj'];
const LOOK_MS = 1000;
const LOOK_CLOSED_MS = 3000;
const HOLD_MS = 1200; // how long a press is trusted over what Windows still reports
const LIKED_MS = 20000; // catches songs liked in Spotify itself
const NOTE_MS = 4000;
const OPENING_MS = 45000;

const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
const ws = new WebSocket(`ws://127.0.0.1:${arg('-port')}`);
const send = (event, context, payload) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event, context, payload })); };

const updates = updater('soalverse/deck-helper-for-spotify');
const keys = new Map(); // context -> { kind, uri, name }
const lastImage = new Map();
const notes = new Map(); // context -> timer for a short message on the key
const covers = new Map(); // playlist -> image
const triedCover = new Map(); // playlist -> when
let state = { open: false };
let held = {}; // field -> { value, until }
let song = '';
let cover = null;
let coverAt = 0; // when it was last asked for
let title = { for: null, image: null };
let liked = { uri: null, value: false, at: 0 };
let opening = false;

const showing = (kind) => [...keys.values()].some((key) => key.kind === kind);
const hold = (field, value) => { held[field] = { value, until: Date.now() + HOLD_MS }; };
function current() {
  const now = { ...state, liked: liked.value };
  for (const [field, { value, until }] of Object.entries(held)) if (Date.now() < until) now[field] = value;
  return now;
}

const files = new Map();
function picture(name) {
  if (!files.has(name)) files.set(name, `data:image/png;base64,${fs.readFileSync(path.join(__dirname, '..', 'static', 'keys', `${name}.png`)).toString('base64')}`);
  return files.get(name);
}
function imageFor({ kind, uri }, now) {
  if (kind === 'cover') return (now.open && cover) || picture('cover');
  if (kind === 'title') return title.image || picture('title');
  if (kind === 'playlist') return covers.get(uri) || picture('playlist');
  return picture(pictureFor(kind, now));
}
function draw() {
  const now = current();
  for (const [context, key] of keys) {
    const image = imageFor(key, now);
    if (lastImage.get(context) === image) continue; // only send keys that changed
    lastImage.set(context, image);
    send('setImage', context, { image, target: 0 });
  }
}

const setTitle = (context, text) => send('setTitle', context, { title: text, target: 0 });
function note(context, text) {
  clearTimeout(notes.get(context));
  setTitle(context, text);
  notes.set(context, setTimeout(() => { notes.delete(context); setTitle(context, ''); }, NOTE_MS));
}

// --- keeping up with Spotify ---

async function drawTitle() {
  if (!showing('title')) return;
  const [name, artist] = state.open ? [state.title || 'Nothing playing', state.artist] : ['Spotify is closed', ''];
  const want = JSON.stringify([name, artist]);
  if (title.for === want) return;
  title.for = want;
  const { image } = await ask('title', { title: plain(name).slice(0, 200), artist: plain(artist).slice(0, 100) });
  if (title.for !== want) return; // another song came on meanwhile
  if (image) title.image = image; else title.for = null;
  draw();
}

async function readCover(of) {
  if (!showing('cover') || !state.open) return;
  coverAt = Date.now();
  const { image, error } = await ask('cover');
  if (of !== song || error) return;
  cover = image || null;
  draw();
}

let likeWork = Promise.resolve(); // one at a time, so fast presses can't cross
const readLiked = () => { likeWork = likeWork.then(async () => {
  if (!showing('like') || !state.open || !spotify.hasTool()) return;
  liked.at = Date.now();
  const uri = await spotify.currentSong();
  const value = uri ? await spotify.isLiked(uri) : false;
  if (value !== null) liked = { uri, value, at: Date.now() };
  draw();
}).catch(() => {}); };

function readPlaylistCovers() {
  if (!state.open || !spotify.hasTool()) return;
  for (const { kind, uri } of keys.values()) {
    if (kind !== 'playlist' || !uri || covers.has(uri) || Date.now() - (triedCover.get(uri) || 0) < 60000) continue;
    triedCover.set(uri, Date.now());
    spotify.playlistPicture(uri).then(async (data) => {
      const image = data && (await ask('picture', { data })).image;
      if (image) { covers.set(uri, image); draw(); }
    });
  }
}

function newSong() {
  song = songOf(state);
  liked = { uri: null, value: false, at: 0 };
  if (!state.open) cover = null;
  const mine = song;
  // The new title can arrive before the new cover, so look again.
  for (const wait of [0, 700, 2500]) setTimeout(() => { if (mine === song) readCover(mine); }, wait);
}

let looking = null;
function look() {
  looking ||= (async () => {
    const got = await ask('state', { volume: showing('mute') });
    if (!got.error) {
      state = got;
      if (songOf(state) !== song) newSong();
      if (state.open && Date.now() - liked.at > LIKED_MS) readLiked();
    }
    if (!cover && Date.now() - coverAt > 5000) readCover(song);
    drawTitle();
    readPlaylistCovers();
    draw();
  })().finally(() => { looking = null; });
  return looking;
}
let timer;
async function keepLooking() {
  clearTimeout(timer);
  if (keys.size) await look();
  clearTimeout(timer);
  timer = setTimeout(keepLooking, state.open ? LOOK_MS : LOOK_CLOSED_MS);
}
const lookSoon = () => { for (const wait of [120, 450]) setTimeout(look, wait); };

// --- presses ---

// Opens Spotify and starts the music once it's ready.
async function openAndPlay(context) {
  if (opening) return true;
  opening = true;
  note(context, 'Opening');
  try {
    spotify.openSpotify();
    const until = Date.now() + OPENING_MS;
    while (Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      if ((await ask('play')).ok) return true;
    }
    return false;
  } finally { opening = false; }
}

let aim = null; // where the last jump went, while Windows still reports the old position
let jumps = Promise.resolve(); // one at a time, so fast presses add up
function jumpBy(seconds) {
  const result = jumps.then(() => jumpOnce(seconds));
  jumps = result.catch(() => {});
  return result;
}
async function jumpOnce(seconds) {
  if (!aim || Date.now() - aim.at > HOLD_MS || aim.song !== song) { await look(); aim = null; }
  if (!state.open || !state.length) return false;
  const from = aim ? Math.min(state.length, aim.to + (state.playing ? (Date.now() - aim.at) / 1000 : 0)) : positionAt(state, Date.now());
  const to = jump(from, seconds, state.length);
  aim = { to, at: Date.now(), song };
  return (await ask('seek', { to })).ok;
}

function toggleLike() {
  const result = likeWork.then(async () => {
    const uri = await spotify.currentSong();
    if (!uri) return false;
    const was = liked.uri === uri ? liked.value : await spotify.isLiked(uri);
    if (was === null || !(await spotify.setLiked(uri, !was))) return false;
    liked = { uri, value: !was, at: Date.now() };
    draw();
    return true;
  });
  likeWork = result.catch(() => {});
  return result;
}

async function start(context, uri) {
  await look(); // Spotify may have just been closed
  if (!state.open) note(context, 'Opening');
  return spotify.playPlaylist(uri, state.open);
}

async function press(context) {
  const { kind, uri } = keys.get(context);
  const now = current();
  if (['like', 'playlist', 'dj'].includes(kind) && !spotify.hasTool()) { note(context, 'Update\nSpotify'); return false; }
  if (kind === 'playlist') {
    if (uri) return start(context, uri);
    note(context, 'Choose a\nplaylist');
    return false;
  }
  if (kind === 'dj') return start(context, spotify.DJ);
  if (!now.open) {
    if (kind === 'play' || kind === 'cover' || kind === 'title') return openAndPlay(context);
    note(context, 'Spotify\nis closed');
    return false;
  }
  switch (kind) {
    case 'cover': case 'title': case 'play': {
      hold('playing', !now.playing);
      draw();
      return (await ask('toggle')).ok;
    }
    case 'previous': case 'next': return (await ask(kind)).ok;
    case 'back10': return jumpBy(-10);
    case 'forward10': return jumpBy(10);
    case 'shuffle': case 'repeat': {
      const to = kind === 'shuffle' ? !now.shuffle : nextRepeat(now.repeat);
      hold(kind, to);
      draw();
      return (await ask(kind, { to })).ok;
    }
    case 'like': return toggleLike();
    case 'mute': {
      const { ok, muted } = await ask('mute');
      if (ok) { state.muted = muted; draw(); }
      return ok;
    }
    default: return false;
  }
}

async function onPress(context) {
  let ok = false;
  try { ok = await press(context); } catch {}
  if (!ok) { held = {}; send('showAlert', context); draw(); }
  lookSoon();
}

// --- the settings panel ---

async function answerPanel({ type, key, uri } = {}) {
  if (type?.startsWith?.('update-')) return updates.answer(type);
  const mine = keys.get(key);
  if (mine?.kind !== 'playlist') return null;
  if (type === 'choose' && spotify.isPlaylist(uri)) {
    mine.uri = uri;
    send('setSettings', key, { uri });
    look();
    return { type: 'chosen' };
  }
  if (type !== 'list') return null;
  if (!spotify.hasTool()) return { type: 'failed', reason: "This key needs a newer version of Spotify, installed from spotify.com." };
  const list = await spotify.playlists();
  if (!list) return { type: 'failed', reason: 'Paste a link above. To see your own playlists here, open Spotify and sign in, then click Refresh.' };
  return { type: 'list', list, uri: mine.uri || '' };
}

// --- the deck ---

ws.on('open', () => { ws.send(JSON.stringify({ event: arg('-registerEvent'), uuid: arg('-pluginUUID') })); updates.started(); });
ws.on('message', (raw) => {
  let msg;
  try { msg = JSON.parse(raw.toString()); } catch { return; }
  const { event, action, context, payload } = msg;
  if (event === 'willAppear' || event === 'didReceiveSettings') {
    const kind = String(action).replace(PREFIX, '');
    if (!KINDS.includes(kind)) return;
    const uri = payload?.settings?.uri;
    keys.set(context, { kind, uri: spotify.isPlaylist(uri) ? uri : null });
    if (event === 'willAppear') lastImage.delete(context);
    draw();
    if (kind === 'cover') readCover(song);
    if (kind === 'like') liked.at = 0;
    keepLooking();
  } else if (event === 'willDisappear') {
    keys.delete(context);
    lastImage.delete(context);
    clearTimeout(notes.get(context));
    notes.delete(context);
  } else if (event === 'keyDown' && keys.has(context)) onPress(context);
  else if (event === 'sendToPlugin') {
    answerPanel(payload || {}).then((reply) => reply && ws.send(JSON.stringify({ event: 'sendToPropertyInspector', action, context, payload: reply })), () => {});
  }
});
ws.on('close', () => process.exit());
ws.on('error', () => process.exit(1));
