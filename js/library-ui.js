// The "Add song" window: search YouTube (or paste a link), tag a song by
// mood, weather and time, and manage the library.

const LibraryUI = (() => {
  const OPTIONS = {
    mood: ['energetic', 'happy', 'calm', 'melancholy'],
    weather: ['clear', 'cloudy', 'rainy'],
    time: ['morning', 'afternoon', 'evening', 'night'],
  };
  const LABELS = { clear: 'Clear / Sunny' };

  const $ = id => document.getElementById(id);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const label = v => LABELS[v] || cap(v);
  const thumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

  // Small DOM helper, so text from YouTube is never parsed as HTML.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k in node) node[k] = v;
      else node.setAttribute(k, v);
    }
    node.append(...children.flat().filter(c => c != null));
    return node;
  }

  let app;                // { conditions(), onChange(), play(song) }
  let filter = 'all';     // library filter: 'all' or a mood
  let editing = null;     // song being added or edited
  let lastResults = [];

  // ---------- views ----------

  function show(view) {
    $('lib-main').hidden = view !== 'main';
    $('lib-editor').hidden = view !== 'editor';
  }

  function open() {
    show('main');
    renderLibrary();
    $('library').showModal();
    $('search-input').focus();
  }

  // ---------- search ----------

  function status(text, isError = false) {
    $('search-status').textContent = text;
    $('search-status').classList.toggle('error', isError);
  }

  function showKeyBox(message) {
    $('key-form').hidden = false;
    $('key-message').textContent = message || '';
    $('key-input').value = Library.apiKey();
    $('key-input').focus();
  }

  async function runSearch(e) {
    e.preventDefault();
    const q = $('search-input').value.trim();
    if (!q) return;

    const id = Library.parseLink(q);
    if (id) {
      status('Looking up the link…');
      const found = await Library.lookup(id);
      status('');
      startEditor(found);
      return;
    }

    if (!Library.apiKey()) {
      status('');
      showKeyBox('Searching needs a YouTube API key. Pasting a YouTube link works without one.');
      return;
    }

    status('Searching…');
    $('results').replaceChildren();
    try {
      lastResults = await Library.search(q);
      status(lastResults.length ? '' : 'No results. Try different words.');
      renderResults();
    } catch (err) {
      const reason = err.reason || '';
      if (/keyInvalid|API_KEY_INVALID|badRequest/i.test(reason) || /API key not valid/i.test(err.message)) {
        status('');
        showKeyBox("That API key didn't work. Check it and try again.");
      } else if (/quota/i.test(reason)) {
        status("Today's search limit is used up. Paste a YouTube link instead.", true);
      } else if (/accessNotConfigured|SERVICE_DISABLED|forbidden|PERMISSION_DENIED/i.test(reason) || /has not been used|disabled/i.test(err.message)) {
        status('Turn on "YouTube Data API v3" for this key in Google Cloud, then try again.', true);
      } else if (/referer|ipRefererBlocked/i.test(reason + err.message)) {
        status(`This key doesn't allow ${location.origin}. Add it under the key's website restrictions.`, true);
      } else {
        status(`Search failed: ${err.message}`, true);
      }
    }
  }

  function renderResults() {
    const items = lastResults.map(r => {
      const saved = Library.get(r.youtubeId);
      return el('li', { class: 'result' },
        el('img', { src: thumb(r.youtubeId), alt: '', loading: 'lazy' }),
        el('div', { class: 'result-text' },
          el('span', { class: 'result-title', textContent: r.rawTitle }),
          el('span', { class: 'result-sub', textContent: r.channel }),
        ),
        el('button', {
          class: saved ? 'btn ghost' : 'btn',
          textContent: saved ? 'Edit' : 'Add',
          onclick: () => startEditor(r),
        }),
      );
    });
    $('results').replaceChildren(...items);
  }

  // ---------- editor ----------

  function startEditor(found) {
    const saved = Library.get(found.youtubeId);
    if (saved) {
      editing = { ...saved, isNew: false };
    } else {
      const c = app.conditions();
      const names = Library.guessNames(found.rawTitle, found.channel);
      editing = {
        youtubeId: found.youtubeId,
        title: names.title,
        artist: names.artist,
        // Start from the category being browsed and the current scene; the listener adjusts.
        mood: [filter !== 'all' ? filter : c.mood],
        weather: [c.weather],
        time: [c.time],
        isNew: true,
      };
    }

    $('editor-thumb').src = thumb(editing.youtubeId);
    $('editor-heading').textContent = editing.isNew ? 'Add a song' : 'Edit song';
    $('editor-title').value = editing.title;
    $('editor-artist').value = editing.artist;
    $('editor-delete').hidden = editing.isNew;
    $('editor-error').textContent = '';
    renderEditorChips();
    show('editor');
    $('editor-title').focus();
  }

  function renderEditorChips() {
    document.querySelectorAll('#lib-editor .chips[data-tags]').forEach(box => {
      const group = box.dataset.tags;
      box.replaceChildren(...OPTIONS[group].map(v => el('button', {
        type: 'button',
        class: 'chip',
        textContent: label(v),
        'aria-pressed': String(editing[group].includes(v)),
        onclick: () => {
          const list = editing[group];
          editing[group] = list.includes(v) ? list.filter(x => x !== v) : [...list, v];
          renderEditorChips();
        },
      })));
    });
  }

  function saveEditor(e) {
    e.preventDefault();
    const title = $('editor-title').value.trim();
    if (!title) {
      $('editor-error').textContent = 'Give the song a title.';
      return;
    }
    const missing = Object.keys(OPTIONS).filter(g => editing[g].length === 0);
    if (missing.length) {
      $('editor-error').textContent = `Pick at least one ${missing.join(', ')}.`;
      return;
    }
    const { isNew, ...song } = editing;
    Library.save({ ...song, title, artist: $('editor-artist').value.trim() });
    app.onChange();
    app.toast(isNew ? `Added "${title}".` : `Saved "${title}".`);
    show('main');
    renderLibrary();
    renderResults();
  }

  function deleteEditing() {
    const song = Library.get(editing.youtubeId);
    if (!song) return;
    Library.remove(song.youtubeId);
    app.onChange();
    app.toast(`Removed "${song.title}".`);
    show('main');
    renderLibrary();
    renderResults();
  }

  // ---------- library list ----------

  function renderLibrary() {
    const songs = Library.mine();
    const counts = { all: songs.length };
    for (const m of OPTIONS.mood) counts[m] = songs.filter(s => s.mood.includes(m)).length;

    $('lib-filter').replaceChildren(...['all', ...OPTIONS.mood].map(v => el('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': String(filter === v),
      onclick: () => { filter = v; renderLibrary(); },
    }, v === 'all' ? 'All' : label(v), el('span', { class: 'count', textContent: ` ${counts[v]}` }))));

    const shown = filter === 'all' ? songs : songs.filter(s => s.mood.includes(filter));
    $('lib-empty').hidden = shown.length > 0;
    $('lib-empty').textContent = songs.length === 0
      ? 'No songs yet. Search above to add your first one. Until then, the sample songs play.'
      : `No ${filter} songs yet. Songs you add now start in this category.`;

    $('lib-list').replaceChildren(...shown.map(s => el('li', { class: 'lib-item' },
      el('img', { src: thumb(s.youtubeId), alt: '', loading: 'lazy' }),
      el('div', { class: 'result-text' },
        el('span', { class: 'result-title', textContent: s.title }),
        el('span', { class: 'result-sub', textContent: s.artist }),
        el('span', { class: 'mini-tags', textContent: [...s.mood, ...s.weather, ...s.time].map(label).join(' · ') }),
      ),
      el('div', { class: 'item-actions' },
        el('button', { type: 'button', class: 'text-btn', textContent: 'Play', onclick: () => { app.play(s); $('library').close(); } }),
        el('button', { type: 'button', class: 'text-btn', textContent: 'Edit', onclick: () => startEditor(s) }),
      ),
    )));

    $('include-samples').checked = Library.includeSamples();
    $('include-samples').disabled = songs.length === 0;
  }

  // ---------- setup ----------

  function init(hooks) {
    app = hooks;
    $('open-library').addEventListener('click', open);
    $('close-library').addEventListener('click', () => $('library').close());
    $('library').addEventListener('click', e => {
      if (e.target === $('library')) $('library').close(); // click on the backdrop
    });
    $('search-form').addEventListener('submit', runSearch);

    $('key-form').addEventListener('submit', e => {
      e.preventDefault();
      Library.setApiKey($('key-input').value.trim());
      $('key-form').hidden = true;
      if ($('search-input').value.trim()) $('search-form').requestSubmit();
    });
    $('key-cancel').addEventListener('click', () => { $('key-form').hidden = true; });

    $('lib-editor').addEventListener('submit', saveEditor);
    $('editor-cancel').addEventListener('click', () => show('main'));
    $('editor-delete').addEventListener('click', deleteEditing);

    $('include-samples').addEventListener('change', e => {
      Library.setIncludeSamples(e.target.checked);
      app.onChange();
    });
  }

  return { init };
})();
