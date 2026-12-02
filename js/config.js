// Site settings.
//
// youtubeApiKey: lets everyone who opens the site search YouTube in "Add song".
// Anyone can read this key in the page source, so restrict it in Google Cloud
// (Credentials -> the key -> Edit):
//   - API restrictions: YouTube Data API v3 only
//   - Website restrictions: http://localhost:8000/* and the published site's address
// A key someone enters in the "Add song" window is used instead of this one.

const MOODSCAPE_CONFIG = {
  youtubeApiKey: 'AIzaSyCOVWy9OdCCbaA_P34ZEuJ10PuF7tOVtog',
};
