import { mkdir, readFile, writeFile } from 'node:fs/promises';
const file = name => new URL(name, import.meta.url);
let html = await readFile(file('../src/index.html'), 'utf8');
for (const [slot, path] of [['STYLE','style.css'],['CORE','core.js'],['APP','app.js']]) {
  const content = await readFile(file('../src/' + path), 'utf8');
  html = html.replace('/*' + slot + '*/', () => content.trimEnd());
}
await mkdir(file('../dist/'), {recursive: true});
await writeFile(file('../dist/Tileweld.html'), html);
console.log('Built dist/Tileweld.html');
