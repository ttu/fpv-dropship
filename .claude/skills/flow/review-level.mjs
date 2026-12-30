// Review levels for agent PRs: the lowest level a PR may get, from the files it
// changes, and the label and comment that show the level on GitHub. The /flow
// organizer and its grading agent run it from the repo root, as a copy taken
// from origin/main (see "Review levels" in SKILL.md), never from a PR's branch.
//
//   node review-level.mjs pending                       open agent PRs whose head commit has no grade yet
//   node review-level.mjs floor <pr>...                 the lowest level for these PRs, and why (changes nothing)
//   node review-level.mjs clear <pr>                    remove a level that belongs to an older commit
//   node review-level.mjs set <pr> <sha>                label a PR whose lowest level is already review:full
//   node review-level.mjs set <pr> <sha> <level> <why>  label it with the grading agent's level and reason
//
// `set` refuses a level below the lowest one, and a commit that is no longer
// the PR's head. It leaves exactly one review:* label and one grading comment,
// which it edits on later grades.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** From the least review to the most. */
export const LEVELS = ['review:none', 'review:quick', 'review:full'];
const [NONE, QUICK, FULL] = LEVELS;

const ADVICE = {
  [NONE]: 'Merge when CI is green.',
  [QUICK]: 'Read the summary and skim the diff.',
  [FULL]: 'Fly the preview and read the diff.',
};

/** The first match decides a file's level. A file that matches nothing gets review:full. */
const RULES = [
  [/(^|\/)(AGENTS|CLAUDE)(\.local)?\.md$|(^|\/)\.claude\//i, FULL, "the agents' own instructions"],
  [
    /^(package\.json|package-lock\.json|\.npmrc|\.prettierrc\.json|\.prettierignore)$/,
    FULL,
    'dependencies or package scripts',
  ],
  [
    /^\.github\/|^scripts\/|^(wrangler\.jsonc|\.node-version)$/,
    FULL,
    'CI, deploy or build scripts',
  ],
  [/\.(png|jpe?g|svg|gif|webp|ico)$/, FULL, 'images'],
  [/\.css$/, FULL, 'styles'],
  [/\.html$/, FULL, 'page markup'],
  [/^dist\/(sw|install)\.js$|^dist\/manifest\.json$/, FULL, 'offline play'],
  // `npm test` fails if this file does not match the game code, and the code has its own rules.
  [/^dist\/offline\.json$/, QUICK, 'the generated offline copy'],
  [/^dist\/\w+\.mjs$/, QUICK, 'game code'],
  [/^(tests|e2e)\/.+\.mjs$/, QUICK, 'existing tests'],
  [/^(README\.md|docs\/.+\.md)$/, NONE, 'docs'],
];

/** Files where `npm run offline` updates the version stamps on every game change. */
const STAMPED = /^dist\/(index\.html|sw\.js)$/;

/** Game code that reads or writes saved data. The keys start with `vector.`. */
const STORAGE =
  /^[-+].*(localStorage|storeName|vector\.(flight|completed|best)|\b(read|save|recordKey|lapKey)\()/m;

const withoutStamps = (line) =>
  line.replace(/\?v=[0-9a-f]{12}\b/g, '?v=').replace(/(const revision ?= ?')[0-9a-f]{12}'/, "$1'");

/** True when a patch changes only the version stamps that `npm run offline` writes. A moved line counts as a change. */
function onlyStamps(patch) {
  let removed = [];
  let added = [];
  const same = () =>
    removed.length === added.length && removed.every((line, i) => line === added[i]);
  // The empty line at the end closes the last block.
  for (const line of [...patch.split('\n'), '']) {
    const text = withoutStamps(line.slice(1));
    if (line.startsWith('+')) added.push(text);
    else if (line.startsWith('-') && added.length === 0) removed.push(text);
    else {
      if (!same()) return false;
      removed = line.startsWith('-') ? [text] : [];
      added = [];
    }
  }
  return true;
}

const higher = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

function ruleFor(path) {
  const rule = RULES.find(([pattern]) => pattern.test(path));
  return rule ? { level: rule[1], what: rule[2] } : { level: FULL, what: 'a file with no rule' };
}

/** @param {ChangedFile} file */
function fileLevel(file) {
  const rule = ruleFor(file.filename);
  if (rule.what === 'existing tests') {
    if (file.status === 'removed' || file.status === 'renamed')
      return { level: FULL, what: 'removed or renamed tests' };
    return file.status === 'added' ? { level: NONE, what: 'added tests' } : rule;
  }
  if (
    STAMPED.test(file.filename) &&
    file.status === 'modified' &&
    file.patch &&
    onlyStamps(file.patch)
  )
    return { level: QUICK, what: 'version stamps' };
  if (rule.what === 'game code') {
    // GitHub leaves the patch out when it is too large, so what changed is unknown.
    if (file.patch === undefined && file.additions + file.deletions > 0)
      return { level: FULL, what: 'a change too large to check' };
    if (STORAGE.test(file.patch ?? '')) return { level: FULL, what: 'saved data' };
  }
  return rule;
}

/**
 * @typedef {{ filename: string, status: string, additions: number, deletions: number, previous_filename?: string, patch?: string }} ChangedFile
 */

/**
 * The lowest level a PR may get, and the kinds of files that decide it.
 * @param {ChangedFile[]} files as GitHub's "list pull request files" returns them
 * @returns {{ level: string, reason: string }}
 */
export function lowestLevel(files) {
  if (files.length === 0) return { level: FULL, reason: 'No changed files found.' };
  const found = files.flatMap((file) => {
    const now = { ...fileLevel(file), path: file.filename };
    // A moved file also counts as what it was before.
    return file.previous_filename
      ? [now, { ...ruleFor(file.previous_filename), path: file.previous_filename }]
      : [now];
  });
  const level = found.reduce((top, { level: next }) => higher(top, next), NONE);
  const kinds = new Map();
  for (const { level: own, what, path } of found)
    if (own === level && !kinds.has(what)) kinds.set(what, path);
  return {
    level,
    reason: `Changes ${[...kinds].map(([what, path]) => `${what} (\`${path}\`)`).join(', ')}.`,
  };
}

/** The repo is public. A grading comment from a stranger does not count. */
const trusted = (association) => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(association);

const GRADE = /^<!-- flow-agent -->\r?\n<!-- flow-review sha=([0-9a-f]{40}) level=(review:\w+) -->/;

/**
 * The commit and level a grading comment is for, or null for any other comment.
 * @param {string} body
 */
export function parseGrade(body) {
  const match = GRADE.exec(body);
  return match ? { sha: match[1], level: match[2] } : null;
}

/**
 * @param {string} sha
 * @param {string} level
 * @param {string} reason
 */
export function gradeComment(sha, level, reason) {
  return [
    '<!-- flow-agent -->',
    `<!-- flow-review sha=${sha} level=${level} -->`,
    `**\`${level}\`**: ${reason.replace(/\s+/g, ' ').trim()}`,
    '',
    `${ADVICE[level]} At any level, it isn't ready to merge while CI is red, it is a draft or a question is open. Graded at ${sha.slice(0, 7)}.`,
  ].join('\n');
}

function gh(args, input) {
  return execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
}

const api = (path, ...args) => JSON.parse(gh(['api', `repos/{owner}/{repo}/${path}`, ...args]));
/** Every page of a list. */
const list = (path) => api(`${path}?per_page=100`, '--paginate', '--slurp').flat();

function lowestFor(pr) {
  const files = list(`pulls/${pr.number}/files`);
  // GitHub lists at most 3,000 files.
  if (files.length !== pr.changed_files)
    return { level: FULL, reason: 'GitHub did not list every changed file.' };
  return lowestLevel(files);
}

/**
 * True for a PR from an agent/* branch of this repository, never from a fork.
 * @param {object} pr as GitHub's "get a pull request" returns it
 */
export function isAgentPr({ head, base }) {
  return head.ref.startsWith('agent/') && head.repo?.full_name === base.repo.full_name;
}

function pending() {
  const fields = 'number,headRefName,headRefOid,isCrossRepository,comments';
  const open = JSON.parse(
    gh(['pr', 'list', '--state', 'open', '--limit', '100', '--json', fields]),
  );
  for (const { number, headRefName, headRefOid, isCrossRepository, comments } of open) {
    // Anyone can name a branch agent/* in a fork.
    if (isCrossRepository !== false || !headRefName.startsWith('agent/')) continue;
    if (
      comments.some(
        ({ body, authorAssociation }) =>
          trusted(authorAssociation) && parseGrade(body)?.sha === headRefOid,
      )
    )
      continue;
    const { level, reason } = lowestFor(api(`pulls/${number}`));
    console.log(`#${number} ${headRefOid} lowest ${level}: ${reason}`);
  }
}

/** Leaves `level` as the PR's only review label, or none when `level` is null. */
function relabel(pr, level) {
  const current = pr.labels.map(({ name }) => name).filter((name) => LEVELS.includes(name));
  const args = current.filter((name) => name !== level).flatMap((name) => ['--remove-label', name]);
  if (level && !current.includes(level)) args.push('--add-label', level);
  if (args.length) gh(['pr', 'edit', String(pr.number), ...args]);
}

function set(number, sha, level, reason) {
  const pr = api(`pulls/${number}`);
  if (!isAgentPr(pr)) throw new Error(`#${number} is not an agent PR from this repository.`);
  if (pr.state !== 'open') throw new Error(`#${number} is not open.`);
  if (pr.head.sha !== sha)
    throw new Error(
      `#${number} is now at ${pr.head.sha}, not ${sha}. Nothing changed; grade the new commit.`,
    );
  const lowest = lowestFor(pr);
  if (level === undefined) {
    if (lowest.level !== FULL)
      throw new Error(
        `#${number} starts at ${lowest.level}, so the grading agent has to read it first.`,
      );
    ({ level, reason } = lowest);
  }
  if (!LEVELS.includes(level) || !reason?.trim())
    throw new Error(`Give a level (${LEVELS.join(', ')}) and a one-line reason.`);
  if (higher(level, lowest.level) !== level)
    throw new Error(`#${number} can't go below ${lowest.level}: ${lowest.reason}`);

  relabel(pr, level);
  // The comment goes last: it is what marks the commit as graded.
  const old = list(`issues/${number}/comments`).findLast(
    ({ body, author_association }) => trusted(author_association) && parseGrade(body),
  );
  const [method, path] = old
    ? ['PATCH', `issues/comments/${old.id}`]
    : ['POST', `issues/${number}/comments`];
  gh(
    ['api', '-X', method, `repos/{owner}/{repo}/${path}`, '--input', '-'],
    JSON.stringify({ body: gradeComment(sha, level, reason) }),
  );
  console.log(`#${number} ${level}: ${reason}`);
}

function main([command, ...args]) {
  if (command === 'pending' && args.length === 0) return pending();
  if (command === 'floor' && args.length > 0) {
    for (const number of args) {
      const { level, reason } = lowestFor(api(`pulls/${number}`));
      console.log(`#${number} ${level}: ${reason}`);
    }
    return;
  }
  if (command === 'clear' && args.length === 1) return relabel(api(`pulls/${args[0]}`), null);
  if (command === 'set' && (args.length === 2 || args.length === 4)) return set(...args);
  throw new Error(
    'usage: review-level.mjs pending | floor <pr>... | clear <pr> | set <pr> <sha> [<level> <reason>]',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
