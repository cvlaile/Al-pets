import {loadPet, profileURL} from './assets.js';
import {createAnimation} from './animation.js';
import {createBehavior} from './behavior.js';
import {bindGestures} from './gestures.js';
import {clamp, loadSettings, saveSettings} from './settings.js';
import {registerPWA} from './pwa.js';

const $ = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-mode]')];
let store;
try { store = window.localStorage; } catch {}
const settings = loadSettings(store);
const save = () => saveSettings(store, settings);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => motion.matches || settings.reduced || settings.quiet;
const behavior = createBehavior();
let stoppedAt;
let skipped = 0;
const clock = now => (stoppedAt ?? now) - skipped;
const stage = $('stage');
const pet = $('pet');
const dog = $('dog');
const labels = {
  idle: '正在待机', walk: '正在散步', rest: '正在休息',
  sleep: '睡着了', wake: '醒来啦', interact: '正在被抚摸'
};
let feedback;
const animation = createAnimation({
  stage, target: pet, dog, previousDog: $('previous-dog'),
  readState(now) {
    const {state, until} = behavior.next(clock(now), settings);
    if (state === 'walk' && !reduced()) animation.warmWalk();
    return {state, until: until + skipped, paused: settings.paused, reduced: reduced()};
  },
  onState(state, paused) {
    const label = paused ? '已暂停' : labels[state];
    if ($('state').textContent !== label) $('state').textContent = label;
  }
});

function refresh() {
  const now = performance.now();
  if (document.hidden || settings.paused) {
    stoppedAt ??= now;
    animation.suspend();
    feedback?.cancel();
  } else if (stoppedAt !== undefined) {
    skipped += now - stoppedAt;
    stoppedAt = undefined;
  }
  if (reduced()) feedback?.cancel();
  animation.run();
}
function setSize(size) {
  settings.size = Math.round(clamp(size, 48, 84));
  $('size').value = settings.size;
  stage.style.setProperty('--pet-scale', settings.size / 84);
}
function updateControls() {
  for (const button of buttons) {
    const active = button.dataset.mode === settings.mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  $('pause').textContent = settings.paused ? '继续' : '暂停';
  $('pause').setAttribute('aria-pressed', String(settings.paused));
  $('petcount').textContent = '已抚摸 ' + settings.touches + ' 次';
  $('activity-value').value = settings.activity;
  $('system-motion').hidden = !motion.matches;
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    settings.mode = button.dataset.mode;
    animation.restartPose();
    settings.paused = false;
    behavior.reset(clock(performance.now()), settings.activity);
    updateControls();
    save();
    refresh();
  });
}
$('pause').addEventListener('click', () => {
  settings.paused = !settings.paused;
  updateControls();
  save();
  refresh();
});
$('size').addEventListener('input', event => {
  setSize(Number(event.target.value));
  save();
});
$('activity').value = settings.activity;
$('activity').addEventListener('input', event => {
  settings.activity = Number(event.target.value);
  behavior.reset(clock(performance.now()), settings.activity);
  updateControls();
  save();
  refresh();
});
for (const key of ['quiet', 'reduced']) {
  $(key).checked = settings[key];
  $(key).addEventListener('change', event => {
    settings[key] = event.target.checked;
    if (key === 'quiet') behavior.reset(clock(performance.now()), settings.activity);
    save();
    refresh();
  });
}
bindGestures(pet, {
  start: animation.start,
  position: () => ({...animation.position(), size: settings.size}),
  move(x, y, size) { setSize(size); animation.move(x, y); },
  end() { save(); animation.end(); },
  pet() {
    settings.touches = Math.min(Number.MAX_SAFE_INTEGER, settings.touches + 1);
    if (!settings.paused) behavior.pet(clock(performance.now()));
    updateControls();
    save();
    if (!reduced() && !settings.paused && typeof $('hearts').animate === 'function') {
      feedback?.cancel();
      feedback = $('hearts').animate([
        {opacity: 0, transform: 'translate(-50%, 10px)'},
        {opacity: 1, offset: 0.24},
        {opacity: 0, transform: 'translate(-50%, -36px)'}
      ], {duration: 650});
    }
    animation.run();
  }
});
motion.addEventListener('change', () => { updateControls(); refresh(); });
document.addEventListener('visibilitychange', refresh);
window.addEventListener('pagehide', animation.suspend);
window.addEventListener('pageshow', refresh);
function network() { $('network').textContent = navigator.onLine ? '已联网' : '离线'; }
window.addEventListener('online', network);
window.addEventListener('offline', network);
network();
setSize(settings.size);
updateControls();
behavior.reset(performance.now(), settings.activity);
refresh();
async function startPet() {
  const selection = new URLSearchParams(location.search).get('pet');
  let profile;
  try {
    profile = await loadPet(profileURL(selection));
    await profile.preload(profile.animations.idle.slice(0, 1));
  } catch {
    if (!selection) throw new Error('演示宠物不可用');
    $('pack-status').textContent = '未能加载指定动作包，已切回演示比熊。';
    profile = await loadPet();
  }
  dog.src = profile.source(profile.animations.idle[0]);
  $('pet-name').textContent = profile.identity.displayName;
  animation.attach(profile);
  refresh();
}
startPet().catch(() => { $('pack-status').textContent = '宠物动作加载失败，请刷新重试。'; });

registerPWA({status: $('offline'), update: $('update'), version: $('version')});
