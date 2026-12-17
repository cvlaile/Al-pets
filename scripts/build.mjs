import {cp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const metadata = JSON.parse(await readFile('package.json', 'utf8'));
const dirs = ['styles', 'src', 'assets'];
const root = ['index.html', 'photo.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const files = root.slice();
for (const dir of dirs) {
  for (const file of await readdir(dir, {recursive: true, withFileTypes: true})) {
    if (file.isFile()) files.push((file.parentPath + '/' + file.name).replaceAll('\\', '/'));
  }
}
files.sort();
const worker = await readFile('sw.js', 'utf8');
const hash = createHash('sha256').update(worker).update(metadata.version);
await mkdir('dist', {recursive: true});
for (const file of files) {
  const bytes = await readFile(file);
  hash.update(file + '\0').update(bytes);
  if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', file]);
}
const revision = hash.digest('hex').slice(0, 16);
for (const dir of dirs) await cp(dir, 'dist/' + dir, {recursive: true});
for (const file of root) await cp(file, 'dist/' + file);
const html = await readFile('index.html', 'utf8');
await writeFile('dist/index.html', html.replace('</head>',
  '  <meta name="pettwin-release" content="' + metadata.version + '">\n</head>'));
await writeFile('dist/sw.js', worker.replace('__REVISION__', revision)
  .replace('/* __CORE__ */ []', JSON.stringify(files)));
await writeFile('dist/.nojekyll', '');
execFileSync(process.execPath, ['--check', 'dist/sw.js']);
console.log('PetTwin v' + metadata.version + ' / ' + revision + ' / ' + files.length + ' cached files');

