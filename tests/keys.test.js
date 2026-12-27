const test = require('node:test');
const assert = require('node:assert');
const { nextRepeat, pictureFor, positionAt, jump, plain, songOf } = require('../src/keys');
const { isPlaylist } = require('../src/spotify');

test('repeat goes off, all, one song, off', () => {
  assert.deepEqual(['None', 'List', 'Track', undefined].map(nextRepeat), ['List', 'Track', 'None', 'List']);
});
test('keys show what Spotify is doing, and look switched off when it is closed', () => {
  const on = { open: true, playing: true, shuffle: true, repeat: 'Track', liked: true, muted: true };
  const kinds = ['play', 'shuffle', 'repeat', 'like', 'mute', 'next'];
  assert.deepEqual(kinds.map((kind) => pictureFor(kind, on)), ['pause', 'shuffle-on', 'repeat-one-on', 'like-on', 'mute-on', 'next']);
  assert.deepEqual(kinds.map((kind) => pictureFor(kind, { ...on, open: false })), kinds);
});
test('the position keeps moving only while music plays', () => {
  const state = { playing: true, position: 30, length: 100, at: 1000 };
  assert.equal(positionAt(state, 6000), 35);
  assert.equal(positionAt({ ...state, playing: false }, 6000), 30);
  assert.equal(positionAt(state, 9e9), 100);
  assert.equal(positionAt(state, 0), 30); // a clock set back
});
test('jumps stay inside the song', () => {
  assert.equal(jump(4, -10, 100), 0);
  assert.equal(jump(95, 10, 100), 99.5);
  assert.equal(jump(50, 10, 100), 60);
});
test('two songs with the same name are still different songs', () => {
  assert.notEqual(songOf({ open: true, title: 'Intro', artist: 'A', length: 60 }), songOf({ open: true, title: 'Intro', artist: 'A', length: 90 }));
  assert.equal(songOf({ open: false }), '');
});
test('only real playlist addresses are ever passed to Spotify', () => {
  assert.equal(isPlaylist('spotify:playlist:37i9dQZF1EYkqdzj48dyYq'), true);
  for (const bad of ['', undefined, null, 5, {}, '--help', 'spotify:playlist:', 'spotify:playlist:abc def ghij kl', 'spotify:playlist:37i9dQZF1EYkqdzj48dyYq --play', 'https://example.com']) assert.equal(isPlaylist(bad), false);
});
test('emoji are left out of titles, but letters and digits in any language stay', () => {
  assert.equal(plain('Hi 🎵 there ❤️'), 'Hi there');
  assert.equal(plain('99 Luftballons #1 – Été 夜に'), '99 Luftballons #1 – Été 夜に');
  assert.equal(plain('🎵'), '🎵');
  assert.equal(plain(undefined), '');
});
