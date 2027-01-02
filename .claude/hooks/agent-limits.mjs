// The limits of an implementer agent. Use it in two ways:
//   as a hook (.claude/agents/flow-implementer.md)   tells the agent once when it reaches a limit
//   node agent-limits.mjs <agent id>...              prints the progress of agents for a tick
// The input of both is the log that Claude Code writes for each agent: one JSON object per line.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Output tokens, minutes, and runs of one command. `maxTurns` is in flow-implementer.md. */
export const LIMITS = { first: 80_000, second: 200_000, quietMinutes: 20, repeats: 3 };

const parseLine = (line) => {
  try {
    return [JSON.parse(line)].filter((entry) => entry && typeof entry === 'object');
  } catch {
    return []; // The format belongs to Claude Code. The other lines still count.
  }
};

/** The entries of a log after `offset`, and the offset for the next call. */
export function readLog(path, offset = 0) {
  const file = fs.openSync(path, 'r');
  try {
    const bytes = Buffer.alloc(Math.max(0, fs.fstatSync(file).size - offset)),
      length = fs.readSync(file, bytes, 0, bytes.length, offset),
      // Claude Code can still write the last line.
      end = bytes.subarray(0, length).lastIndexOf('\n') + 1;
    return {
      entries: bytes.toString('utf8', 0, end).split('\n').flatMap(parseLine),
      offset: offset + end,
    };
  } finally {
    fs.closeSync(file);
  }
}

/** Adds the output tokens of each message to `messages`. A message has one line for each part. */
export function countTokens(entries, messages = {}) {
  for (const { message } of entries)
    if (message?.id && message.usage) messages[message.id] = message.usage.output_tokens ?? 0;
  return messages;
}
const total = (messages) => Object.values(messages).reduce((sum, tokens) => sum + tokens, 0);

const reached = (tokens) => [LIMITS.first, LIMITS.second].filter((limit) => tokens >= limit).length;
const advice = [
  '',
  'This is the first limit. Do "At the first limit" in your instructions now, then continue.',
  'This is the second limit. Stop the work now. Do "Stop" in your instructions.',
];

/** The text for the agent after a tool call, or undefined. `folder` keeps the count between calls. */
export function limitMessage({ transcript_path: session, agent_id: id }, folder = tmpdir()) {
  if (!session || !id) return;
  const log = join(session.replace(/\.jsonl$/, ''), 'subagents', `agent-${basename(id)}.jsonl`),
    memory = join(folder, `fpv-dropship-agent-${basename(id)}.json`),
    old = fs.existsSync(memory) ? parseLine(fs.readFileSync(memory, 'utf8'))[0] : undefined,
    { entries, offset } = readLog(log, old?.offset),
    messages = countTokens(entries, old?.messages),
    tokens = total(messages),
    told = reached(tokens);
  fs.writeFileSync(memory, JSON.stringify({ offset, messages, told }));
  if (told > (old?.told ?? 0))
    return `You used ${tokens.toLocaleString('en')} output tokens. ${advice[told]}`;
}

const git = (folder, ...args) => {
  const { status, stdout } = spawnSync('git', ['--no-optional-locks', '-C', folder, ...args], {
    encoding: 'utf8',
  });
  return status === 0 ? stdout : '';
};

/** The last commit, the number of changed files, and the time of the last change in ms. */
function workIn(folder) {
  // Git reads an empty folder name as the current folder.
  const head = folder && git(folder, 'log', '-1', '--format=%h %ct'),
    [commit, seconds] = head.trim().split(' ');
  if (!commit) return { commit: 'no worktree', files: 0, changed: 0 };
  const root = git(folder, 'rev-parse', '--show-toplevel').trim(),
    files = git(folder, 'status', '--porcelain', '-z', '-uall', '--no-renames')
      .split('\0')
      .filter(Boolean),
    times = files.map(
      (line) => fs.statSync(join(root, line.slice(3)), { throwIfNoEntry: false })?.mtimeMs ?? 0,
    );
  return { commit, files: files.length, changed: Math.max(seconds * 1000, ...times) };
}

/** The highest number of runs of one shell command after the time `since`. */
function repeatsIn(entries, since) {
  const runs = new Map();
  for (const { message, timestamp } of entries) {
    if (!Array.isArray(message?.content) || Date.parse(timestamp) <= since) continue;
    for (const { name, input } of message.content)
      if (name === 'Bash') runs.set(input?.command, (runs.get(input?.command) ?? 0) + 1);
  }
  return Math.max(0, ...runs.values());
}

/** One line for a tick: the use of an agent, its work, and what the organizer must look at. */
export function progress(entries, now = Date.now(), work = workIn) {
  const messages = countTokens(entries),
    tokens = total(messages),
    times = entries.map(({ timestamp }) => Date.parse(timestamp)).filter(Number.isFinite),
    minutes = (time) => Math.round((now - time) / 60_000),
    start = Date.parse(entries.find(({ message }) => message?.usage)?.timestamp),
    quiet = minutes(times.at(-1)),
    { commit, files, changed } = work(entries.findLast(({ cwd }) => cwd)?.cwd ?? ''),
    repeats = repeatsIn(entries, changed),
    look = [
      ['', 'over the first limit', 'over the second limit'][reached(tokens)],
      quiet >= LIMITS.quietMinutes && 'no activity',
      repeats >= LIMITS.repeats && `same command ${repeats} times without a change`,
    ].filter(Boolean);
  return [
    `${minutes(start)} min, ${tokens.toLocaleString('en')} tokens, ${Object.keys(messages).length} turns`,
    `last activity ${quiet} min ago`,
    `commit ${commit}, ${files} changed files, last change ${changed ? `${minutes(changed)} min ago` : 'unknown'}`,
    look.length ? `LOOK: ${look.join(', ')}` : 'ok',
  ].join(' | ');
}

function printProgress(ids) {
  const projects = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
  for (const id of ids) {
    const [log] = fs.globSync(`*/*/subagents/agent-${basename(id)}.jsonl`, { cwd: projects });
    console.log(`${id}: ${log ? progress(readLog(join(projects, log)).entries) : 'no log'}`);
  }
}

function runHook() {
  try {
    const input = JSON.parse(fs.readFileSync(0, 'utf8')),
      additionalContext = limitMessage(input);
    if (additionalContext)
      console.log(
        JSON.stringify({
          hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext },
        }),
      );
  } catch {
    // Without a log there is no count. The agent must still be able to work, and the tick sees it.
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  if (process.argv.length > 2) printProgress(process.argv.slice(2));
  else runHook();
}
