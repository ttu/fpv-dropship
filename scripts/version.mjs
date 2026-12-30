// Run after a game or CSS change. Match all modules, offline assets and
// the worker version. Exclude generated fields so repeated runs are stable.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { portableHTML } from './portable.mjs';
const root = new URL('../dist/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');
const write = (name, value) => writeFileSync(new URL(name, root), value);
const modules = readdirSync(root)
  .filter((name) => name.endsWith('.mjs'))
  .sort();
const worker = read('sw.js').replace(/const revision = '\w+';/, "const revision = 'dev';");
const template = read('index.html')
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n/, '')
  .replace(/(style\.css|install\.js|app\.mjs)(\?v=\w+)?"/g, '$1"');
const hash = createHash('sha256')
  .update(template)
  .update(worker)
  .update(readFileSync(new URL('./portable.mjs', import.meta.url)));
for (const name of [
  ...modules,
  'style.css',
  'install.js',
  'mark.svg',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
]) {
  hash.update(name).update(readFileSync(new URL(name, root)));
}
const key = hash.digest('hex').slice(0, 12);
const imports = Object.fromEntries(
  modules.filter((m) => m !== 'app.mjs').map((m) => ['./' + m, './' + m + '?v=' + key]),
);
const map = '<script type="importmap">\n' + JSON.stringify({ imports }, null, 2) + '\n</script>';
write(
  'index.html',
  template
    .replace(/(style\.css|install\.js|app\.mjs)"/g, '$1?v=' + key + '"')
    .replace('<script type="module"', map + '\n<script type="module"'),
);
write('sw.js', worker.replace("const revision = 'dev';", "const revision = '" + key + "';"));
write('offline.json', JSON.stringify({ revision: key, html: portableHTML() }) + '\n');
