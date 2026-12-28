# Deck Helper for Spotify

A free Spotify plugin for the **fifine D6** (fifine AmpliGame D6), with thirteen keys, including the cover of the song that's playing. Put on only the ones you want.

There's no login, developer account or code to set up. It uses the Spotify app you're already signed in to on your computer.

![The keys: a song cover, a song title, play, previous, next, back and forward 10 seconds, shuffle, repeat, like, mute, a playlist and the DJ. Keys that are on have a soft green glow](docs/preview.png)

## Compatibility

| | Status |
|---|---|
| fifine AmpliGame D6 on Windows, with fifine Control Deck 3.10.201 | Made for this deck and tested on it |
| Spotify for Windows, installed from [spotify.com](https://www.spotify.com/download/windows/) | Supported |
| Spotify from the Microsoft Store | **Not tested** |
| Elgato Stream Deck and other decks | **Not tested** |

## Install

1. **[Download Deck Helper for Spotify](https://github.com/soalverse/deck-helper-for-spotify/releases/latest/download/deck-helper-for-spotify.zip)**, then right-click the ZIP and choose **Extract All**.
2. Press `Win + R`, paste `%APPDATA%\HotSpot\StreamDock\plugins` and press Enter.
3. Copy the `com.soalverse.deckhelper.sdPlugin` folder into the folder that opens.
4. Fully quit fifine Control Deck from its icon near the clock, then open it again.
5. In the list of actions, open **Deck Helper for Spotify** and drag what you like onto your keys. Your existing keys stay as they are.

**Updating:** quit Control Deck, copy the new folder over the old one, and open it again. Your keys and playlists stay as you set them.

## The keys

| Key | What it does |
|---|---|
| **Cover Art** | Shows the cover of what's playing. Press to play or pause |
| **Song Title** | Shows the song and artist. Press to play or pause |
| **Play / Pause** | Plays or pauses |
| **Previous** | Goes to the start of the song. Press again for the song before |
| **Next** | Skips to the next song |
| **Back 10 Seconds**, **Forward 10 Seconds** | Jumps within the song. Quick presses add up |
| **Shuffle** | Turns shuffle on or off |
| **Repeat** | Switches between off, repeat all and repeat one song |
| **Like Song** | Saves the song to your library, or removes it |
| **Mute** | Mutes only Spotify. Everything else keeps its sound |
| **Play Playlist** | Plays a playlist and shows its cover. Click the key in Control Deck to choose which one. Add one key for each playlist |
| **DJ** | Starts Spotify's DJ |

A key that's on has a soft green glow, and it keeps up with changes you make in Spotify itself.

If Spotify is closed, **Play / Pause**, **Cover Art**, **Song Title**, **Play Playlist** and **DJ** open it for you.

## If a key shows a message

| Key shows | Meaning |
|---|---|
| **Opening** | Spotify was closed and is starting |
| **Spotify is closed** | Open Spotify first, or press Play / Pause |
| **Choose a playlist** | Click the key in Control Deck and pick a playlist |
| **Update Spotify** | Like Song, Play Playlist and DJ need a newer Spotify, installed from spotify.com |

**The DJ doesn't start?** Spotify only offers it on some plans and in some countries.

## Your account

There's nothing to sign in to. The plugin uses the Spotify app on your computer, with the account that's already signed in there, and never sees your password. Covers come from your own Spotify while it runs. The only thing it changes in your account is your library, when you press **Like Song**.

## Help and support

If something breaks, or you have an idea, email [help@soalverse.com](mailto:help@soalverse.com) or [open an issue](https://github.com/soalverse/deck-helper-for-spotify/issues).

Deck Helper for Spotify is free. If you'd like to buy me a coffee, there's a [Ko-fi](https://ko-fi.com/soalverse).

## More D6 plugins

See all my plugins for the fifine AmpliGame D6 in one place: **[fifine-d6-plugins](https://github.com/soalverse/fifine-d6-plugins)**.

## Build it yourself

Needs Node.js 20 or newer.

```
npm install
npm test
npm run build
```

## License

[MIT](LICENSE). The built plugin includes [ws](https://github.com/websockets/ws), also MIT.

This is a fan project, not made or endorsed by Spotify. Spotify is a trademark of Spotify AB. The covers and song in the picture above are made up.
