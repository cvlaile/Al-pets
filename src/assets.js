const demoProfile = new URL('../assets/bichon/pet.json', import.meta.url);

export function profileURL(selection, defaultURL = demoProfile) {
  if (!selection) return defaultURL;
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(selection)) throw new Error('无效的宠物动作包名称');
  return new URL('../' + selection + '/pet.json', defaultURL);
}

export function resolveProfile(pet, url) {
  if (pet?.schemaVersion !== 1) throw new Error('不支持的宠物资料版本');
  const {identity, assetManifest} = pet;
  if (!identity?.id || !identity?.displayName || !assetManifest?.frames || !assetManifest.animations) {
    throw new Error('宠物资料不完整');
  }
  const {frames, animations: declared, timing = {}} = assetManifest;
  for (const file of Object.values(frames)) {
    if (typeof file !== 'string' || !/^[\w-]+\.(png|webp)$/i.test(file)) {
      throw new Error('动作帧必须是动作包内的 PNG 或 WebP');
    }
  }
  const sequence = name => Array.isArray(declared[name])
    ? declared[name].filter(key => typeof key === 'string' && Object.hasOwn(frames, key)) : [];
  const idle = sequence('idle');
  if (!idle.length) throw new Error('缺少待机素材');
  const animations = {idle};
  for (const name of ['rest', 'sleep', 'wake', 'blink', 'walkLeft', 'walkRight', 'walkFront', 'interact', 'interactRest']) {
    animations[name] = sequence(name);
  }
  animations.rest = animations.rest.length ? animations.rest : idle;
  animations.sleep = animations.sleep.length ? animations.sleep : animations.rest;
  const frameMs = (action, index, fallback) => {
    const value = timing[action]?.[index];
    return Number.isFinite(value) && value >= 40 && value <= 5000 ? value : fallback;
  };
  function duration(action, fallback) {
    return (animations[action] ?? []).reduce((sum, _, index) => sum + frameMs(action, index, fallback), 0);
  }
  function frameAt(action, elapsed, fallback, loop = false) {
    const keys = animations[action];
    if (!keys?.length) return idle[0];
    const total = duration(action, fallback);
    let remaining = loop ? elapsed % total : Math.min(elapsed, total - 1);
    for (const [index, key] of keys.entries()) {
      remaining -= frameMs(action, index, fallback);
      if (remaining < 0) return key;
    }
    return keys.at(-1);
  }
  const source = key => new URL(Object.hasOwn(frames, key) ? frames[key] : frames[idle[0]], url).href;
  return {identity, animations, source, frameAt, duration};
}

export async function loadPet(url = demoProfile) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('宠物资料加载失败');
  const profile = resolveProfile(await response.json(), response.url);
  const loading = new Map();
  function preload(key) {
    if (!loading.has(key)) {
      const image = new Image();
      const ready = new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = profile.source(key);
      }).catch(error => {
        loading.delete(key);
        throw error;
      });
      loading.set(key, {image, ready});
    }
    return loading.get(key).ready;
  }
  return {...profile, preload: keys => Promise.all(keys.map(preload))};
}
