# Notes for agents

FPV Dropship is a browser game that trains FPV drone stick skills. It is plain JavaScript with a 2D canvas, no framework and no runtime dependencies. `README.md` says what the game does and how to run it. This file tells you how to change it.

The flight model comes first. Never change how the drone flies as a side effect of another change.

## Commands

```sh
npm ci                                   # development tools (the game needs none)
npm start                                # local server on http://127.0.0.1:8080
PORT=8081 npm start                      # the same on another port
npm test                                 # all tests, about 5 seconds
node --test tests/landing.test.mjs       # one test file
node --test --test-name-pattern="<text>" # tests by title
npm run e2e                              # browser tests on a phone and a desktop size
npm run e2e -- --grep "<text>"           # browser tests by title
npm run format                           # format the code with Prettier
npm run lint                             # find mistakes with ESLint
npm run offline                          # rebuild the generated files
```

- Open one flight with a link: `/?mission=<key>&level=<1-3>`. The keys are in `dist/missions.mjs`.
- After the last edit in `dist/` or `scripts/`, run `npm run format`, then `npm run offline`. Commit the changed files in `dist/` with your change. A test fails if you forget.
- CI (`.github/workflows/test.yml`) runs on every PR and on `main`. It checks the format, runs ESLint, `npm test` and the browser tests, checks that the generated files are current, and scans the history for secrets.
- Cloudflare Workers Builds serves `dist/` as it is (`wrangler.jsonc`). It has no build step. Each PR gets a preview at `https://<id>-fpv-dropship.tomi-tuhkanen.workers.dev`.
- Every file in `dist/` is public. Do not put notes or test files there.

## Code layout

`dist/` is the source. There is no compile step. `README.md` ("Develop and publish") lists what each file does. These facts are not in that list:

- `app.mjs` owns the page, the input and the main loop. The other modules do not touch the page, except the drawing modules, which use a canvas.
- `flight.mjs` `advance()` moves the simulation by one fixed step of 1/240 s. The frame rate must never change the result.
- Rendering and collision use the same geometry. If you change one, check the other.
- Courses use layout units. Position, speed and force use metres and seconds. Convert only with the functions in `scale.mjs`.
- `npm test` does not run `app.mjs` or most of the drawing code. `npm run e2e` opens every mission and fails on an error, but it does not see a wrong picture. Look at a visible change yourself.

## Traps

- `npm run offline` writes `dist/offline.json`, the import map and version stamps in `dist/index.html`, and the revision in `dist/sw.js`. Do not edit these by hand.
- `scripts/portable.mjs` joins the modules with regular expressions. Write each import as `import { a, b } from './file.mjs';`. Export only `const` and `function` declarations. Do not make circular imports.
- Prettier does not format `dist/index.html`, because the build scripts match its exact markup.
- A new module in `dist/` needs an import from another module. Restart the local server after you add a file.

## Conventions

- The game must work with touch and with a keyboard. Check a visible change on a 360x740 phone, a phone on its side and a desktop.
- The game must work offline. Do not load anything from another site.
- Saved data must always load. Do not change the `localStorage` keys (they start with `vector.`) or the mission keys. If you change a saved format, still read the old one.
- Keep mission and flight rules out of `app.mjs`, in modules that a test can import.
- Every graphics mode must have the same flight physics and input.
- Use the names in `README.md` for missions, modes and settings.
- Update `README.md` in the same change when the change makes it wrong.

## Code

- Use clear, descriptive names. Keep functions small, with one responsibility.
- Prefer pure functions. Keep side effects at the edges.
- Build only what the task needs. Do not add options, layers or configuration for later.
- Avoid duplication, but do not make an abstraction before there is a second real use.
- Write a comment only for a reason, a limit or a trade-off that the code cannot show.
- Validate data from outside (links, `localStorage`), then trust it inside.
- Never hide an error silently, unless the game can continue and the code says why.
- Measure before you optimize. Do not allocate in the 1/240 s step or for each drawn point without a reason.

## Tests

- Start a bug fix with a test that fails.
- Test what the player can observe, not the implementation.
- For flight and missions, fly with stick inputs (`tests/sticks.mjs`). Do not set the position during the flight to get a pass.
- Test a change to the page or its controls in `e2e/`.
- Never make a test or a lint rule weaker to get a pass.

## Way of working

- Find the root cause before you fix a bug.
- Stay in scope. Report unrelated problems, but do not fix them in the same change.
- Ask before you add a dependency, delete data or change saved data.
- Never put a key or a password in the repo, an issue or a PR. The repo is public.
- Never use `--no-verify`, `git reset --hard`, `git clean -fd` or `git push --force`. You may use `--force-with-lease` on your own `agent/` branch.
- Commit messages: a lowercase type, an optional scope and a plain sentence for the player, e.g. `fix(landing): show the correct tip after a hard landing`.
- A task is done when the tests pass, the generated files are current and you looked at each visible change. In your report, say what you did not check.

## Writing

Write docs, code comments and instructions for agents in Simplified Technical English. This rule does not apply to text in the game, commit messages or skills from other projects.

- Write short sentences: at most 20 words in an instruction and 25 in a description.
- Put one idea in each sentence. Use a list for a series of items.
- Use the active voice and simple tenses. Write an instruction as a command.
- Use one word for one meaning, and always the same word for the same thing.
- Do not use idioms, contractions or semicolons.

Do not rewrite old comments only to follow this rule. Change them when you change the code around them.

## Agent workflow

Issues and PRs go through the `/flow` skill (`.claude/skills/flow/SKILL.md`) with the agents in `.claude/agents/`. Agents in this flow never push to `main` and never merge. They work on a branch and open a PR.

A PR must contain the latest commit of `main` before it merges. If `main` changed, update the branch, run `npm run offline` and `npm test`, and wait for CI again.

Each agent PR gets a `review:*` label that says how much review it needs. The file rules are in `.claude/skills/flow/review-level.mjs`. A file with no rule means `review:full`.
