(() => {
  const tracks = {
    menu: new Audio('assets/audio/menu.m4a'),
    day: new Audio('assets/audio/day.m4a'),
    night: new Audio('assets/audio/night.m4a'),
    boss: new Audio('assets/audio/boss.m4a')
  };
  const effects = {
    bow: new Audio('assets/audio/arrow-shot.m4a'),
    sword: new Audio('assets/audio/sword-swing.m4a'),
    pickup: new Audio('assets/audio/pickup.m4a'),
    movement: new Audio('assets/audio/movement.m4a'),
    fire: new Audio('assets/audio/fire.m4a'),
    lightning: new Audio('assets/audio/lightning.m4a'),
    hammer: new Audio('assets/audio/hammer.m4a'),
    explosion: new Audio('assets/audio/explosion.m4a'),
    turret: new Audio('assets/audio/turret-shot.m4a'),
    victory: new Audio('assets/audio/victory.m4a'),
    defeat: new Audio('assets/audio/defeat.m4a'),
    button: new Audio('assets/audio/button.m4a')
  };
  const baseVolume = 0.28;
  const fadeDuration = 650;
  const muteKey = 'castle-guard-music-muted';
  let scene = document.body.classList.contains('game-page') ? 'day' : 'menu';
  let started = false;
  let muted = false;
  try { muted = localStorage.getItem(muteKey) === 'true'; } catch {}
  let activeAudio = null;
  let fadeFrame = 0;
  let transitionToken = 0;

  Object.values(tracks).forEach(track => {
    track.loop = true;
    track.preload = 'auto';
    track.volume = 0;
  });
  Object.values(effects).forEach(effect => { effect.preload = 'auto'; effect.volume = 0.42; });
  effects.movement.loop = true;
  effects.movement.volume = 0.04;
  effects.fire.volume = 0.3;
  effects.lightning.volume = 0.2;
  effects.explosion.volume = 0.2;
  effects.turret.volume = 0.24;
  let playerIsMoving = false;

  function switchTrack(name) {
    const next = tracks[name];
    if (!next || muted) return;
    if (activeAudio === next) return;
    if (fadeFrame) cancelAnimationFrame(fadeFrame);

    const token = ++transitionToken;
    const previousTracks = Object.values(tracks)
      .filter(track => track !== next && !track.paused)
      .map(track => ({ track, volume: track.volume }));
    const startingVolume = next.paused ? 0 : next.volume;
    activeAudio = next;
    next.volume = startingVolume;
    next.play().then(() => {
      if (token !== transitionToken) return;
      const start = performance.now();
      function fade(now) {
        const progress = Math.max(0, Math.min(1, (now - start) / fadeDuration));
        next.volume = startingVolume + (baseVolume - startingVolume) * progress;
        for (const { track, volume } of previousTracks) track.volume = volume * (1 - progress);
        if (progress < 1) {
          fadeFrame = requestAnimationFrame(fade);
        } else {
          for (const { track } of previousTracks) {
            track.pause();
            track.currentTime = 0;
          }
          fadeFrame = 0;
        }
      }
      fadeFrame = requestAnimationFrame(fade);
    }).catch(() => {
      if (token === transitionToken) activeAudio = null;
    });
  }

  function start() {
    if (muted) return;
    started = true;
    switchTrack(scene);
  }

  function setScene(name) {
    if (name !== null && !tracks[name]) return;
    scene = name;
    if (scene === null) stopMusic();
    else if (started && !muted) switchTrack(scene);
  }

  function stopMusic() {
    transitionToken++;
    if (fadeFrame) cancelAnimationFrame(fadeFrame);
    fadeFrame = 0;
    Object.values(tracks).forEach(track => { track.pause(); track.currentTime = 0; track.volume = 0; });
    activeAudio = null;
  }

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem(muteKey, String(muted)); } catch {}
    document.querySelectorAll('[data-music-toggle]').forEach(button => {
      button.textContent = muted ? '♫ 音樂：關' : '♫ 音樂：開';
      button.dataset.state = muted ? '關' : '開';
      button.setAttribute('aria-pressed', String(!muted));
    });
    if (muted) {
      stopMusic();
    } else {
      started = true;
      switchTrack(scene);
    }
  }

  function playEffect(name) {
    const source = effects[name];
    if (!source || name === 'movement') return;
    const sound = source.cloneNode();
    sound.volume = source.volume;
    sound.play().catch(() => {});
  }

  function setMoving(moving) {
    if (moving === playerIsMoving) return;
    playerIsMoving = moving;
    if (moving) {
      effects.movement.currentTime = 0;
      effects.movement.play().catch(() => {});
    } else {
      effects.movement.pause();
      effects.movement.currentTime = 0;
    }
  }

  document.addEventListener('pointerdown', start);
  document.addEventListener('keydown', start);
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('button, a[href]')) playEffect('button');
  });
  document.querySelectorAll('[data-music-toggle]').forEach(button => {
    button.textContent = muted ? '♫ 音樂：關' : '♫ 音樂：開';
    button.dataset.state = muted ? '關' : '開';
    button.setAttribute('aria-pressed', String(!muted));
    button.addEventListener('click', toggleMute);
  });
  window.GameAudio = { setScene, toggleMute, playEffect, setMoving };
  start();
})();
