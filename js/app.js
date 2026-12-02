// Connects the conditions, the recommender, the scene and the player.

(() => {
  const TIMES = ['morning', 'afternoon', 'evening', 'night'];
  const WEATHERS = ['clear', 'cloudy', 'rainy'];
  const MOODS = ['energetic', 'happy', 'calm', 'melancholy'];
  const HISTORY_SIZE = 8; // recent songs that skip won't repeat
  const WEATHER_REFRESH = 15 * 60 * 1000;

  const ACCENTS = { morning: '#FFC48A', afternoon: '#8FD0FF', evening: '#FF9C7A', night: '#B8B2FF', rainy: '#9CC6DD' };
  const PREFS_KEY = 'moodscape:prefs';

  const $ = id => document.getElementById(id);
  const cap = s => s[0].toUpperCase() + s.slice(1);

  const state = {
    timeMode: 'auto',    // 'auto' or one of TIMES
    weatherMode: 'auto', // 'auto' (live weather) or one of WEATHERS
    weather: 'clear',    // the weather in use, live or chosen
    place: null,         // { name, lat, lon } when a city was typed in; null = use my location
    live: null,          // latest live reading { weather, label, temp }
    liveError: '',
    mood: 'calm',
    current: null,       // song currently suggested
    history: [],
    playing: false,
    wantsPlay: false,    // the listener pressed play and hasn't paused since
  };

  // ---------- conditions ----------

  function timeOfDay(date) {
    const h = date.getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'afternoon';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }

  const currentTime = () => (state.timeMode === 'auto' ? timeOfDay(new Date()) : state.timeMode);
  const conditions = () => ({ time: currentTime(), weather: state.weather, mood: state.mood });

  // "clear" reads as "sunny" during the day and "clear" at night.
  const weatherWord = (weather, time) => (weather === 'clear' ? (time === 'night' ? 'clear' : 'sunny') : weather);

  function tagLabel(group, value, time) {
    return group === 'weather' ? cap(weatherWord(value, time)) : cap(value);
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY));
      // Time and weather always start on Auto/Live, so the page matches the real
      // world when it opens; a hand-picked time or weather lasts only for the visit.
      if (saved) {
        if (MOODS.includes(saved.mood)) state.mood = saved.mood;
        if (saved.place) state.place = saved.place;
      }
    } catch {}

    // URL parameters win, e.g. ?time=night&weather=rainy&mood=calm (handy for demos).
    const params = new URLSearchParams(location.search);
    const time = params.get('time');
    const weather = params.get('weather');
    if (time === 'auto' || TIMES.includes(time)) state.timeMode = time;
    if (weather === 'auto' || WEATHERS.includes(weather)) state.weatherMode = weather;
    if (MOODS.includes(params.get('mood'))) state.mood = params.get('mood');

    if (WEATHERS.includes(state.weatherMode)) {
      state.weather = state.weatherMode;
    } else {
      state.weatherMode = 'auto';
      // Start from the last live reading so the first scene is already right.
      const last = Weather.cached();
      if (last && WEATHERS.includes(last.weather)) {
        state.live = last;
        state.weather = last.weather;
      }
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ mood: state.mood, place: state.place }));
    } catch {}
  }

  // ---------- live weather ----------

  let weatherRequest = 0;

  async function refreshWeather(force = false) {
    if (state.weatherMode !== 'auto') return;
    const request = ++weatherRequest;
    state.liveError = '';
    if (!state.live) renderLiveStatus('Checking the weather…');
    try {
      const reading = await Weather.get(state.place, force);
      if (request !== weatherRequest || state.weatherMode !== 'auto') return;
      state.live = reading;
      const changed = reading.weather !== state.weather;
      state.weather = reading.weather;
      applyConditions(false);
      // A new song for the new weather, unless one is already playing.
      if (changed && !state.playing) suggest(false);
    } catch (err) {
      if (request !== weatherRequest) return;
      state.liveError = err.message;
      renderLiveStatus();
    }
  }

  function renderLiveStatus(loading) {
    const status = $('live-status');
    const button = $('set-place');
    const where = state.place ? state.place.name : 'near you';

    if (state.weatherMode !== 'auto') {
      status.textContent = 'Live weather is off. Pick Live to follow the sky.';
      button.hidden = true;
    } else if (loading) {
      status.textContent = loading;
      button.hidden = true;
    } else if (state.liveError && !state.live) {
      status.textContent = `${state.liveError} `;
      button.textContent = 'Use a city instead';
      button.hidden = false;
    } else if (state.live) {
      status.textContent = `Now ${where}: ${state.live.label}, ${state.live.temp}°C. `;
      button.textContent = state.place ? 'Use my location' : 'Change city';
      button.hidden = false;
    }
    renderClock();
  }

  async function changePlace() {
    if (state.place && state.live && !state.liveError) {
      // Switch back to the browser's location.
      state.place = null;
      state.live = null;
      savePrefs();
      refreshWeather(true);
      return;
    }
    const name = prompt('Which city? (e.g. Seoul, Chicago)', state.place?.name.split(',')[0] || '');
    if (!name || !name.trim()) return;
    renderLiveStatus('Finding the city…');
    try {
      const place = await Weather.findCity(name.trim());
      if (!place) {
        toast(`Couldn't find "${name.trim()}".`);
        renderLiveStatus();
        return;
      }
      state.place = place;
      state.live = null;
      savePrefs();
      refreshWeather(true);
    } catch (err) {
      toast(err.message);
      renderLiveStatus();
    }
  }

  // ---------- chips ----------

  const CHIP_VALUES = { time: ['auto', ...TIMES], weather: ['auto', ...WEATHERS], mood: MOODS };
  const modeOf = group => (group === 'time' ? state.timeMode : group === 'weather' ? state.weatherMode : state[group]);

  function buildChips() {
    document.querySelectorAll('.controls .chips').forEach(box => {
      const group = box.dataset.group;
      box.innerHTML = CHIP_VALUES[group]
        .map(v => `<button class="chip" data-value="${v}" aria-pressed="false"></button>`)
        .join('');
      box.addEventListener('click', e => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        const v = chip.dataset.value;
        if (group === 'time') {
          state.timeMode = v;
        } else if (group === 'weather') {
          state.weatherMode = v;
          if (v === 'auto') {
            if (state.live) state.weather = state.live.weather;
            refreshWeather();
          } else {
            weatherRequest++; // ignore a reading still on its way
            state.weather = v;
          }
        } else {
          state[group] = v;
        }
        applyConditions(true);
      });
    });
  }

  function renderChips(c) {
    document.querySelectorAll('.controls .chips').forEach(box => {
      const group = box.dataset.group;
      const selected = modeOf(group);
      box.querySelectorAll('.chip').forEach(chip => {
        const v = chip.dataset.value;
        chip.setAttribute('aria-pressed', String(v === selected));
        if (v !== 'auto') chip.textContent = tagLabel(group, v, c.time);
        else if (group === 'time') {
          chip.textContent = 'Auto';
          chip.title = `Follows your clock (now: ${timeOfDay(new Date())})`;
        } else {
          chip.textContent = 'Live';
          chip.title = 'Follows the real weather outside';
        }
      });
    });
  }

  // ---------- rendering ----------

  function renderHeadline(c) {
    $('headline').textContent = `A ${weatherWord(c.weather, c.time)} ${c.time}, feeling ${c.mood}.`;
  }

  function renderClock() {
    const now = new Date();
    const day = now.toLocaleDateString('en-US', { weekday: 'long' });
    const time = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const sky = state.weatherMode === 'auto' && state.live ? ` · ${state.live.label} ${state.live.temp}°` : '';
    $('clock').textContent = `${day} · ${time}${sky}`;
  }

  function whyText(result, c) {
    const phrases = {
      mood: `your ${c.mood} mood`,
      weather: { clear: c.time === 'night' ? 'the clear sky' : 'the sunshine', cloudy: 'the clouds', rainy: 'the rain' }[c.weather],
      time: `the ${c.time}`,
    };
    const parts = result.matched.map(g => phrases[g]);
    let text;
    if (parts.length === 0) text = "Nothing fits perfectly right now, so here's a wildcard.";
    else if (parts.length === 1) text = `Picked for ${parts[0]}.`;
    else text = `Picked for ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}.`;
    return `${text} <span class="score">${result.score}/${MAX_SCORE}</span>`;
  }

  function renderSong() {
    if (!state.current) return;
    const c = conditions();
    const song = state.current;
    const result = scoreSong(song, c);

    $('title').textContent = song.title;
    $('artist').textContent = song.artist;
    $('art-img').src = `https://i.ytimg.com/vi/${song.youtubeId}/hqdefault.jpg`;
    $('art-img').alt = `${song.title} by ${song.artist}`;
    $('open-yt').href = `https://www.youtube.com/watch?v=${song.youtubeId}`;

    const tags = [];
    for (const group of ['mood', 'weather', 'time']) {
      for (const v of song[group]) {
        const span = document.createElement('span');
        span.className = v === c[group] ? 'tag match' : 'tag';
        span.textContent = tagLabel(group, v, c.time);
        tags.push(span);
      }
    }
    $('tags').replaceChildren(...tags);
    $('why').innerHTML = whyText(result, c);
  }

  function show(song, autoplay) {
    state.current = song;
    state.history = [...state.history.filter(id => id !== song.youtubeId), song.youtubeId].slice(-HISTORY_SIZE);
    Player.load(song.youtubeId, autoplay);

    const card = $('song');
    card.classList.add('swapping');
    setTimeout(() => {
      renderSong();
      card.classList.remove('swapping');
    }, 180);
  }

  function suggest(autoplay) {
    const songs = Library.all();
    // With a small library, remember fewer songs so there is always something to pick.
    const keep = Math.min(HISTORY_SIZE, songs.length - 1);
    const recent = keep > 0 ? state.history.slice(-keep) : [];
    show(recommend(songs, conditions(), recent).song, autoplay);
  }

  // Called whenever time, weather or mood changes.
  function applyConditions(changedByListener) {
    const c = conditions();
    renderChips(c);
    renderHeadline(c);
    renderLiveStatus();
    Scene.set({ time: c.time, weather: c.weather });
    document.documentElement.style.setProperty('--accent', c.weather === 'rainy' ? ACCENTS.rainy : ACCENTS[c.time]);
    savePrefs();
    if (changedByListener) suggest(state.playing);
    else renderSong();
  }

  // ---------- toast ----------

  let toastTimer;
  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  // ---------- player wiring ----------

  Player.on('state', playing => {
    state.playing = playing;
    document.body.classList.toggle('is-playing', playing);
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  });

  Player.on('ended', () => suggest(true));

  Player.on('error', code => {
    if (code === 'offline') {
      toast("Couldn't reach YouTube. Check your internet connection.");
      return;
    }
    toast(`"${state.current.title}" can't play here. Finding another song.`);
    setTimeout(() => suggest(state.wantsPlay), 1200);
  });

  function togglePlay() {
    if (state.playing) {
      state.wantsPlay = false;
      Player.pause();
    } else {
      state.wantsPlay = true;
      Player.play();
    }
  }

  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  setInterval(() => {
    const { current, duration } = Player.progress();
    $('progress-fill').style.width = duration ? `${(current / duration) * 100}%` : '0';
    $('elapsed').textContent = fmt(current);
  }, 500);

  // ---------- controls ----------

  $('play').addEventListener('click', togglePlay);
  $('skip').addEventListener('click', () => suggest(state.playing));
  $('set-place').addEventListener('click', changePlace);

  $('video-toggle').addEventListener('click', e => {
    const on = $('art').classList.toggle('show-video');
    e.currentTarget.setAttribute('aria-pressed', String(on));
  });

  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest('button, a, summary, input, textarea')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'n') {
      suggest(state.playing);
    }
  });

  // Keep the clock current, and follow the time of day when on Auto.
  let lastAutoTime = timeOfDay(new Date());
  setInterval(() => {
    renderClock();
    const now = timeOfDay(new Date());
    if (now === lastAutoTime) return;
    lastAutoTime = now;
    applyConditions(false);
    if (state.timeMode === 'auto' && !state.playing) suggest(false);
  }, 10000);

  setInterval(() => refreshWeather(), WEATHER_REFRESH);

  // ---------- start ----------

  loadPrefs();
  if (window.innerWidth > 640) $('scene-settings').open = true;
  buildChips();
  renderClock();
  Player.init('yt');
  LibraryUI.init({
    conditions,
    toast,
    play: song => {
      state.wantsPlay = true;
      show(song, true);
    },
    onChange: () => renderSong(),
  });
  applyConditions(false);
  suggest(false);
  refreshWeather();
})();
