// What each key shows and works out, kept apart from the deck so it can be tested by itself.
const REPEAT_NEXT = { None: 'List', List: 'Track', Track: 'None' };
const nextRepeat = (mode) => REPEAT_NEXT[mode] || 'List';

// The picture in static/keys for a key with a fixed set of pictures.
function pictureFor(kind, now) {
  switch (kind) {
    case 'play': return now.open && now.playing ? 'pause' : 'play';
    case 'shuffle': return now.open && now.shuffle ? 'shuffle-on' : 'shuffle';
    case 'repeat': return { List: 'repeat-on', Track: 'repeat-one-on' }[now.open && now.repeat] || 'repeat';
    case 'like': return now.open && now.liked ? 'like-on' : 'like';
    case 'mute': return now.open && now.muted ? 'mute-on' : 'mute';
    default: return kind;
  }
}

// Windows only reports the position now and then, so add the time since.
function positionAt(state, time) {
  const since = state.playing ? Math.max(0, time - state.at) / 1000 : 0;
  return Math.min(state.length, Math.max(0, state.position + since));
}

// Where a 10 second jump lands. Going past the end stops just short, so the song ends by itself.
const jump = (from, by, length) => Math.max(0, Math.min(Math.max(0, length - 0.5), from + by));

// The lettering has no emoji, so they'd show as empty boxes.
const plain = (text) => String(text || '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]/gu, '').replace(/\s+/g, ' ').trim() || String(text || '');

const songOf = (state) => (state.open ? JSON.stringify([state.title, state.artist, Math.round(state.length || 0)]) : '');

module.exports = { nextRepeat, pictureFor, positionAt, jump, plain, songOf };
