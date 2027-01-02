// Builds the page that the service worker shows when there is no connection.
// It is one document, so the browser cannot mix files from two versions.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
const root = new URL('../dist/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

// This project uses acyclic named imports and immutable exports. Keep each
// module's private declarations in its own closure and evaluate it once.
// The key of a module is its path in dist/, so two folders can have files with the same name.
function bundle() {
  const units = new Map(),
    used = new Map(),
    visiting = new Set();
  function visit(file) {
    if (units.has(file)) return;
    if (visiting.has(file)) throw Error('Circular import in ' + file);
    visiting.add(file);
    const body = read(file)
      .replace(/^import \{([\w,\s]+)\} from '(\.\.?\/[\w./-]+\.mjs)';$/gm, (_, bindings, path) => {
        const name = posix.join(posix.dirname(file), path);
        if (!used.has(name)) used.set(name, new Set());
        for (const binding of bindings.split(',').filter((b) => b.trim()))
          used.get(name).add(binding.trim().split(/\s+as\s+/)[0]);
        visit(name);
        return 'const {' + bindings.replace(/\s+as\s+/g, ':') + '}=modules["' + name + '"];';
      })
      .replace(/^export (?=const |function )/gm, '');
    if (/^\s*(import|export)\b/m.test(body)) throw Error('Unsupported module syntax in ' + file);
    units.set(file, body);
    visiting.delete(file);
  }
  visit('app.mjs');
  const code = ['(()=>{', '"use strict";', 'const modules={};'];
  for (const [name, body] of units) {
    const names = [...(used.get(name) ?? [])];
    code.push('modules["' + name + '"]=(()=>{', body, 'return {' + names.join(',') + '};', '})();');
  }
  code.push('})();');
  return code.join('\n').replace(/<\/script/gi, '<\\/script');
}

export function portableHTML() {
  const result = read('index.html')
    .replace(/ *<!-- Website only[\s\S]*?<!-- End of website only -->\n/g, '')
    .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n/g, '')
    .replace(
      /href="mark\.svg[^"]*"/,
      () =>
        'href="data:image/svg+xml;base64,' + Buffer.from(read('mark.svg')).toString('base64') + '"',
    )
    .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + read('style.css') + '</style>')
    .replace(
      /<div id="offline">[\s\S]*?<\/div>/,
      '<div id="offline"><h2>Offline play</h2><p id="offlineStatus" data-ready>All missions and practice flights are available offline.</p></div>',
    )
    .replace(/<script defer src="install\.js[^"]*"><\/script>\n/, '')
    .replace(
      /<script type="module"[^>]*><\/script>/,
      () => '<script>\n' + bundle() + '\n</script>',
    );
  if (
    /<script[^>]+src=|<link rel="(?:stylesheet|manifest|apple-touch-icon)"/.test(result) ||
    !result.includes('<script>')
  )
    throw Error('Unbundled game asset');
  return result;
}
