// Spotify's own command-line tool, which comes with the app and uses the account that is signed in there.
// It does what Windows can't: like songs, list playlists and start a playlist or the DJ.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const DJ = 'spotify:playlist:37i9dQZF1EYkqdzj48dyYq';
const MAX_PICTURE = 3000000;
const tool = () => process.env.DECKHELPER_CLI || path.join(process.env.APPDATA || '', 'Spotify', 'spotify_cli.exe');
const isPlaylist = (uri) => /^spotify:playlist:[A-Za-z0-9]{10,40}$/.test(uri || '');
const isSong = (uri) => /^spotify:(track|episode):[A-Za-z0-9]{10,40}$/.test(uri || '');

const hasTool = () => fs.existsSync(tool());

// Resolves to the answer, or null if it didn't work.
function run(...args) {
  const [file, before] = process.env.DECKHELPER_CLI ? [process.execPath, [tool()]] : [tool(), []];
  return new Promise((resolve) => {
    execFile(file, [...before, ...args, '--format', 'json'], { windowsHide: true, timeout: 20000, maxBuffer: 20000000 }, (error, out) => {
      if (error) { resolve(null); return; }
      try { resolve(JSON.parse(out)); } catch { resolve({}); }
    });
  });
}

// The address of the song that's on, or null for adverts, local files and the DJ talking.
async function currentSong() {
  const uri = (await run('now-playing'))?.currently_playing?.uri;
  return isSong(uri) ? uri : null;
}
// true, false, or null if Spotify didn't say
async function isLiked(uri) {
  const liked = (await run('library', 'contains', uri))?.contains?.[uri];
  return typeof liked === 'boolean' ? liked : null;
}
const setLiked = async (uri, liked) => Boolean(await run('library', liked ? 'add' : 'remove', uri));

// With Spotify closed, this opens it first.
const playPlaylist = async (uri, isOpen) => Boolean(await (isOpen ? run('play', uri) : run('navigate', uri, '--play')));

async function playlists() {
  const all = [];
  for (let page = 0; page < 10; page++) {
    const got = await run('library', 'list', '--type', 'playlist', '--limit', '200', '--offset', String(page * 200));
    if (!Array.isArray(got?.items)) return page ? all : null;
    all.push(...got.items.filter(({ uri }) => isPlaylist(uri) && uri !== DJ).map(({ uri, name }) => ({ uri, name: String(name || 'Untitled') })));
    if (!got.has_more) break;
  }
  return all;
}

// The playlist's own cover as base64, or null.
async function playlistPicture(uri) {
  const link = (await run('lookup', uri))?.entities?.[0]?.image_url;
  try {
    const { protocol, hostname } = new URL(link);
    if (!process.env.DECKHELPER_CLI && !(protocol === 'https:' && /(^|\.)(scdn\.co|spotifycdn\.com)$/.test(hostname))) return null;
    const answer = await fetch(link, { signal: AbortSignal.timeout(10000) });
    if (!answer.ok || Number(answer.headers.get('content-length')) > MAX_PICTURE) return null;
    const data = Buffer.from(await answer.arrayBuffer());
    return data.length <= MAX_PICTURE ? data.toString('base64') : null;
  } catch { return null; }
}

function openSpotify() {
  if (process.env.DECKHELPER_CLI) { run('open'); return; }
  execFile('explorer.exe', ['spotify:'], () => {}); // works however Spotify was installed
}

module.exports = { DJ, hasTool, isPlaylist, currentSong, isLiked, setLiked, playPlaylist, playlists, playlistPicture, openSpotify };
