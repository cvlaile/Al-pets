import {test, expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

test('tap, drag, settings, pause and persistent state', async ({page}) => {
  await page.goto('./');
  const pet = page.locator('#pet');
  await pet.tap();
  await expect(page.locator('#petcount')).toHaveText('已抚摸 1 次');
  await expect(page.locator('#state')).toHaveText('正在被抚摸');
  await page.getByRole('button', {name: '休息', exact: true}).click();
  await expect(page.locator('#dog')).toHaveAttribute('src', /pet_rest\.webp/);
  const box = await pet.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 26, box.y + box.height / 2 - 20, {steps: 4});
  await page.mouse.up();
  expect((await pet.boundingBox()).x).toBeGreaterThan(box.x + 10);
  await expect(page.locator('#petcount')).toHaveText('已抚摸 1 次');
  await page.locator('#size').focus();
  await page.keyboard.press('End');
  await expect(page.locator('#size')).toHaveValue('84');
  await page.locator('summary').click();
  await page.locator('#quiet').check();
  await page.locator('#reduced').check();
  await page.locator('#activity').focus();
  await page.keyboard.press('Home');
  await page.getByRole('button', {name: '暂停', exact: true}).click();
  await expect(page.locator('#state')).toHaveText('已暂停');
  await expect(pet).toHaveAttribute('data-breathe', 'false');
  await page.reload();
  await expect(page.locator('#state')).toHaveText('已暂停');
  await expect(page.locator('#size')).toHaveValue('84');
  await expect(page.locator('#petcount')).toHaveText('已抚摸 1 次');
  await expect(page.locator('[data-mode=rest]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('summary').click();
  await expect(page.locator('#quiet')).toBeChecked();
  await expect(page.locator('#reduced')).toBeChecked();
  await expect(page.locator('#activity')).toHaveValue('0');
  await page.getByRole('button', {name: '继续', exact: true}).click();
  await expect(page.locator('#state')).toHaveText('正在休息');
  await expect(pet).toHaveAttribute('data-breathe', 'false');
});

test('walk, visibility changes and system motion preference', async ({page}) => {
  await page.goto('./');
  await page.getByRole('button', {name: '散步', exact: true}).click();
  const dog = page.locator('#dog');
  await expect(dog).toHaveAttribute('src', /pet_walk_/);
  const pose = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable: true, value: true});
    document.dispatchEvent(new Event('visibilitychange'));
    return document.querySelector('#dog').src;
  });
  await page.waitForTimeout(350);
  await expect(dog).toHaveAttribute('src', pose);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(dog).not.toHaveAttribute('src', pose);
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(dog).toHaveAttribute('src', /pet_idle\.webp/);
  await expect(page.locator('#pet')).toHaveAttribute('data-breathe', 'false');
});

test('all frames decode and are available offline on the project subpath', async ({page, context}) => {
  const foreign = [];
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) foreign.push(request.url());
  });
  await page.goto('./');
  await expect(page.locator('#offline')).toHaveText('离线已就绪');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('./?offline=1');
  await expect(page.locator('#offline')).toHaveText('离线已就绪');
  const frames = await page.evaluate(async () => {
    const url = new URL('./assets/bichon/pet.json', location.href);
    const pet = await (await fetch(url)).json();
    return Promise.all(Object.values(pet.assetManifest.frames).map(src => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve([image.naturalWidth, image.naturalHeight]);
      image.onerror = reject;
      image.src = new URL(src, url).href;
    })));
  });
  expect(frames).toEqual(Array.from({length: 28}, () => [424, 528]));
  await page.getByRole('button', {name: '休息', exact: true}).click();
  await expect(page.locator('#dog')).toHaveAttribute('src', /pet_rest\.webp/);
  expect(foreign).toEqual([]);
  expect(failures).toEqual([]);
});

test('small, large and landscape viewport screenshots', async ({page}, info) => {
  for (const [name, width, height] of [['small', 320, 568], ['large', 430, 932], ['landscape', 844, 390]]) {
    await page.setViewportSize({width, height});
    await page.emulateMedia({colorScheme: name === 'large' ? 'dark' : 'light', reducedMotion: 'reduce'});
    await page.goto('./');
    await expect(page.locator('#dog')).toBeVisible();
    const stage = await page.locator('#stage').boundingBox();
    const pet = await page.locator('#pet').boundingBox();
    expect(pet.x).toBeGreaterThan(stage.x);
    expect(pet.y).toBeGreaterThan(stage.y);
    expect(pet.y + pet.height).toBeLessThan(stage.y + stage.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path: info.outputPath(name + '.png'), fullPage: true});
  }
});

test('a new worker waits, updates on request, and preserves unrelated caches', async ({page}) => {
  let updated = false;
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname.slice('/pet/'.length) || 'index.html';
    try {
      let bytes = await readFile('dist/' + path);
      if (updated && path === 'sw.js') bytes = bytes.toString().replace(/const revision = '[a-f0-9]+'/,
        "const revision = 'test-update'");
      if (updated && path === 'index.html') bytes = bytes.toString().replace('content="0.4.0"', 'content="0.4.0-test"');
      const mime = {js: 'text/javascript', html: 'text/html', css: 'text/css',
        json: 'application/json', webp: 'image/webp', png: 'image/png', webmanifest: 'application/manifest+json'};
      res.writeHead(200, {'Content-Type': mime[path.split('.').at(-1)], 'Cache-Control': 'no-cache'});
      res.end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await page.goto('http://127.0.0.1:' + server.address().port + '/pet/');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.evaluate(() => caches.open('unrelated'));
    updated = true;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    const button = page.getByRole('button', {name: '更新应用'});
    await expect(button).toBeVisible();
    await expect(page.locator('#version')).toHaveText('v0.4.0');
    await button.click();
    await expect(page.locator('#version')).toHaveText('v0.4.0-test');
    const keys = await page.evaluate(() => caches.keys());
    expect(keys).toContain('unrelated');
    expect(keys.filter(key => key.startsWith('pet-twin:'))).toHaveLength(1);
    expect(keys.some(key => key.endsWith(':test-update'))).toBe(true);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('another action pack uses the same renderer and handles missing packs', async ({page}) => {
  await page.route('**/assets/sample-pack/pet.json', route => route.fulfill({json:{
    schemaVersion: 1,
    identity: {id: 'sample', displayName: '测试动作包'},
    assetManifest: {
      frames: {stand:'stand.png', rest:'rest.png', reply:'reply.png'},
      animations: {idle:['stand'], rest:['rest'], interact:['reply']}
    }
  }}));
  for (const name of ['stand', 'rest', 'reply']) {
    await page.route('**/assets/sample-pack/' + name + '.png', route => route.fulfill({
      path: 'icon-192.png', contentType: 'image/png'
    }));
  }
  await page.goto('./?pet=sample-pack');
  await expect(page.locator('#pet-name')).toHaveText('测试动作包');
  await page.getByRole('button', {name: '休息', exact: true}).click();
  await expect(page.locator('#dog')).toHaveAttribute('src', /rest\.png$/);
  await page.locator('#pet').tap();
  await expect(page.locator('#dog')).toHaveAttribute('src', /reply\.png$/);
  await expect(page.locator('#dog')).toHaveAttribute('src', /rest\.png$/);
  await page.goto('./?pet=missing');
  await expect(page.locator('#pack-status')).toContainText('已切回演示比熊');
  await expect(page.locator('#dog')).toHaveAttribute('src', /pet_rest\.webp$/);
});
