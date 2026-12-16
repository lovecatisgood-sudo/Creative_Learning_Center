// Shared by the English and Thai games. Keep the current song audible until
// the browser confirms that the requested song is actually playing.
window.createGameMusic = function (sources, pick, silence) {
  "use strict";
  const tracks = {};
  let enabled = true, requested = null, playing = null, level = 1;
  let retryTimer = 0, attempts = 0, fadeTimer = 0;

  function wanted(key) {
    return enabled && !document.hidden && key === requested;
  }

  function pause(audio) {
    audio.muted = true; // iOS may ignore volume changes.
    audio.pause();
    audio.volume = 0;
  }

  function fade() {
    clearInterval(fadeTimer);
    if (!playing) return;
    const audio = tracks[playing];
    let ticks = 0;
    fadeTimer = setInterval(() => {
      const delta = level - audio.volume;
      if (++ticks >= 15 || Math.abs(delta) <= 0.08) {
        audio.volume = level;
        clearInterval(fadeTimer);
      } else {
        audio.volume += Math.sign(delta) * 0.08;
      }
    }, 30);
  }

  function cancelRetry() {
    clearTimeout(retryTimer);
    retryTimer = attempts = 0;
  }

  function retry(key, error) {
    // Playback policy requires a real gesture. Never retry in the frame loop.
    if (!wanted(key) || retryTimer || attempts >= 3 || error?.name === "NotAllowedError") return;
    retryTimer = setTimeout(() => {
      retryTimer = 0;
      if (wanted(key)) kick();
    }, 500 * 2 ** attempts);
    attempts++;
  }

  function source(key) {
    const audio = tracks[key];
    if (!audio.hasTrack) {
      // Mark this first so a late completion of the silent unlock cannot pause it.
      audio.hasTrack = true;
      audio.pause();
      audio.preload = "auto";
      audio.src = sources[key];
    }
    return audio;
  }

  function kick() {
    const key = requested;
    if (!key || !wanted(key)) return;
    const audio = source(key);
    if (audio.error) audio.load();
    audio.muted = false;
    if (!audio.paused) return;
    try {
      audio.play()?.catch(error => retry(key, error));
    } catch (error) {
      retry(key, error);
    }
  }

  function prime() {
    for (const key in sources) {
      if (tracks[key]) continue;
      const audio = tracks[key] = new Audio();
      audio.loop = true;
      audio.volume = 0;
      audio.addEventListener("playing", () => {
        if (!audio.hasTrack || audio.paused || audio.readyState < 2 || !wanted(key)) return;
        cancelRetry();
        if (playing && playing !== key) pause(tracks[playing]);
        playing = key;
        fade();
      });
      audio.addEventListener("error", () => retry(key));
      audio.addEventListener("pause", () => {
        if (audio.hasTrack && audio.paused) retry(key);
      });
      // Unlock each media element in the first gesture without downloading
      // all the boss music. Leave the opening song to start() in that gesture.
      if (key === "default" || !silence) continue;
      audio.src = silence;
      audio.muted = true;
      const done = () => { if (!audio.hasTrack) audio.pause(); };
      try {
        const pending = audio.play();
        if (pending) pending.then(done, done);
        else done();
      } catch (_) { done(); }
    }
  }

  function start() {
    cancelRetry();
    const previous = requested;
    requested = pick();
    if (previous && previous !== playing && previous !== requested) pause(tracks[previous]);
    kick();
  }

  function stop(keepSelection = false) {
    cancelRetry();
    clearInterval(fadeTimer);
    if (!keepSelection) requested = null;
    playing = null;
    for (const audio of Object.values(tracks)) pause(audio);
  }

  function toggle() {
    enabled = !enabled;
    if (!enabled) stop(true);
    else if (requested) start();
    return enabled;
  }

  function resume() {
    if (requested && wanted(requested) && tracks[requested].paused && !retryTimer) kick();
  }
  window.addEventListener("pointerup", resume, { passive: true });
  window.addEventListener("keydown", resume);
  // A failed stream can still report paused=false. A fresh connection gives
  // that song a new retry budget, even after all previous attempts failed.
  window.addEventListener("online", () => {
    if (!requested || !wanted(requested)) return;
    cancelRetry();
    kick();
  });

  return {
    prime, start, stop, toggle,
    isOn: () => enabled,
    duck(value) { level = value; fade(); },
    update() { if (requested && enabled && requested !== pick()) start(); },
    prefetch(key) {
      if (!enabled || document.hidden || tracks[key]?.hasTrack) return;
      const network = navigator.connection;
      if (!network?.saveData && !/2g/.test(network?.effectiveType)) source(key);
    },
  };
};
