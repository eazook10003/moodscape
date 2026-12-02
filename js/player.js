// Thin wrapper around the YouTube IFrame Player API.
// The site uses its own play/skip buttons; YouTube just provides the audio.

const Player = (() => {
  let yt = null;
  let ready = false;
  let queued = null; // { id, autoplay } waiting for the player to load
  const handlers = { state: () => {}, ended: () => {}, error: () => {} };

  function init(elementId) {
    window.onYouTubeIframeAPIReady = () => {
      yt = new YT.Player(elementId, {
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, controls: 0, disablekb: 1, iv_load_policy: 3 },
        events: {
          onReady: () => {
            ready = true;
            if (queued) load(queued.id, queued.autoplay);
            queued = null;
          },
          onStateChange: e => {
            const s = e.data;
            handlers.state(s === YT.PlayerState.PLAYING || s === YT.PlayerState.BUFFERING);
            if (s === YT.PlayerState.ENDED) handlers.ended();
          },
          onError: e => handlers.error(e.data),
        },
      });
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => handlers.error('offline');
    document.head.appendChild(script);
  }

  function load(id, autoplay) {
    if (!ready) {
      queued = { id, autoplay };
      return;
    }
    if (autoplay) yt.loadVideoById(id);
    else yt.cueVideoById(id);
  }

  function play() {
    if (!ready) {
      if (queued) queued.autoplay = true;
      return;
    }
    yt.playVideo();
  }

  function pause() {
    if (ready) yt.pauseVideo();
  }

  function progress() {
    if (!ready || !yt.getDuration) return { current: 0, duration: 0 };
    return { current: yt.getCurrentTime() || 0, duration: yt.getDuration() || 0 };
  }

  function on(name, fn) {
    handlers[name] = fn;
  }

  return { init, load, play, pause, progress, on };
})();
