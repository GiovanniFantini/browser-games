import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const source = new URL('./', import.meta.url);
const target = new URL('../../ultima-in-vista/', source);
await mkdir(new URL('assets/', target), { recursive: true });

for (const name of ['game.js', 'table.js', 'style.css', 'piccoli.html', 'piccoli.css', 'piccoli.js', 'coppie.js']) {
  await copyFile(new URL(name, source), new URL(name, target));
}
for (const asset of await readdir(new URL('assets/', source))) {
  if (!/\.(jpg|png|woff2)$/.test(asset) && asset !== 'fredoka-OFL.txt') continue;
  await copyFile(new URL('assets/' + asset, source), new URL('assets/' + asset, target));
}

const html = await readFile(new URL('index.html', source), 'utf8');
const publicHtml = html.replace('href="../../collection/"', 'href="../"');
if (html === publicHtml) throw new Error('Collegamento alla raccolta mancante.');
await writeFile(new URL('index.html', target), publicHtml);
console.log('Gioco statico pronto nella cartella ultima-in-vista/.');
