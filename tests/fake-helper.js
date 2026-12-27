// Stands in for helper.ps1 in tests: a pretend Spotify kept in the JSON file DECKHELPER_WORLD.
const fs = require('node:fs');
const FILE = process.env.DECKHELPER_WORLD;
const read = () => { for (;;) try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {} };
const save = (world) => { fs.writeFileSync(`${FILE}.h`, JSON.stringify(world)); fs.renameSync(`${FILE}.h`, FILE); };
const log = (line) => fs.appendFileSync(`${FILE}.log`, `${line}\n`);
log(`helper started ${process.pid}`);
console.log('{"ready":true}');
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, cmd, to, title, artist } = JSON.parse(line);
  const world = read();
  const reply = (answer) => console.log(JSON.stringify({ id, ...answer }));
  if (!['state', 'cover'].includes(cmd)) log(`${cmd}${to === undefined ? '' : ` ${typeof to === 'number' ? Math.round(to) : to}`}`);
  if (world.crash) process.exit(1);
  if (world.garbage) { console.log('not json'); reply({ error: 'x' }); return; }
  if (cmd === 'title') { reply({ image: `title:${title}/${artist}` }); return; }
  if (cmd === 'picture') { reply({ image: 'playlist-cover' }); return; }
  if (!world.open) { reply({ open: false, ok: false }); return; }
  const song = world.songs[world.on];
  if (cmd === 'state') { reply({ open: true, playing: world.playing, shuffle: world.shuffle, repeat: world.repeat, muted: world.muted, title: song, artist: 'Someone', position: world.position, length: 100, at: world.at }); return; }
  if (cmd === 'cover' && world.noCover) { reply({ error: 'not ready' }); return; }
  if (cmd === 'cover') { reply({ image: `cover:${song}` }); return; }
  if (cmd === 'toggle') world.playing = !world.playing;
  if (cmd === 'play') world.playing = true;
  if (cmd === 'next') world.on = (world.on + 1) % world.songs.length;
  if (cmd === 'previous') world.on = (world.on + world.songs.length - 1) % world.songs.length;
  if (cmd === 'seek') Object.assign(world, { position: to, at: Date.now() });
  if (cmd === 'shuffle') world.shuffle = to;
  if (cmd === 'repeat') world.repeat = to;
  if (cmd === 'mute') world.muted = !world.muted;
  save(world);
  reply({ ok: true, muted: world.muted });
}).on('close', () => process.exit());
