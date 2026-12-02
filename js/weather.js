// Live weather from Open-Meteo (free, no API key).
// Uses the browser's location, or a city the listener typed in instead.

const Weather = (() => {
  const CACHE_KEY = 'moodscape:weather';
  const MAX_AGE = 15 * 60 * 1000; // reuse a reading for 15 minutes

  // WMO weather codes -> the three scene weathers, plus a readable label.
  // There is no snow scene yet, so snow shows the cloudy landscape.
  function describe(code) {
    if (code === 0) return { weather: 'clear', label: 'Clear' };
    if (code === 1) return { weather: 'clear', label: 'Mostly clear' };
    if (code === 2) return { weather: 'clear', label: 'Partly cloudy' };
    if (code === 3) return { weather: 'cloudy', label: 'Overcast' };
    if (code === 45 || code === 48) return { weather: 'cloudy', label: 'Fog' };
    if (code >= 51 && code <= 57) return { weather: 'rainy', label: 'Drizzle' };
    if (code >= 61 && code <= 67) return { weather: 'rainy', label: 'Rain' };
    if (code >= 71 && code <= 77) return { weather: 'cloudy', label: 'Snow' };
    if (code >= 80 && code <= 82) return { weather: 'rainy', label: 'Showers' };
    if (code === 85 || code === 86) return { weather: 'cloudy', label: 'Snow showers' };
    if (code >= 95) return { weather: 'rainy', label: 'Thunderstorm' };
    return { weather: 'cloudy', label: 'Cloudy' };
  }

  function locate() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Location is not available in this browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        err => reject(new Error(err.code === 1 ? 'Location permission was denied.' : "Couldn't find your location.")),
        { timeout: 10000, maximumAge: 30 * 60 * 1000 },
      );
    });
  }

  async function fetchAt(lat, lon) {
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=weather_code,temperature_2m`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`The weather service answered ${res.status}.`);
    const data = await res.json();
    return { ...describe(data.current.weather_code), temp: Math.round(data.current.temperature_2m) };
  }

  const placeKey = place => (place ? `${place.lat},${place.lon}` : 'here');

  // Last reading, even if stale. Used to draw the right scene at startup.
  function cached() {
    try {
      return JSON.parse(localStorage.getItem(CACHE_KEY));
    } catch {
      return null;
    }
  }

  // place: { name, lat, lon } for a chosen city, or null for "where I am".
  async function get(place, force = false) {
    const saved = cached();
    if (!force && saved && saved.key === placeKey(place) && Date.now() - saved.at < MAX_AGE) return saved;

    const { lat, lon } = place || (await locate());
    const reading = { ...(await fetchAt(lat, lon)), key: placeKey(place), at: Date.now() };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(reading));
    } catch {}
    return reading;
  }

  async function findCity(name) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?count=1&format=json&name=${encodeURIComponent(name)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`The city search answered ${res.status}.`);
    const r = (await res.json()).results?.[0];
    if (!r) return null;
    return { name: r.country_code ? `${r.name}, ${r.country_code}` : r.name, lat: r.latitude, lon: r.longitude };
  }

  return { get, cached, findCity };
})();
