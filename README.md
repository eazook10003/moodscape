# Moodscape

A personal music space that pairs a song with a scene based on the time of day,
the weather, and the listener's mood. Open it, press play.

## Run it locally

```bash
cd ~/Documents/creativity
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

It has to be served from localhost (not opened as a file), because YouTube
embeds refuse to play from `file://` pages. You need an internet connection for
playback.

Keyboard: `Space` play/pause, `→` or `N` skip.

## How it works

| File | Role |
| --- | --- |
| `js/songs.js` | Sample songs. Each song has `time`, `weather` and `mood` tags, several per group. |
| `js/library.js` | My own songs (saved in the browser), YouTube search, and export to `js/my-songs.js`. |
| `js/library-ui.js` | The "Add song" window: search or paste a link, tag by mood/weather/time, edit, remove. |
| `js/my-songs.js` | Exported library. A browser with nothing saved starts with these songs. |
| `js/weather.js` | Live weather from Open-Meteo (no key) using the browser's location or a chosen city. |
| `js/recommend.js` | Scores every song against the current conditions (mood 3 pts, weather 2, time 2) and picks from the best matches, with higher scores more likely. Recently suggested songs are skipped. |
| `js/scenes.js` | Canvas scenes: sunny/cloudy landscape (morning, afternoon, evening), rainy window, night sky. |
| `js/player.js` | Wrapper around the YouTube IFrame API. |
| `js/app.js` | Connects conditions, recommender, scene and player. |

Scene rules: rain → rainy window; night → night sky; otherwise → landscape,
colored by time of day and grayed when cloudy.

### Adding a song

Open **Add song** (top right). Search YouTube or paste a YouTube link, then pick
the moods, weathers and times the song fits. Searching needs a free YouTube Data
API v3 key, entered once in that window and kept only in the browser; pasting a
link works without one.

Songs you add are saved in your browser. Run `Library.exportFile()` in the browser console and put the
downloaded file in `js/` so the site ships with your library.

Weather: **Live** follows the real weather (asks for location, or set a city).
Snow shows the cloudy scene for now.

You can still add songs by hand to `js/songs.js`. The `youtubeId` is the part after `watch?v=`
in the YouTube link.

```js
{ title: 'Song', artist: 'Artist', youtubeId: 'xxxxxxxxxxx',
  time: ['evening', 'night'], weather: ['rainy'], mood: ['calm'] },
```

## Progress

### Done for the check-in
- Three animated scenes (landscape with time-of-day and cloudy variants, rainy window, night sky) with cross-fades
- Tag-based recommendations with an explanation of why a song was picked
- Mood selection, skip, play/pause
- Time of day detected automatically (can be overridden); weather chosen by hand
- Sample library of 24 songs

### Done for the final version
- Live weather from Open-Meteo using the browser's location (or a typed city), refreshed every 15 minutes
- "Add song" window: search YouTube or paste a link, tag each song by mood/weather/time, browse by mood, export

### Next
- Fill the library with my own songs and turn off the samples
- Changes from the check-in and peer critique
- Polish the scenes (more detail, maybe a snowy scene)
- Reflection on connecting music, mood and scene

## Design notes
- Mood weighs the most in scoring because it is the listener's own choice; time and weather set the scene.
- The pick is random among close matches, so skipping gives a fresh song that still fits.
- The panel uses one dark glass style over every scene, and the accent color shifts with the scene.
