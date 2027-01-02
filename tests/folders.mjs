import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// A small game in the target folders. Two levels have files with the same name,
// and both use the same shared file.
const level = (name, height) => ({
  [`dist/missions/${name}/rules.mjs`]: `import { ground } from '../../shared/ground.mjs';
import { text as own } from './texts.mjs';
export const rules = own + ' ' + ground(${height});
`,
  [`dist/missions/${name}/texts.mjs`]: `export const text = '${name}';\n`,
});
const modules = {
  'dist/app.mjs': `import { levels } from './missions/index.mjs';
document.title = levels.join(', ');
`,
  'dist/missions/index.mjs': `import { rules as port } from './port/rules.mjs';
import { rules as valley } from './valley/rules.mjs';
export const levels = [port, valley];
`,
  'dist/shared/ground.mjs': `export function ground(height) {
  return height + ' m';
}
`,
  ...level('port', 26),
  ...level('valley', 10),
};
export const expectedTitle = 'port 26 m, valley 10 m';

/** Builds the small game with the real scripts in a temporary folder, and returns that folder. */
export function gameInFolders() {
  const folder = mkdtempSync(join(tmpdir(), 'dropship-folders-')),
    source = fileURLToPath(new URL('../', import.meta.url));
  cpSync(join(source, 'scripts'), join(folder, 'scripts'), { recursive: true });
  cpSync(join(source, 'dist'), join(folder, 'dist'), {
    recursive: true,
    filter: (path) => !path.endsWith('.mjs'),
  });
  for (const [path, content] of Object.entries(modules)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  execFileSync(process.execPath, [join(folder, 'scripts/version.mjs')]);
  return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}
