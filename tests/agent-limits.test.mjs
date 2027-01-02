import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMITS, limitMessage, progress, readLog } from '../.claude/hooks/agent-limits.mjs';

const script = fileURLToPath(new URL('../.claude/hooks/agent-limits.mjs', import.meta.url)),
  start = Date.parse('2027-01-01T10:00:00Z'),
  at = (minute) => start + minute * 60_000;

// The same form as a line in a real log.
const entry = (id, tokens, { minute = 0, command } = {}) => ({
  type: 'assistant',
  timestamp: new Date(at(minute)).toISOString(),
  cwd: '/work',
  message: {
    id,
    usage: { output_tokens: tokens },
    content: [command ? { type: 'tool_use', name: 'Bash', input: { command } } : { type: 'text' }],
  },
});

/** A folder with the log of one agent, as Claude Code makes it. */
function newLog(t) {
  const folder = mkdtempSync(join(tmpdir(), 'agent-limits-'));
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(join(folder, 'session/subagents'), { recursive: true });
  const log = join(folder, 'session/subagents/agent-a1.jsonl'),
    input = {
      transcript_path: join(folder, 'session.jsonl'),
      agent_id: 'a1',
      hook_event_name: 'PostToolBatch',
    };
  writeFileSync(log, '');
  return {
    folder,
    log,
    input,
    add: (...entries) => appendFileSync(log, entries.map((e) => JSON.stringify(e) + '\n').join('')),
    message: () => limitMessage(input, folder),
  };
}

test('the agent gets one message at each limit and none before', (t) => {
  const { add, message } = newLog(t);
  add(entry('m1', LIMITS.first - 1));
  assert.equal(message(), undefined);
  add(entry('m2', 1));
  assert.match(message(), /80,000 output tokens.*first limit/);
  add(entry('m3', 1));
  assert.equal(message(), undefined);
  add(entry('m4', LIMITS.second));
  assert.match(message(), /second limit. Stop/);
  assert.equal(message(), undefined);
});

test('each message counts once, also if its lines come in two calls', (t) => {
  const { add, message } = newLog(t);
  add(entry('m1', LIMITS.first / 2), entry('m1', LIMITS.first / 2));
  assert.equal(message(), undefined);
  add(entry('m1', LIMITS.first / 2));
  assert.equal(message(), undefined);
});

test('a broken line does not count, and an incomplete last line counts later', (t) => {
  const { add, message, log } = newLog(t),
    line = JSON.stringify(entry('m1', LIMITS.first)) + '\n';
  appendFileSync(log, 'not JSON\nnull\n{"message":"text"}\n' + line.slice(0, 50));
  assert.equal(message(), undefined);
  appendFileSync(log, line.slice(50));
  assert.match(message(), /first limit/);
  add(entry('m2', 1));
  assert.equal(message(), undefined);
});

test('the hook gives the message to Claude Code, and never fails', (t) => {
  const { add, folder, input } = newLog(t),
    run = (text) =>
      spawnSync(process.execPath, [script], {
        input: text,
        encoding: 'utf8',
        env: { PATH: process.env.PATH, TMPDIR: folder, TEMP: folder },
      });
  add(entry('m1', LIMITS.first));
  const { hookSpecificOutput } = JSON.parse(run(JSON.stringify(input)).stdout);
  assert.equal(hookSpecificOutput.hookEventName, 'PostToolBatch');
  assert.match(hookSpecificOutput.additionalContext, /first limit/);
  for (const text of [
    JSON.stringify({ ...input, agent_id: 'missing' }),
    JSON.stringify({ ...input, agent_id: undefined }), // the main session
    'not JSON',
    '',
  ]) {
    const { status, stdout } = run(text);
    assert.deepEqual([status, stdout], [0, ''], text);
  }
});

test('a tick sees the use of an agent and its last change', (t) => {
  const { add, log } = newLog(t);
  add(entry('m1', 1000, { minute: 0 }), entry('m2', 500, { minute: 30 }));
  const work = () => ({ commit: 'abc1234', files: 2, changed: at(25) });
  assert.equal(
    progress(readLog(log).entries, at(35), work),
    '35 min, 1,500 tokens, 2 turns | last activity 5 min ago | ' +
      'commit abc1234, 2 changed files, last change 10 min ago | ok',
  );
});

test('a tick must look at an agent that hangs, repeats a command or is over a limit', () => {
  const look = (entries, { now = 10, changed = 0 } = {}) =>
      progress(entries, at(now), () => ({ commit: 'abc1234', files: 0, changed: at(changed) }))
        .split(' | ')
        .at(-1),
    runs = (count) =>
      Array.from({ length: count }, (_, i) =>
        entry(`m${i}`, 1, { minute: i + 1, command: 'npm test' }),
      );
  assert.equal(look([entry('m1', 1)], { now: LIMITS.quietMinutes - 1 }), 'ok');
  assert.equal(look([entry('m1', 1)], { now: LIMITS.quietMinutes }), 'LOOK: no activity');
  assert.equal(look(runs(LIMITS.repeats - 1)), 'ok');
  assert.equal(look(runs(LIMITS.repeats)), 'LOOK: same command 3 times without a change');
  assert.equal(look(runs(LIMITS.repeats), { changed: 2 }), 'ok');
  assert.equal(look([entry('m1', LIMITS.first)]), 'LOOK: over the first limit');
  assert.equal(look([entry('m1', LIMITS.second)]), 'LOOK: over the second limit');
});

test('the agent file starts the hook and has a maximum number of turns', () => {
  const agent = readFileSync(
    new URL('../.claude/agents/flow-implementer.md', import.meta.url),
    'utf8',
  );
  assert.match(agent, /^maxTurns: \d+$/m);
  assert.match(agent, /PostToolBatch:[\s\S]*\.claude\/hooks\/agent-limits\.mjs/);
});
