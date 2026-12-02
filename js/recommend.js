// Tag-based recommendation.
// Every song gets points for each condition it matches. Mood counts the most,
// because it is the one thing the listener chooses directly.

const WEIGHTS = { mood: 3, weather: 2, time: 2 };
const MAX_SCORE = WEIGHTS.mood + WEIGHTS.weather + WEIGHTS.time;

function scoreSong(song, conditions) {
  let score = 0;
  const matched = [];
  for (const group of Object.keys(WEIGHTS)) {
    if (song[group].includes(conditions[group])) {
      score += WEIGHTS[group];
      matched.push(group);
    }
  }
  return { song, score, matched };
}

// Picks a song for the conditions, skipping anything in `recent`.
// It chooses among the best matches (and ones just below them) at random,
// with higher scores more likely, so skipping keeps giving fresh but fitting songs.
function recommend(songs, conditions, recent = []) {
  let pool = songs.filter(s => !recent.includes(s.youtubeId));
  if (pool.length === 0) pool = songs;

  const scored = pool.map(s => scoreSong(s, conditions));
  const best = Math.max(...scored.map(r => r.score));
  const shortlist = scored.filter(r => r.score >= best - 1);

  const weights = shortlist.map(r => 2 ** r.score);
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < shortlist.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return shortlist[i];
  }
  return shortlist[shortlist.length - 1];
}
