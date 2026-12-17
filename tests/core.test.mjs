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

test('legacy photo record parsing for IndexedDB migration', async () => {
  const {parseLegacyPhoto, dataURLToBlob} = await import('../src/photo-store.js');
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
  const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
  const record = parseLegacyPhoto(JSON.stringify({
    name: '糖糖', url: jpeg, cutout: png, touches: 3, paused: true,
    framing: {zoom: 999, x: -5, y: 'abc'}, cutoutFraming: {zoom: 150, x: 20, y: 80}
  }));
  assert.equal(record.name, '糖糖');
  assert.equal(record.photo.type, 'image/jpeg');
  assert.equal(record.photo.size, 4);
  assert.equal(record.cutout.type, 'image/png');
  assert.equal(record.touches, 3);
  assert.equal(record.paused, true);
  assert.deepEqual(record.framing, {zoom: 550, x: 0, y: 50});
  assert.deepEqual(record.cutoutFraming, {zoom: 150, x: 20, y: 80});
  assert.equal(parseLegacyPhoto(JSON.stringify({url: 'data:image/png;base64,AAAA'})), null);
  assert.equal(parseLegacyPhoto(JSON.stringify({name: '空'})), null);
  const minimal = parseLegacyPhoto(JSON.stringify({url: jpeg, name: '', touches: -1, paused: 'yes'}));
  assert.equal(minimal.name, '我的照片宠物');
  assert.equal(minimal.cutout, null);
  assert.equal(minimal.touches, 0);
  assert.equal(minimal.paused, false);
  assert.equal(minimal.framing, null);
  assert.throws(() => parseLegacyPhoto('{broken'));
  assert.equal(dataURLToBlob('data:image/jpeg;base64,@@@'), null);
  assert.equal(dataURLToBlob(png, 'image/jpeg'), null);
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

