// Stands in for spotify_cli.exe in tests.
const fs = require('node:fs');
const FILE = process.env.DECKHELPER_WORLD;
const args = process.argv.slice(2, process.argv.indexOf('--format'));
const world = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const save = () => { fs.writeFileSync(`${FILE}.c`, JSON.stringify(world)); fs.renameSync(`${FILE}.c`, FILE); };
const say = (answer) => console.log(JSON.stringify(answer));
if (!(args[0] === 'library' && args[1] === 'contains') && !['now-playing', 'lookup'].includes(args[0])) fs.appendFileSync(`${FILE}.log`, `cli ${args.join(' ')}\n`);
const uri = `spotify:track:${String(world.on).padStart(22, 'a')}`;
if (!world.open && !['open', 'navigate'].includes(args[0])) process.exit(1);
if (args[0] === 'now-playing') say({ currently_playing: { uri: world.talking ? 'spotify:media:abc' : uri } });
else if (args[1] === 'contains') say({ contains: { [args[2]]: world.liked.includes(args[2]) } });
else if (args[1] === 'add') { world.liked.push(args[2]); save(); say({}); }
else if (args[1] === 'remove') { world.liked = world.liked.filter((x) => x !== args[2]); save(); say({}); }
else if (args[1] === 'list') say({ items: [{ uri: 'spotify:playlist:1111111111111111111111', name: 'Très bon 音楽' }, { uri: 'spotify:local-files', name: 'Local' }, { uri: 'spotify:playlist:37i9dQZF1EYkqdzj48dyYq', name: 'DJ' }], has_more: false });
else if (args[0] === 'lookup') say({ entities: [{ image_url: world.picture }] });
else if (args[0] === 'open' || args[0] === 'navigate') { world.open = true; world.playing = args.includes('--play'); save(); say({}); }
else if (args[0] === 'play') { world.playing = true; save(); say({}); }
