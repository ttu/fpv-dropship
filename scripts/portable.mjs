// The same document serves offline navigations and the downloadable game.
// Local HTML readers may run scripts without supporting module loaders.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const root = new URL('../dist/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

// This project uses acyclic named imports and immutable exports. Keep each
// module's private declarations in its own closure and evaluate it once.
function bundle() {
  const units = new Map(),
    used = new Map(),
    visiting = new Set();
  function visit(file) {
    if (units.has(file)) return;
    if (visiting.has(file)) throw Error('Circular import in ' + file);
    visiting.add(file);
    const body = read(file)
      .replace(/^import \{([\w,\s]+)\} from '(\.\/\w+\.mjs)';$/gm, (_, bindings, path) => {
        const name = path.slice(2);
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
  code.push('document.getElementById("openHelp").remove();', '})();');
  return code.join('\n').replace(/<\/script/gi, '<\\/script');
}

// Show real instructions by default, even when a preview strips scripts.
// Preserve the deck's dimensions so canvas and touch controls initialize.
const help = `<aside id="openHelp">
 <article>
  <b>FPV DROPSHIP</b>
  <h1>Open the game to fly</h1>
  <p>This preview hasn’t started the game. The controls need JavaScript.</p>
  <p><strong>On iPhone or iPad</strong><br>Choose Share → Save to Files → On My iPhone or iPad. Import the file into a JavaScript-enabled HTML viewer such as Sitecase.</p>
  <p><strong>On a computer</strong><br>Save this file and open it in a browser.</p>
 </article>
</aside>`;
const helpStyle = `#openHelp~main{visibility:hidden}
#openHelp{position:fixed;inset:0;display:grid;overflow:auto;padding:24px;color:#d9ecf4;background:#060f18;line-height:1.55}
#openHelp article{margin:auto;max-width:28rem;border-top:2px solid #78f7c7;padding:20px 0}
#openHelp b{font:bold 1rem var(--mono);letter-spacing:.13em;color:#78f7c7}
#openHelp h1{font-size:1.5rem;line-height:1.2}
#openHelp strong{color:#92d8ee}`;

export function portableHTML() {
  const result = read('index.html')
    .replace(/ *<!-- Website only[\s\S]*?<!-- End of website only -->\n/g, '')
    .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n/g, '')
    .replace(
      /href="mark\.svg[^"]*"/,
      () =>
        'href="data:image/svg+xml;base64,' + Buffer.from(read('mark.svg')).toString('base64') + '"',
    )
    .replace(
      /<link rel="stylesheet"[^>]+>/,
      () => '<style>' + read('style.css') + '</style>\n<style>' + helpStyle + '</style>',
    )
    .replace('<body>', '<body>\n' + help)
    .replace(
      /<div id="offline">[\s\S]*?<\/div>/,
      '<div id="offline"><h2>Offline play</h2><p id="offlineStatus" data-ready>All missions and practice flights are available offline.</p></div>',
    )
    .replace(/<script defer src="install\.js[^"]*"><\/script>\n/, '')
    .replace(
      /<script type="importmap">[\s\S]*?<\/script>\s*<script type="module"[^>]*><\/script>/,
      () => '<script>\n' + bundle() + '\n</script>',
    );
  if (
    /<script[^>]+src=|<link rel="(?:stylesheet|manifest|apple-touch-icon)"/.test(result) ||
    !result.includes('<script>')
  )
    throw Error('Unbundled game asset');
  return result;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  writeFileSync(process.argv[2] ?? 'fpv-dropship-offline.html', portableHTML());
}
