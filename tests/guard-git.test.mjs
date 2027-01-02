import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { problemWith } from '../.claude/hooks/guard-git.mjs';

const stopped = [
  'git push --force',
  'git push -f origin agent/1-tip',
  'git push -uf origin agent/1-tip',
  'git push origin agent/1-tip --force',
  'git push --force-with-lease --force',
  'git push origin +agent/1-tip',
  'git -C /tmp/a push --force',
  'git -c user.name="A B" --no-pager push --force',
  'npm test && git push --force',
  'npm test; git push --force',
  'cd a\ngit push --force',
  'git fetch & git push --force',
  'echo "$(date)" || git push -f',
  '(git push --force)',
  'if true; then git push --force; fi',
  'GIT_TRACE=1 git push --force',
  'sudo /usr/bin/git push --force',
  "bash -c 'cd a && git push --force'",
  'git push \\\n  --force',
  'git "push" "--force"',
  'git reset --hard',
  'git reset HEAD~1 --hard',
  'git reset -q --hard origin/main',
  'git clean -fd',
  'git clean -df',
  'git clean -xfd',
  'git clean -f -d',
  'git clean -d --force',
  'git commit --no-verify -m "feat: a"',
  'git commit -m "feat: a" --no-verify',
  'git commit -nm "feat: a"',
  'git commit -an',
  'git push --no-verify',
  "git commit -F - <<'EOF'\nfeat: a\nEOF\ngit push --force",
  'git commit -m "$(cat <<\'EOF\'\nfeat: a\nEOF\n)" --no-verify',
  // Git accepts the start of a long option.
  'git reset --har',
  'git push --forc',
  'git push --fo origin agent/1-tip',
  'git commit --no-verif -m "feat: a"',
  'git clean --forc -d',
  // The shell runs these parts of a text in double quotes.
  'echo "$(git push --force)"',
  'echo "a $(cd b && git reset --hard) c"',
  'echo "`git reset --hard`"',
  'bash <<EOF\ngit push --force\nEOF',
  "cd a && /bin/sh -s <<'EOF'\ngit reset --hard\nEOF",
  'cat <<EOF | bash\ngit reset --hard\nEOF',
  'timeout 10 git push --force',
  'sudo -u x git reset --hard',
  'env -u X A=1 git push -f',
  'git diff --name-only | xargs -n 1 git push --force',
  "timeout 10 bash -c 'git push --force'",
];
const allowed = [
  'git push --force-with-lease',
  'git push --force-with-lease=agent/1-tip origin agent/1-tip',
  'git push -u origin agent/1-force',
  'git push -n',
  'git reset --soft HEAD~1',
  'git reset hard',
  'git clean -n -d',
  'git clean -nd',
  'git commit -m "docs: do not use git push --force; git reset --hard"',
  'git commit -m "--no-verify"',
  'git commit -m --no-verify',
  'git commit -mnew',
  'git commit -am "fix: no name"',
  'git log -n 3',
  'git log --grep "--force"',
  'grep -rn "git push --force" .claude',
  "rg 'git clean -fd' && git status",
  'echo git reset --hard',
  'rm --force a; git push',
  'git push && rm -f a',
  "git commit -F - <<'EOF'\nfix: a\n\ngit push --force\nEOF",
  'git commit -m "$(cat <<\'EOF\'\nfix: a\n\ngit reset --hard && git clean -fd\nEOF\n)"',
  'cat > a.md <<EOF\ngit push --force\nEOF\ngit add a.md',
  'gh pr edit 1 --body-file a.md',
  'git push --force-with-lease --force-if-includes',
  'git push --follow-tags',
  'git reset --help',
  'git commit --no-edit --amend',
  "echo '$(git push --force)'",
  'git commit -m "docs: name \\`git push --force\\` and \\$(git reset --hard)"',
  'echo "$(git status)"',
  'bash <<EOF\necho "git push --force"\nEOF',
  'timeout 10 grep -rn "git push --force" .',
  'git ls-files | xargs -n 1 grep "git reset --hard"',
  '',
];
test('the hook stops the forbidden Git commands, also inside a longer command', () => {
  for (const command of stopped) assert.ok(problemWith(command), command);
});
test('the hook allows other commands, and text that only names a forbidden command', () => {
  for (const command of allowed) assert.equal(problemWith(command), undefined, command);
});

test('the hook gets the command from Claude Code and stops it with exit code 2 and a reason', () => {
  const script = fileURLToPath(new URL('../.claude/hooks/guard-git.mjs', import.meta.url));
  const run = (tool_input) =>
    spawnSync(process.execPath, [script], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input }),
      encoding: 'utf8',
    });
  const force = run({ command: 'git push --force' });
  assert.equal(force.status, 2);
  assert.match(force.stderr, /--force-with-lease/);
  assert.equal(run({ command: 'git push' }).status, 0);
});
test('the project settings only add this hook and no permission', () => {
  const settings = JSON.parse(
    readFileSync(new URL('../.claude/settings.json', import.meta.url), 'utf8'),
  );
  assert.deepEqual(Object.keys(settings), ['hooks']);
  const [{ matcher, hooks }] = settings.hooks.PreToolUse;
  assert.equal(matcher, 'Bash');
  assert.match(hooks[0].command, /\.claude\/hooks\/guard-git\.mjs/);
});
