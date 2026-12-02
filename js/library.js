// The listener's own songs, and finding songs on YouTube.
//
// Songs added in the "Add song" window are saved in this browser (localStorage).
// The Export button writes them to js/my-songs.js; when that file is in the
// project, any browser that has nothing saved yet starts with those songs.
// That's how the published site ships with your library.

const Library = (() => {
  const KEY = 'moodscape:library';
  const API_KEY = 'moodscape:ytkey';
  const GROUPS = ['mood', 'weather', 'time'];

  let data = load(); // { includeSamples, songs: [...] }

  function clean(song) {
    if (!song || !/^[\w-]{11}$/.test(song.youtubeId)) return null;
    const out = { title: String(song.title || 'Untitled'), artist: String(song.artist || ''), youtubeId: song.youtubeId };
    for (const g of GROUPS) out[g] = Array.isArray(song[g]) ? song[g].map(String) : [];
    return out;
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && Array.isArray(saved.songs)) {
        return { includeSamples: saved.includeSamples !== false, songs: saved.songs.map(clean).filter(Boolean) };
      }
    } catch {}
    const seed = typeof MY_LIBRARY !== 'undefined' && MY_LIBRARY ? MY_LIBRARY : { includeSamples: true, songs: [] };
    return { includeSamples: seed.includeSamples !== false, songs: (seed.songs || []).map(clean).filter(Boolean) };
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }

  // Songs the recommender picks from. The samples fill in while the library is empty.
  function all() {
    if (data.songs.length > 0 && !data.includeSamples) return data.songs;
    const mine = new Set(data.songs.map(s => s.youtubeId));
    return [...data.songs, ...SONGS.filter(s => !mine.has(s.youtubeId))];
  }

  const mine = () => data.songs;
  const get = id => data.songs.find(s => s.youtubeId === id) || null;

  function save(song) {
    const s = clean(song);
    const i = data.songs.findIndex(x => x.youtubeId === s.youtubeId);
    if (i >= 0) data.songs[i] = s;
    else data.songs.unshift(s);
    persist();
  }

  function remove(id) {
    data.songs = data.songs.filter(s => s.youtubeId !== id);
    persist();
  }

  const includeSamples = () => data.includeSamples;
  function setIncludeSamples(on) {
    data.includeSamples = on;
    persist();
  }

  function exportFile() {
    const lines = data.songs.map(s => `    ${JSON.stringify(s)},`).join('\n');
    const text = `// Songs added in Moodscape's "Add song" window (exported ${new Date().toLocaleDateString('en-US')}).
// A browser with nothing saved yet starts with these. Re-export to update.

const MY_LIBRARY = {
  includeSamples: ${data.includeSamples},
  songs: [
${lines}
  ],
};
`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'my-songs.js' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- YouTube ----------

  // The key entered in this browser, or else the site's key from js/config.js.
  function apiKey() {
    let own = '';
    try {
      own = localStorage.getItem(API_KEY) || '';
    } catch {}
    const shared = typeof MOODSCAPE_CONFIG !== 'undefined' ? MOODSCAPE_CONFIG.youtubeApiKey || '' : '';
    return own || shared.trim();
  }

  function setApiKey(key) {
    try {
      if (key) localStorage.setItem(API_KEY, key);
      else localStorage.removeItem(API_KEY);
    } catch {}
  }

  // YouTube's API returns titles with HTML entities (&#39; etc.).
  const decode = s => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent;

  // The video id from a YouTube link, or null if the text isn't one.
  function parseLink(text) {
    const m = text.trim().match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }

  async function search(query) {
    const params = new URLSearchParams({
      part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '10', q: query, key: apiKey(),
    });
    const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.error?.message || `YouTube answered ${res.status}.`);
      err.reason = body.error?.errors?.[0]?.reason || body.error?.status || '';
      throw err;
    }
    return (body.items || [])
      .filter(it => it.id?.videoId)
      .map(it => ({ youtubeId: it.id.videoId, rawTitle: decode(it.snippet.title), channel: decode(it.snippet.channelTitle) }));
  }

  // Title and channel for a pasted link. Works without an API key.
  async function lookup(id) {
    try {
      const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
      if (!res.ok) throw new Error();
      const d = await res.json();
      return { youtubeId: id, rawTitle: d.title || '', channel: d.author_name || '' };
    } catch {
      return { youtubeId: id, rawTitle: '', channel: '' };
    }
  }

  // Turns "IU - Through the Night (Official MV)" into a title and artist.
  function guessNames(rawTitle, channel) {
    const junk = /official|m\/?v\b|music video|lyrics?|audio|visuali[sz]er|video|hd|4k|teaser|color coded|eng|sub/i;
    let t = rawTitle
      .replace(/\[([^\]]*)\]/g, (m, inner) => (junk.test(inner) ? ' ' : m))
      .replace(/\(([^)]*)\)/g, (m, inner) => (junk.test(inner) ? ' ' : m))
      .replace(/\s*[|｜].*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const artistFromChannel = channel.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\s*official$/i, '').trim();
    const parts = t.split(/\s+[-–—_]\s+/);
    if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').replace(/^['"“]|['"”]$/g, '').trim() };
    return { title: t || rawTitle, artist: artistFromChannel };
  }

  return {
    all, mine, get, save, remove, includeSamples, setIncludeSamples, exportFile,
    apiKey, setApiKey, parseLink, search, lookup, guessNames,
  };
})();
