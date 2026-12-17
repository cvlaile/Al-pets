import {test, expect} from '@playwright/test';

test('two-touch zoom and paused render and heap smoke check', async ({page, browserName}, info) => {
  test.skip(browserName !== 'chromium', 'Touch injection and heap metrics use Chromium CDP.');
  await page.goto('./');
  const cdp = await page.context().newCDPSession(page);
  const pet = page.locator('#pet');
  const before = await pet.boundingBox();
  const x = Math.round(before.x + before.width / 2);
  const y = Math.round(before.y + before.height / 2);
  const touch = (type, half) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: half ? [{x: x - half, y, id: 1}, {x: x + half, y, id: 2}] : []
  });
  await touch('touchStart', 24);
  await touch('touchMove', 34);
  await touch('touchMove', 52);
  await touch('touchEnd');
  await expect(page.locator('#size')).toHaveValue('84');
  await expect(page.locator('#petcount')).toHaveText('已抚摸 0 次');
  expect((await pet.boundingBox()).width).toBeGreaterThan(before.width + 10);

  await cdp.send('Performance.enable');
  const sample = async () => Object.fromEntries((await cdp.send('Performance.getMetrics'))
    .metrics.map(({name, value}) => [name, value]));
  await page.locator('[data-mode=walk]').click();
  await expect(page.locator('#dog')).toHaveAttribute('src', /pet_walk_/);
  await cdp.send('HeapProfiler.collectGarbage');
  const first = await sample();
  await page.waitForTimeout(2400);
  const walking = await sample();
  await page.locator('#pause').click();
  const pausedStart = await sample();
  await page.waitForTimeout(1200);
  const paused = await sample();
  await cdp.send('HeapProfiler.collectGarbage');
  const last = await sample();
  const metrics = {
    walkingScriptMs: (walking.ScriptDuration - first.ScriptDuration) * 1000,
    pausedScriptMs: (paused.ScriptDuration - pausedStart.ScriptDuration) * 1000,
    heapAfterWarmupBytes: first.JSHeapUsedSize,
    heapAfterPauseBytes: last.JSHeapUsedSize,
    nodeDelta: last.Nodes - first.Nodes
  };
  expect(metrics.pausedScriptMs).toBeLessThan(50);
  expect(metrics.heapAfterPauseBytes - metrics.heapAfterWarmupBytes).toBeLessThan(2 * 1024 * 1024);
  await info.attach('chromium-performance', {
    body: JSON.stringify(metrics, null, 2), contentType: 'application/json'
  });
});
