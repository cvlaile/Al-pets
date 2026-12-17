export const modes = ['auto', 'walk', 'idle', 'rest'];
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const key = 'pettwin-settings-v1';
const number = (value, fallback) => value == null || value === '' || !Number.isFinite(Number(value))
  ? fallback : Number(value);

export function loadSettings(store) {
  const get = name => {
    try { return store?.getItem(name); } catch { return null; }
  };
  let saved;
  try { saved = JSON.parse(get(key)); } catch {}
  const mode = saved?.mode ?? get('pettwin-mode');
  return {
    mode: modes.includes(mode) ? mode : 'auto',
    size: clamp(number(saved?.size ?? get('pettwin-size'), 67), 48, 84),
    touches: clamp(Math.trunc(number(saved?.touches ?? get('pettwin-touches'), 0)), 0, Number.MAX_SAFE_INTEGER),
    activity: clamp(number(saved?.activity, 50), 0, 100),
    paused: saved?.paused === true,
    quiet: saved?.quiet === true,
    reduced: saved?.reduced === true
  };
}

export function saveSettings(store, settings) {
  try { store?.setItem(key, JSON.stringify(settings)); } catch {}
}
