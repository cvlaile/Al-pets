import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {createBehavior} from '../src/behavior.js';
import {loadSettings, saveSettings} from '../src/settings.js';

test('migration and resilient storage', () => {
  const values = new Map([['pettwin-size', '84'], ['pettwin-mode', 'rest'], ['pettwin-touches', '21']]);
  const store = {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)};
  const settings = loadSettings(store);
  assert.deepEqual(settings, {
    mode: 'rest', size: 84, touches: 21, activity: 50, paused: false, quiet: false, reduced: false
  });
  saveSettings(store, {...settings, size: 100, activity: -1, paused: true});
  assert.deepEqual(loadSettings(store), {...settings, activity: 0, paused: true});
  assert.equal(loadSettings({getItem() { throw new Error('blocked'); }}).size, 67);
});

test('autonomous behavior, touch and quiet mode', () => {
  const behavior = createBehavior(() => 0);
  const options = {mode: 'auto', activity: 50};
  behavior.reset(0, 50);
  assert.equal(behavior.next(0, options).state, 'idle');
  assert.equal(behavior.next(6500, options).state, 'walk');
  behavior.pet(6600);
  assert.equal(behavior.next(7100, options).state, 'interact');
  assert.equal(behavior.next(7600, options).state, 'walk');
  assert.equal(behavior.next(10000, options).state, 'rest');
  assert.equal(behavior.next(17500, options).state, 'sleep');
  assert.equal(behavior.next(32500, options).state, 'wake');
  assert.equal(behavior.next(33100, options).state, 'idle');
  assert.equal(behavior.next(40000, {...options, quiet: true}).state, 'rest');
  assert.equal(behavior.next(40001, {...options, mode: 'walk'}).state, 'walk');
});

test('manifest, icon dimensions, and all 28 referenced frames', async () => {
  const base = new URL('https://example.com/pettwin-pwa/manifest.webmanifest');
  const manifest = JSON.parse(await readFile('manifest.webmanifest', 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(new URL(manifest.start_url, base).href, 'https://example.com/pettwin-pwa/index.html');
  assert.equal(new URL(manifest.id, base).href, new URL(manifest.start_url, base).href);
  assert.equal(new URL(manifest.scope, base).href, 'https://example.com/pettwin-pwa/');
  for (const icon of [...manifest.icons, {src: './apple-touch-icon.png', sizes: '180x180'}]) {
    const file = await readFile(icon.src);
    assert.equal(file.toString('ascii', 12, 16), 'IHDR');
    assert.equal(file.readUInt32BE(16) + 'x' + file.readUInt32BE(20), icon.sizes);
  }
  const pet = JSON.parse(await readFile('assets/bichon/pet.json', 'utf8'));
  const frames = pet.assetManifest.frames;
  const directory = await readdir('assets/bichon');
  assert.equal(Object.keys(frames).length, 28);
  assert.deepEqual(Object.values(frames).sort(), directory.filter(name => name.endsWith('.webp')).sort());
  for (const keys of Object.values(pet.assetManifest.animations)) {
    for (const key of keys) assert.ok(Object.hasOwn(frames, key), key);
  }
});

