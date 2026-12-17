import {createPhotoStore} from './photo-store.js';

const get = id => document.getElementById(id);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const store = createPhotoStore();
let pet = null;
let photoUrl = null;
let cutoutUrl = null;
let candidates = [];
let revision = 0;
let reaction;
let ready = false;
const framing = {zoom: 100, x: 50, y: 50};
const framingKeys = Object.keys(framing);

function showFraming(value) {
  for (const key of framingKeys) {
    const control = get('photo-' + key);
    control.value = value?.[key] ?? framing[key];
    const amount = Number(control.value);
    get('portrait').style.setProperty('--photo-' + key, key === 'zoom' ? amount / 100 : amount + '%');
  }
}

async function saveFraming(value) {
  if (!pet || candidates.length) return;
  showFraming(value);
  const next = pet.cutout ? {...pet, cutoutFraming: value} : {...pet, framing: value};
  adopt(next);
  try {
    await store.save(next);
  } catch {
    get('feedback').textContent = '构图未能保存。';
  }
}

function revoke(url) {
  if (url) URL.revokeObjectURL(url);
}

function adopt(next) {
  const previous = pet;
  if (!next) {
    revoke(photoUrl);
    revoke(cutoutUrl);
    photoUrl = null;
    cutoutUrl = null;
    pet = null;
    return;
  }
  if (!previous || previous.photo !== next.photo) {
    revoke(photoUrl);
    photoUrl = URL.createObjectURL(next.photo);
  }
  if (!next.cutout) {
    revoke(cutoutUrl);
    cutoutUrl = null;
  } else if (!previous || previous.cutout !== next.cutout) {
    revoke(cutoutUrl);
    cutoutUrl = URL.createObjectURL(next.cutout);
  }
  pet = next;
}

function display() {
  const candidate = candidates[Number(get('candidate').value)];
  const cutout = !candidate && Boolean(pet?.cutout);
  const image = candidate?.url ?? (pet ? (cutout ? cutoutUrl : photoUrl) : null);
  get('cutout-panel').hidden = !pet || Boolean(candidate);
  get('clear-cutout').hidden = !cutout;
  get('companion').classList.toggle('cutout', cutout);
  get('companion').hidden = !image;
  get('companion').disabled = !pet || Boolean(candidate);
  get('empty').hidden = !ready || Boolean(image);
  if (image) get('portrait').src = image;
  else get('portrait').removeAttribute('src');
  get('name').textContent = pet?.name ?? '我的照片宠物';
  get('count').hidden = !pet;
  get('count').textContent = pet ? '已抚摸 ' + pet.touches + ' 次' : '';
  get('controls').hidden = !pet;
  get('framing').hidden = !pet || Boolean(candidate);
  showFraming(candidate ? null : cutout ? pet.cutoutFraming : pet?.framing);
  get('pause-photo').checked = Boolean(pet?.paused);
  get('save').disabled = !candidate;
  get('companion').classList.toggle('breathing',
    Boolean(pet && !candidate && !pet.paused && !motion.matches && !document.hidden));
}

function encode(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法编码图片')), type, quality);
  });
}

async function resize(file, cutout = false) {
  const objectURL = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = objectURL;
    });
    const scale = Math.min(1, 700 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', {alpha: cutout});
    if (!cutout) {
      context.fillStyle = '#f7f7ef';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (!cutout) return encode(canvas, 'image/jpeg', 0.86);
    const {width, height} = canvas;
    const pixels = context.getImageData(0, 0, width, height).data;
    let left = width, top = height, right = -1, bottom = -1;
    let transparent = false;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = pixels[(y * width + x) * 4 + 3];
        if (alpha < 16) transparent = true;
        else {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    if (!transparent || right < left) throw new Error('Missing visible subject or transparency');
    const cropped = document.createElement('canvas');
    cropped.width = right - left + 1;
    cropped.height = bottom - top + 1;
    cropped.getContext('2d').drawImage(canvas, left, top, cropped.width, cropped.height,
      0, 0, cropped.width, cropped.height);
    return encode(cropped, 'image/png');
  } finally {
    URL.revokeObjectURL(objectURL);
  }
}

function setCandidates(results) {
  for (const item of candidates) URL.revokeObjectURL(item.url);
  candidates = results;
  get('candidate').replaceChildren(...results.map((item, index) => new Option(item.label, index)));
  get('candidate').hidden = results.length < 2;
  get('candidate-label').hidden = results.length < 2;
  display();
}

get('photos').addEventListener('change', async event => {
  const token = ++revision;
  const files = [...event.target.files];
  setCandidates([]);
  if (!files.length) {
    get('feedback').textContent = '';
    return;
  }
  get('feedback').textContent = '正在准备预览…';
  const results = [];
  const discard = () => { for (const item of results) URL.revokeObjectURL(item.url); };
  for (const [index, file] of files.slice(0, 4).entries()) {
    try {
      const blob = await resize(file);
      if (token !== revision) { discard(); return; }
      results.push({label: '照片 ' + (index + 1), blob, url: URL.createObjectURL(blob)});
    } catch {}
    if (token !== revision) { discard(); return; }
  }
  setCandidates(results);
  get('feedback').textContent = results.length
    ? '预览已就绪。' + (files.length > 4 ? '已取前 4 张。' : '')
    : '无法读取这些照片，可以换成 JPEG 或 PNG 重试。';
});

get('cutout-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!pet || !file || candidates.length) return;
  const token = ++revision;
  get('feedback').textContent = '正在读取透明图片…';
  try {
    const cutout = await resize(file, true);
    if (token !== revision || !pet) return;
    const next = {...pet, cutout, cutoutFraming: null};
    await store.save(next);
    adopt(next);
    display();
    get('feedback').textContent = '已使用去背景形象。';
  } catch {
    if (token === revision) get('feedback').textContent = '无法保存抠图，请确认选的是带透明背景的宠物图片，并检查本地存储。';
  }
});
get('clear-cutout').addEventListener('click', async () => {
  if (!pet?.cutout) return;
  ++revision;
  const next = {...pet, cutout: null, cutoutFraming: null};
  try {
    await store.save(next);
    adopt(next);
    display();
    get('feedback').textContent = '已切回原照片。';
  } catch { get('feedback').textContent = '未能保存，请重试。'; }
});

get('candidate').addEventListener('change', display);
get('import').addEventListener('submit', async event => {
  event.preventDefault();
  const candidate = candidates[Number(get('candidate').value)];
  if (!candidate) return;
  const next = {
    name: get('nickname').value.trim() || '我的照片宠物',
    photo: candidate.blob, cutout: null, touches: 0,
    paused: Boolean(pet?.paused), framing: null, cutoutFraming: null
  };
  try {
    await store.save(next);
    adopt(next);
    get('photos').value = '';
    setCandidates([]);
    get('feedback').textContent = '已保存到当前浏览器。';
  } catch { get('feedback').textContent = '保存失败，请检查浏览器的存储空间或隐私设置。'; }
});

get('companion').addEventListener('click', async () => {
  if (!pet || candidates.length) return;
  const next = {...pet, touches: pet.touches + 1};
  adopt(next);
  display();
  try {
    await store.save(next);
    get('feedback').textContent = '摸摸成功。';
  } catch { get('feedback').textContent = '摸摸成功。抚摸次数未能保存。'; }
  if (pet.paused || motion.matches) return;
  reaction?.cancel();
  reaction = get('companion').animate([
    {transform: 'translateY(0)'}, {transform: 'translateY(-5px)'}, {transform: 'translateY(0)'}
  ], {duration: 340, easing: 'ease-in-out'});
});

get('pause-photo').addEventListener('change', async event => {
  if (!pet) return;
  const next = {...pet, paused: event.target.checked};
  if (next.paused) reaction?.cancel();
  adopt(next);
  display();
  try { await store.save(next); }
  catch { get('feedback').textContent = '暂停设置未能保存。'; }
});

get('delete').addEventListener('click', async () => {
  if (!confirm('删除浏览器中保存的宠物图片和抚摸次数？')) return;
  try {
    await store.clear();
    adopt(null);
    ++revision;
    get('photos').value = '';
    get('nickname').value = '';
    setCandidates([]);
    get('feedback').textContent = '已删除照片宠物。';
  } catch { get('feedback').textContent = '删除失败，请重试。'; }
});

for (const key of framingKeys) {
  const control = get('photo-' + key);
  control.addEventListener('input', () => {
    const value = Number(control.value);
    get('portrait').style.setProperty('--photo-' + key, key === 'zoom' ? value / 100 : value + '%');
  });
  control.addEventListener('change', () => {
    saveFraming(Object.fromEntries(framingKeys.map(field => [field, Number(get('photo-' + field).value)])));
  });
}
get('reset-framing').addEventListener('click', () => { saveFraming(framing); });

motion.addEventListener('change', () => { reaction?.cancel(); display(); });
document.addEventListener('visibilitychange', () => { reaction?.cancel(); display(); });

async function init() {
  try {
    const saved = await store.load();
    if (saved) adopt(saved);
  } catch {
    get('feedback').textContent = '当前浏览器无法读取本地宠物。';
  }
  ready = true;
  display();
}
init();
