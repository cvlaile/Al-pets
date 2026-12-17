import {clamp} from './settings.js';

export function createAnimation({stage, target, dog, previousDog, readState, onState}) {
  let x = 0;
  let y = 0;
  let direction = 1;
  let width = 0;
  let height = 0;
  let dogWidth = 0;
  let dogHeight = 0;
  let timer;
  let last = 0;
  let elapsed = 0;
  let phaseStart = 0;
  let previous = '';
  let interactionAction = 'interact';
  let transition;
  let blinkAt = 2800;
  let gesturing = false;
  let pet;
  let walkingReady = false;
  let walkingLoading = false;
  let posesReady = false;

  function place() {
    const edgeX = Math.max(0, (width - dogWidth) / 2 - 6);
    x = clamp(x, -edgeX, edgeX);
    y = clamp(y, Math.min(0, dogHeight + height * 0.07 + 8 - height), 0);
    target.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), ${y.toFixed(1)}px, 0)`;
  }

  const observer = new ResizeObserver(() => {
    width = stage.clientWidth;
    height = stage.clientHeight;
    dogWidth = target.offsetWidth;
    dogHeight = target.offsetHeight;
    place();
  });
  observer.observe(stage);
  observer.observe(target);

  function stopTransition() {
    transition?.cancel();
    transition = undefined;
    previousDog.hidden = true;
  }

  function show(key, state, reduced) {
    const source = key && pet?.source(key);
    if (reduced) stopTransition();
    if (source && source !== dog.src) {
      if (!reduced && target.dataset.pose !== state && dog.complete && dog.naturalWidth &&
          typeof previousDog.animate === 'function') {
        stopTransition();
        previousDog.src = dog.src;
        previousDog.hidden = false;
        transition = previousDog.animate([{opacity: 1}, {opacity: 0}], {duration: pet.animations.walkFront.length ? 240 : 160});
        transition.onfinish = stopTransition;
      }
      dog.src = source;
    }
    target.dataset.pose = state;
    target.dataset.breathe = String(!reduced && (state === 'sleep' || state === 'rest'));
  }

  function run() {
    clearTimeout(timer);
    if (document.hidden || gesturing) return;
    const now = performance.now();
    const dt = last ? now - last : 0;
    last = now;
    elapsed += dt;
    const {state, until, paused, reduced} = readState(now);
    onState(state, paused);
    if (paused) return;
    if (state !== previous) {
      if (state === 'interact') {
        interactionAction = ['rest', 'sleep'].includes(previous) && pet?.animations.interactRest.length
          ? 'interactRest' : 'interact';
      }
      phaseStart = elapsed;
      blinkAt = elapsed + 2200 + Math.random() * 4100;
      previous = state;
    }
    const age = elapsed - phaseStart;
    const set = pet?.animations;
    let key = set?.idle[0];
    let delay = Math.max(20, until - now);
    if (posesReady && state === 'idle' && !reduced && set.idle.length > 1) {
      key = pet.frameAt('idle', age, 140, true);
      delay = Math.min(delay, 58);
    } else if (state === 'walk' && !reduced && walkingReady && set.walkFront.length) {
      const duration = pet.duration('walkFront', 100);
      key = pet.frameAt('walkFront', age, 100);
      if (age < duration) delay = Math.min(delay, 50);
    } else if (state === 'walk' && !reduced && walkingReady && set.walkLeft.length && set.walkRight.length) {
      const edge = Math.max(0, (width - dogWidth) / 2 - 6);
      x += direction * Math.min(dt, 140) * 0.016;
      if (edge > 0 && Math.abs(x) >= edge) direction = x >= 0 ? -1 : 1;
      place();
      key = pet.frameAt(direction < 0 ? 'walkLeft' : 'walkRight', age, 115, true);
      delay = 58;
    } else if (posesReady && (state === 'rest' || state === 'sleep')) {
      key = pet.frameAt(state, reduced ? 0 : age, 140, true);
      if (!reduced && set[state].length > 1) delay = Math.min(delay, 58);
    } else if (posesReady && !reduced && state === 'interact' && set[interactionAction].length) {
      key = pet.frameAt(interactionAction, age, 140);
      delay = Math.min(delay, 58);
    } else if (posesReady && !reduced && state === 'wake') {
      key = set.wake[age < 140 ? 0 : 1] ?? set.idle[0];
      delay = 100;
    } else if (posesReady && !reduced && state === 'idle' && set.blink.length) {
      const blinkAge = elapsed - blinkAt;
      if (blinkAge >= 0 && blinkAge < 210) {
        key = set.blink[blinkAge < 65 ? 0 : blinkAge < 140 ? 1 : 2] ?? set.idle[0];
        delay = Math.min(delay, 60);
      } else {
        if (blinkAge >= 210) blinkAt = elapsed + 2700 + Math.random() * 3900;
        delay = Math.min(delay, Math.max(25, blinkAt - elapsed));
      }
    }
    show(key, state, reduced);
    if (Number.isFinite(delay)) timer = setTimeout(run, delay);
  }

  function suspend() {
    clearTimeout(timer);
    last = 0;
    target.dataset.breathe = 'false';
    stopTransition();
  }

  return {
    attach(profile) {
      pet = profile;
      const set = profile.animations;
      profile.preload([...new Set([...set.idle, ...set.rest, ...set.sleep, ...set.wake, ...set.blink, ...set.interact, ...set.interactRest])])
        .then(() => { posesReady = true; run(); }).catch(() => {});
    },
    warmWalk() {
      if (!pet || walkingReady || walkingLoading) return;
      walkingLoading = true;
      pet.preload([...pet.animations.walkLeft, ...pet.animations.walkRight, ...pet.animations.walkFront])
        .then(() => { walkingReady = true; previous = ""; last = 0; run(); }).catch(() => {}).finally(() => { walkingLoading = false; });
    },
    run, suspend,
    restartPose() { previous = ""; last = 0; },
    position: () => ({offsetX: x, offsetY: y}),
    start() { gesturing = true; suspend(); },
    move(nextX, nextY) { x = nextX; y = nextY; place(); },
    end() { gesturing = false; run(); }
  };
}
