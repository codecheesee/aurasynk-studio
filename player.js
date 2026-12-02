(() => {
  "use strict";

  const duration = 12;
  const hero = document.getElementById("demo");
  const audio = document.getElementById("demo-audio");
  const heroPlay = document.getElementById("hero-play");
  const playerPlay = document.getElementById("player-play");
  const sound = document.getElementById("sound");
  const scrub = document.getElementById("scrub");
  const lookPicker = document.getElementById("track-look");
  const wave = document.getElementById("wave");
  const elapsed = document.getElementById("elapsed");
  const status = document.getElementById("player-status");
  const choices = [...document.querySelectorAll(".look-button")];
  const lights = [".room-wash", ".room-bass", ".room-accent"].map(selector => hero.querySelector(selector));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let selected = hero.dataset.look;
  let frames;
  let framesRequest;
  let previousFrame = -1;
  let animation = 0;
  let pendingSeek = null;

  function setMessage(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function setIcon(button, name) {
    button.querySelector("use").setAttribute("href", "#i-" + name);
  }

  function showPosition(seconds = audio.currentTime) {
    const position = Math.max(0, Math.min(duration, seconds));
    const displayed = Math.floor(position);
    elapsed.textContent = "0:" + String(displayed).padStart(2, "0");
    scrub.value = String(position);
    scrub.setAttribute("aria-valuetext", displayed + " of 12 seconds");
    wave.style.setProperty("--played", (position / duration * 100) + "%");
    if (!frames || reducedMotion.matches) return;

    const scene = frames.looks[selected];
    const index = Math.min(scene.length - 1, Math.floor(position * frames.fps));
    if (index === previousFrame) return;
    previousFrame = index;
    lights.forEach((light, channel) => {
      light.style.backgroundColor = scene[index][channel];
    });
  }

  function loadFrames() {
    if (!framesRequest) {
      framesRequest = fetch("./assets/moment-frames.json").then(async response => {
        if (!response.ok) throw new Error("Missing preview frames");
        const data = await response.json();
        const valid = Number.isInteger(data.fps) && data.fps > 0 && data.duration === duration
          && choices.every(choice => {
            const scene = data.looks?.[choice.dataset.look];
            return Array.isArray(scene) && scene.length === duration * data.fps
              && scene.every(frame => Array.isArray(frame) && frame.length === 3
                && frame.every(color => typeof color === "string" && /^#[\da-f]{6}$/i.test(color)));
          });
        if (!valid) throw new Error("Invalid preview frames");
        frames = data;
        showPosition();
      }).catch(() => {
        framesRequest = null;
        setMessage("The lighting preview could not load. Press Play again to retry.");
      });
    }
    return framesRequest;
  }

  function updatePlayback() {
    const playing = !audio.paused && !audio.ended;
    const action = playing ? "Pause" : audio.ended ? "Replay" : "Play";
    for (const button of [heroPlay, playerPlay]) setIcon(button, playing ? "pause" : "play");
    heroPlay.querySelector("span").textContent = action + " the demo";
    playerPlay.setAttribute("aria-label", action + " room demo");
    window.cancelAnimationFrame(animation);
    function update() {
      showPosition();
      if (!audio.paused && !audio.ended) animation = window.requestAnimationFrame(update);
    }
    update();
  }

  function start() {
    setMessage("");
    loadFrames();
    if (audio.ended || audio.currentTime >= duration) audio.currentTime = 0;
    if (audio.error) audio.load();
    audio.play().catch(error => {
      if (error.name !== "AbortError") {
        setMessage("The soundtrack could not play. Try Play again or download a Moment below.");
        updatePlayback();
      }
    });
  }

  function choose(choice, updateUrl = false) {
    selected = choice.dataset.look;
    hero.dataset.look = selected;
    document.getElementById("track-title").textContent = choice.querySelector(".look-desc").textContent;
    lookPicker.value = selected;
    choices.forEach(button => button.setAttribute("aria-pressed", String(button === choice)));
    previousFrame = -1;
    showPosition();
    if (updateUrl && (location.protocol === "http:" || location.protocol === "https:")) {
      const url = new URL(location.href);
      url.searchParams.set("look", selected);
      url.hash = "demo";
      window.history.replaceState(null, "", url);
    }
  }

  function seek(seconds) {
    if (audio.readyState === 0) {
      pendingSeek = seconds;
      audio.load();
    } else {
      audio.currentTime = seconds;
    }
    showPosition(seconds);
  }

  for (const button of [heroPlay, playerPlay]) {
    button.disabled = false;
    button.addEventListener("click", () => {
      if (audio.paused || audio.ended) start();
      else audio.pause();
    });
  }

  for (const choice of choices) {
    choice.disabled = false;
    choice.addEventListener("click", () => {
      choose(choice, true);
      if (audio.paused || audio.ended) start();
      document.getElementById("player").scrollIntoView({block: "end", behavior: reducedMotion.matches ? "instant" : "smooth"});
      playerPlay.focus({preventScroll: true});
    });
  }

  lookPicker.disabled = false;
  lookPicker.addEventListener("change", () => {
    const choice = choices.find(button => button.dataset.look === lookPicker.value);
    if (choice) choose(choice, true);
  });

  scrub.disabled = false;
  scrub.addEventListener("input", () => seek(scrub.valueAsNumber));
  audio.addEventListener("loadedmetadata", () => {
    if (pendingSeek !== null) {
      audio.currentTime = pendingSeek;
      pendingSeek = null;
    }
  });
  audio.addEventListener("seeked", () => showPosition());
  for (const event of ["play", "pause", "ended"]) audio.addEventListener(event, updatePlayback);
  sound.disabled = false;
  sound.addEventListener("click", () => {
    audio.muted = !audio.muted;
    const action = audio.muted ? "Unmute" : "Mute";
    sound.querySelector("span").textContent = action;
    sound.setAttribute("aria-label", action + " demo audio");
    sound.setAttribute("aria-pressed", String(audio.muted));
    setIcon(sound, audio.muted ? "muted" : "volume");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !audio.paused) audio.pause();
  });
  reducedMotion.addEventListener("change", () => {
    previousFrame = -1;
    showPosition();
  });

  const requestedLook = new URLSearchParams(location.search).get("look");
  const initial = choices.find(choice => choice.dataset.look === requestedLook);
  if (initial) choose(initial);
})();
