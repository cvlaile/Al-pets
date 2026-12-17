const transitions = {
  idle: ['walk', 'rest'], walk: ['rest'], rest: ['sleep', 'idle'],
  sleep: ['wake'], wake: ['idle']
};
const durations = {
  idle: [6500, 14000], walk: [3500, 6500], rest: [7500, 14000],
  sleep: [15000, 32000], wake: [600, 900]
};

export function createBehavior(random = Math.random) {
  let phase = 'idle';
  let until = 0;
  let interactionUntil = 0;
  const range = ([min, max]) => min + (max - min) * random();
  function enter(state, time, activity) {
    phase = state;
    until = time + range(durations[state]) * (state === 'walk' || state === 'wake'
      ? 1 : 1.5 - activity / 100);
  }
  return {
    reset(time, activity) {
      enter('idle', time, activity);
      interactionUntil = 0;
    },
    pet(time) {
      interactionUntil = time + 900;
    },
    next(time, {mode, quiet, activity}) {
      if (time < interactionUntil) return {state: 'interact', until: interactionUntil};
      if (mode !== 'auto') return {state: mode, until: Infinity};
      if (time >= until) {
        const options = transitions[phase];
        const next = phase === 'idle' ? options[random() < activity / 100 && !quiet ? 0 : 1]
          : phase === 'rest' ? options[random() < (quiet ? 0.9 : 0.7) ? 0 : 1] : options[0];
        enter(next, time, activity);
      }
      return {state: phase, until};
    }
  };
}
