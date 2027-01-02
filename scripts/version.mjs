// Makes the files that players get: a copy of dist/ in build/, with version stamps
// and the offline copy of the game. Cloudflare runs this file before each deploy.
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { portableHTML } from './portable.mjs';
const root = new URL('../dist/', import.meta.url);
const output = new URL('../build/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

/** The path of each file in a folder and its subfolders, with `/` between the names. */
export const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(fileURLToPath(folder), join(entry.parentPath, entry.name)))
    .map((path) => path.replaceAll(sep, '/'))
    .sort();

/** The content of each file that is different from dist/ or not in it, by path. */
export function generatedFiles() {
  const modules = filesIn(root).filter((name) => name.endsWith('.mjs'));
  const worker = read('sw.js');
  const template = read('index.html');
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
  return {
    'index.html': template
      .replace(/(style\.css|install\.js|app\.mjs)"/g, '$1?v=' + key + '"')
      .replace('<script type="module"', map + '\n<script type="module"'),
    'sw.js': worker.replace("const revision = 'dev';", "const revision = '" + key + "';"),
    'offline.json': JSON.stringify({ revision: key, html: portableHTML() }) + '\n',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const files = generatedFiles();
  rmSync(output, { recursive: true, force: true });
  cpSync(root, output, { recursive: true });
  for (const [name, content] of Object.entries(files))
    writeFileSync(new URL(name, output), content);
}
