import {mkdir, copyFile, readFile} from 'node:fs/promises';

const source = new URL('../assets/bichon/', import.meta.url);
const target = new URL('../ios/Generated/Resources/', import.meta.url);
const profile = JSON.parse(await readFile(new URL('pet.json', source), 'utf8'));
const files = ['pet.json', ...new Set(Object.values(profile.assetManifest.frames))];
await mkdir(target, {recursive: true});
for (const name of files) {
  if (!/^[\w-]+\.(webp|json)$/.test(name)) throw new Error('Invalid bundled asset name: ' + name);
  await copyFile(new URL(name, source), new URL(name, target));
}
console.log('Prepared ' + files.length + ' shared resources for iOS');
