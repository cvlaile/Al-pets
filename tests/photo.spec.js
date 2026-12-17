import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

const photo = name => ({name, mimeType: 'image/png', buffer: readFileSync(name)});

test('photo companion previews, persists, pauses, and deletes locally', async ({page, context}) => {
  await page.goto('./');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.getByRole('link', {name: '用自己的照片创建宠物'}).click();
  await page.locator('#photos').setInputFiles([photo('icon-192.png'), photo('icon-512.png')]);
  await expect(page.locator('#candidate option')).toHaveCount(2);
  await page.locator('#candidate').selectOption('1');
  await page.locator('#nickname').fill('糖糖');
  await page.getByRole('button', {name: '保存并使用'}).click();
  await expect(page.getByRole('heading', {name: '糖糖'})).toBeVisible();
  await page.getByRole('button', {name: '抚摸宠物'}).tap();
  await expect(page.locator('#count')).toHaveText('已抚摸 1 次');
  await page.getByLabel('暂停动画').check();
  await expect(page.locator('#companion')).not.toHaveClass('breathing');
  await page.getByText('编辑构图', {exact: true}).click();
  await page.getByLabel('放大').focus();
  await page.keyboard.press('End');
  await expect(page.getByLabel('放大')).toHaveValue('550');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', {name: '糖糖'})).toBeVisible();
  await expect(page.getByLabel('暂停动画')).toBeChecked();
  await expect(page.locator('#count')).toHaveText('已抚摸 1 次');
  await page.getByText('编辑构图', {exact: true}).click();
  await expect(page.getByLabel('放大')).toHaveValue('550');
  await page.getByRole('button', {name: '恢复原构图'}).click();
  await expect(page.getByLabel('放大')).toHaveValue('100');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: '删除照片宠物'}).click();
  await expect(page.locator('#feedback')).toHaveText('已删除照片宠物。');
  await page.reload();
  await expect(page.locator('#empty')).toBeVisible();
});

test('unreadable photo preserves the saved pet and allows retry', async ({page}) => {
  await page.goto('./photo.html');
  const input = page.locator('#photos');
  await input.setInputFiles(photo('icon-192.png'));
  await expect(page.locator('#feedback')).toHaveText('预览已就绪。');
  await page.getByRole('button', {name: '保存并使用'}).click();
  await expect(page.locator('#feedback')).toHaveText('已保存到当前浏览器。');
  await input.setInputFiles({name:'bad.jpg', mimeType:'image/jpeg', buffer:Buffer.from('invalid')});
  await expect(page.locator('#feedback')).toContainText('无法读取');
  await expect(page.getByRole('button', {name: '抚摸宠物'})).toBeEnabled();
  await input.setInputFiles(photo('icon-512.png'));
  await expect(page.getByRole('button', {name: '保存并使用'})).toBeEnabled();
});


test('transparent cutout preserves the saved photo, name and touch count', async ({page}) => {
  await page.goto('./photo.html');
  await page.locator('#photos').setInputFiles(photo('icon-192.png'));
  await page.locator('#nickname').fill('锅贴');
  await page.getByRole('button', {name: '保存并使用'}).click();
  await page.getByRole('button', {name: '抚摸宠物'}).tap();
  const original = await page.locator('#portrait').getAttribute('src');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 40;
    canvas.getContext('2d').fillRect(10, 10, 20, 20);
    return canvas.toDataURL().split(',')[1];
  });
  await page.getByText('使用去背景形象', {exact:true}).click();
  await page.locator('#cutout-file').setInputFiles({
    name:'pet.png', mimeType:'image/png', buffer:Buffer.from(image, 'base64')
  });
  await expect(page.locator('#portrait')).toHaveAttribute('src', /^data:image\/png/);
  await expect.poll(() => page.locator('#portrait').evaluate(img => img.naturalWidth)).toBe(20);
  await page.reload();
  await expect(page.getByRole('heading', {name:'锅贴'})).toBeVisible();
  await expect(page.locator('#count')).toHaveText('已抚摸 1 次');
  await expect(page.locator('#companion')).toHaveClass(/cutout/);
  await page.getByText('使用去背景形象', {exact:true}).click();
  await page.getByRole('button', {name:'切回原照片'}).click();
  await expect(page.locator('#portrait')).toHaveAttribute('src', original);
});
