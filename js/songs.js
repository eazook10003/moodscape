// Song library.
// Each song can have several tags in each group, so one song can fit many settings.
//   time:    morning, afternoon, evening, night
//   weather: clear, cloudy, rainy      ("clear" shows as "Sunny" during the day)
//   mood:    energetic, happy, calm, melancholy
// youtubeId is the part after "watch?v=" in a YouTube link.
//
// These are placeholder picks for the check-in. Swap in your own songs later.

const SONGS = [
  // Bright, upbeat
  { title: 'Walking On Sunshine', artist: 'Katrina & The Waves', youtubeId: 'iPUmE-tne5U',
    time: ['morning', 'afternoon'], weather: ['clear'], mood: ['energetic', 'happy'] },
  { title: 'Here Comes The Sun', artist: 'The Beatles', youtubeId: 'KQetemT1sWc',
    time: ['morning'], weather: ['clear', 'cloudy'], mood: ['happy', 'calm'] },
  { title: 'Happy', artist: 'Pharrell Williams', youtubeId: 'ZbZSe6N_BXs',
    time: ['morning', 'afternoon'], weather: ['clear'], mood: ['happy', 'energetic'] },
  { title: 'Wake Me Up', artist: 'Avicii', youtubeId: 'IcrbM1l_BoI',
    time: ['morning'], weather: ['clear', 'cloudy'], mood: ['energetic'] },
  { title: 'Dynamite', artist: 'BTS', youtubeId: 'gdZLi9oWNZg',
    time: ['morning', 'afternoon'], weather: ['clear'], mood: ['happy', 'energetic'] },
  { title: 'Take On Me', artist: 'a-ha', youtubeId: 'djV11Xbc914',
    time: ['morning', 'afternoon'], weather: ['clear', 'cloudy'], mood: ['energetic', 'happy'] },
  { title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', youtubeId: 'OPf0YbXqDm0',
    time: ['afternoon', 'evening'], weather: ['clear'], mood: ['energetic', 'happy'] },
  { title: 'Shape of You', artist: 'Ed Sheeran', youtubeId: 'JGwWNGJdvx8',
    time: ['afternoon', 'evening'], weather: ['clear'], mood: ['energetic', 'happy'] },
  { title: 'Africa', artist: 'Toto', youtubeId: 'FTQbiNvZqaY',
    time: ['afternoon', 'evening'], weather: ['clear', 'cloudy', 'rainy'], mood: ['happy', 'calm'] },

  // Evening and night drives
  { title: 'Blinding Lights', artist: 'The Weeknd', youtubeId: '4NRXx6U8ABQ',
    time: ['evening', 'night'], weather: ['clear'], mood: ['energetic'] },
  { title: "That's What I Like", artist: 'Bruno Mars', youtubeId: 'PMivT7MJ41M',
    time: ['evening', 'night'], weather: ['clear'], mood: ['happy', 'energetic'] },
  { title: 'Viva La Vida', artist: 'Coldplay', youtubeId: 'dvgZkm1xWPE',
    time: ['afternoon', 'evening'], weather: ['cloudy'], mood: ['energetic', 'melancholy'] },
  { title: 'Bohemian Rhapsody', artist: 'Queen', youtubeId: 'fJ9rUzIMcZQ',
    time: ['evening', 'night'], weather: ['cloudy', 'rainy'], mood: ['energetic', 'melancholy'] },
  { title: 'Yellow', artist: 'Coldplay', youtubeId: 'yKNxeF4KMsY',
    time: ['evening', 'night'], weather: ['clear'], mood: ['calm', 'happy'] },
  { title: 'Perfect', artist: 'Ed Sheeran', youtubeId: '2Vv-BfVoq4g',
    time: ['evening', 'night'], weather: ['clear'], mood: ['calm', 'happy'] },

  // Quiet, rainy, reflective
  { title: 'Through the Night', artist: 'IU', youtubeId: 'BzYnNdJhZQw',
    time: ['night'], weather: ['clear', 'rainy'], mood: ['calm'] },
  { title: 'Clair de Lune', artist: 'Claude Debussy', youtubeId: 'CvFH_6DNRCY',
    time: ['night', 'morning'], weather: ['clear', 'rainy'], mood: ['calm'] },
  { title: "Don't Know Why", artist: 'Norah Jones', youtubeId: 'tO4dxvguQDk',
    time: ['morning', 'evening', 'night'], weather: ['rainy', 'cloudy'], mood: ['calm'] },
  { title: 'No Surprises', artist: 'Radiohead', youtubeId: 'u5CVsCnxyXg',
    time: ['evening', 'night'], weather: ['rainy', 'cloudy'], mood: ['calm', 'melancholy'] },
  { title: 'Apocalypse', artist: 'Cigarettes After Sex', youtubeId: 'sElE_BfQ67s',
    time: ['night'], weather: ['rainy', 'cloudy', 'clear'], mood: ['calm', 'melancholy'] },
  { title: 'Somewhere Only We Know', artist: 'Keane', youtubeId: 'Oextk-If8HQ',
    time: ['afternoon', 'evening'], weather: ['cloudy'], mood: ['melancholy', 'calm'] },
  { title: 'The Scientist', artist: 'Coldplay', youtubeId: 'RB-RcX5DS5A',
    time: ['afternoon', 'evening'], weather: ['rainy', 'cloudy'], mood: ['melancholy'] },
  { title: 'Someone Like You', artist: 'Adele', youtubeId: 'hLQl3WQQoQ0',
    time: ['evening', 'night'], weather: ['rainy'], mood: ['melancholy'] },
  { title: 'Glimpse of Us', artist: 'Joji', youtubeId: 'FvOpPeKSf_4',
    time: ['night'], weather: ['rainy', 'cloudy'], mood: ['melancholy'] },
];
