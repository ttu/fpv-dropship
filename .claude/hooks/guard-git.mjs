// Claude Code runs this before each Bash command (see .claude/settings.json). Exit code 2 stops the
// command and shows the message to the agent. It stops the Git commands that AGENTS.md forbids.
// It reads the command as a shell does, so text in quotes, such as a commit message, is no command.
// shortcut: it stops mistakes and is no security boundary. It does not see a command in a script, an
// alias or a variable, or in a $(...) that is in double quotes and has more quotes or brackets inside.
// Those need a real shell parser.
import { readFileSync, realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const shell = /^(\S*\/)?(ba|z)?sh\b/;
// A here-document is the input of a command, for example a commit message. A shell runs its input.
const withoutHereDocuments = (text) =>
  text.replace(
    /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n((?:[\s\S]*?\n)??)[ \t]*\2(?=\n|\)|$)/g,
    (_, quote, end, rest, body, offset) => {
      const command = text
          .slice(0, offset)
          .split(/[\n;&|(]/)
          .at(-1)
          .trim(),
        runs = [command, ...rest.split('|').slice(1)].some((part) => shell.test(part.trim()));
      return runs ? `${rest}\n${body}` : rest;
    },
  );

const token =
  /\\\n|[^\S\n]*(?:(&&|\|\||[;&|()\n`]|\$\()|((?:"(?:\\[\s\S]|[^"\\])*"|'[^']*'|\\[\s\S]|[^\s;&|()`"'\\])+))/g;
const unquote = (word) =>
  word.replace(/"((?:\\[\s\S]|[^"\\])*)"|'([^']*)'|\\([\s\S])/g, (_, double, single, escaped) =>
    double === undefined ? (single ?? escaped) : double.replace(/\\(["\\$`])/g, '$1'),
  );

/** The simple commands of a shell text, each as a list of words without quotes. */
export function commandsIn(text) {
  const commands = [[]];
  for (const [, separator, word] of withoutHereDocuments(text).matchAll(token)) {
    if (separator) commands.push([]);
    else if (word) commands.at(-1).push(unquote(word));
  }
  return commands.filter((words) => words.length);
}

// The commands that the shell runs inside a text in double quotes.
const insideQuotes = (text) =>
  [...text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|'[^']*'/g)]
    .filter(([quoted]) => quoted.startsWith('"'))
    .flatMap(([quoted]) => [...quoted.matchAll(/\\[\s\S]|\$\(([^()]*)\)|`([^`\\]*)`/g)])
    .map(([, brackets, backticks]) => brackets ?? backticks ?? '');

// Words that can stand before a command, and commands that run the command in their arguments.
const before = /^(\w+=.*|if|then|elif|else|while|until|do|!|\{)$/s,
  wrapper = /^(command|exec|env|sudo|nohup|nice|time|timeout|xargs)$/,
  runner = /^(git|sh|bash|zsh|eval)$/;
// Git options that have their value in the next word.
const gitValues = ['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path'];
// The same for each subcommand. A single letter also ends a group such as `-am`.
const values = {
  commit: ['-m', '-F', '-C', '-c', '-t', '--message', '--file', '--author', '--date', '--trailer'],
  push: ['-o', '--push-option', '--repo', '--receive-pack'],
  merge: ['-m', '-F', '-s', '-X', '--message', '--file', '--strategy', '--strategy-option'],
  clean: ['-e', '--exclude'],
};

// The options and the other words of a subcommand. `-fd` gives `-f` and `-d`.
function parse(args, withValue = []) {
  const options = new Set(),
    rest = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') return { options, rest: rest.concat(args.slice(i + 1)) };
    if (arg.startsWith('--')) {
      options.add(arg);
      if (withValue.includes(arg)) i++;
    } else if (arg.startsWith('-')) {
      const letters = [...arg.slice(1)].map((letter) => '-' + letter),
        end = letters.findIndex((letter) => withValue.includes(letter));
      for (const letter of end < 0 ? letters : letters.slice(0, end)) options.add(letter);
      if (end >= 0 && end === letters.length - 1) i++;
    } else rest.push(arg);
  }
  return { options, rest };
}

// Git also accepts the start of a long option, such as --har for --hard.
const has = (options, name) =>
  [...options].some((option) => option.length > 3 && name.startsWith(option));

const rules = {
  push({ options, rest }) {
    if (has(options, '--force') || options.has('-f') || rest.some((ref) => ref.startsWith('+')))
      return 'Do not force a push. On your own agent/ branch, use --force-with-lease.';
  },
  reset({ options }) {
    if (has(options, '--hard')) return 'Do not use git reset --hard. It deletes work.';
  },
  clean({ options }) {
    if ((options.has('-f') || has(options, '--force')) && options.has('-d'))
      return 'Do not use git clean -fd. It deletes files that Git does not know.';
  },
};

function gitProblem(words) {
  let i = 0;
  while (words[i]?.startsWith('-')) i += gitValues.includes(words[i]) ? 2 : 1;
  const name = words[i],
    parsed = parse(words.slice(i + 1), values[name]);
  // For `git commit`, -n is the short form of --no-verify.
  if (has(parsed.options, '--no-verify') || (name === 'commit' && parsed.options.has('-n')))
    return 'Do not skip the checks with --no-verify. Fix what they find.';
  return rules[name]?.(parsed);
}

function commandProblem(words) {
  let start = words.findIndex((word) => !before.test(word));
  if (wrapper.test(words[start])) start = words.findIndex((word) => runner.test(basename(word)));
  const name = basename(words[start] ?? ''),
    args = words.slice(start + 1);
  if (name === 'git') return gitProblem(args);
  // The text after `bash -c` is a command too.
  if (runner.test(name)) return problemWith(args.filter((arg) => !arg.startsWith('-')).join(' '));
}
const firstProblem = (items, check) => {
  for (const item of items) {
    const problem = check(item);
    if (problem) return problem;
  }
};

/** The reason to stop a shell command, or undefined if it may run. */
export const problemWith = (text) =>
  firstProblem(commandsIn(text), commandProblem) ??
  firstProblem(insideQuotes(withoutHereDocuments(text)), problemWith);

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const problem = problemWith(JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? '');
  if (problem) {
    console.error(problem);
    process.exitCode = 2;
  }
}
