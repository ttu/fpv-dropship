# Notes for agents

FPV Dropship is a browser game that trains FPV drone stick skills. It is plain JavaScript with a 2D canvas, no framework and no runtime dependencies. `README.md` says what the game does and how to run it. This file tells you how to change it.

The flight model comes first. Never change how the drone flies as a side effect of another change.

## Commands

```sh
npm ci                                   # development tools (the game needs none)
npm start                                # local server on http://127.0.0.1:8080
PORT=8081 npm start                      # the same on another port
npm test                                 # all tests, about 8 seconds
node --test tests/landing.test.mjs       # one test file
node --test --test-name-pattern="<text>" # tests by title
npm run e2e                              # browser tests on a phone and a desktop size
npm run e2e -- --grep "<text>"           # browser tests by title
npm run format                           # format the code with Prettier
npm run lint                             # find mistakes, code over the limits and wrong imports
npm run offline                          # write the published files to build/
npm run validate                         # format check, lint, npm test and the build
npm run record                           # make the recordings again (see "Recordings")
```

- Open one flight with a link: `/?mission=<key>&level=<1-3>`. The keys are in `dist/missions/index.mjs`.
- After the last edit in `dist/` or `scripts/`, run `npm run format`.
- Before you push, run `npm run validate`.
- CI (`.github/workflows/test.yml`) runs on every PR and on `main`. It runs the same checks as `npm run validate` and the browser tests, and scans the history for secrets.
- Cloudflare Workers Builds runs `scripts/version.mjs` before each deploy and serves `build/` (`wrangler.jsonc`). Each PR gets a preview at `https://<id>-fpv-dropship.tomi-tuhkanen.workers.dev`.
- Every file in `dist/` is public. Do not put notes or test files there.

## Code layout

`dist/` is the source. The build copies it to `build/` and adds the generated parts. `README.md` ("Develop and publish") lists what each file does. These facts are not in that list:

- `app.mjs` owns the page, the input and the main loop. The other modules do not touch the page, except the drawing modules, which use a canvas.
- `dist/shared/flight.mjs` `advance()` moves the simulation by one fixed step of 1/240 s. The frame rate must never change the result.
- Rendering and collision use the same geometry. If you change one, check the other.
- Courses use layout units. Position, speed and force use metres and seconds. Convert only with the functions in `scale.mjs`.
- `npm test` does not run `app.mjs`. It compares the canvas drawing with the recordings, but it does not show the picture. `npm run e2e` opens every mission and fails on an error, but it does not see a wrong picture. Look at a visible change yourself.

### Target folders

The issues #83 to #87 move the code into these folders. Put new code there, not in the root of `dist/`.

| Folder | Content |
| --- | --- |
| `dist/missions/<key>/` | Everything that belongs to one level. The mission key is the name of the folder. |
| `dist/missions/index.mjs` | The list of levels. |
| `dist/shared/` | Code that several levels use. |
| `dist/shared/drawing/` | Drawing tools that several levels use, and the renderer. |
| `dist/app/` | The page, the input, the settings, the scores and the main loop. |

ESLint enforces these import rules:

- A level does not import another level, the list of levels or `dist/app/`.
- Shared code does not import a level, the list of levels or `dist/app/`.

Older files in the root of `dist/` run the page. They can import a level, until #86 moves them.

### A level

`dist/missions/<key>/index.mjs` exports one object with the name of the key. In code, `course` is the key and `level` is 1, 2 or 3 for Easy, Medium or Hard.

| Field | Content |
| --- | --- |
| `id` | The mission number, or an empty text for a practice flight. |
| `name` | The name of the level. |
| `finish` | The title after a success. Only a level with an objective has it. |
| `routes` | The route number for each of Easy, Medium and Hard. Without it, each number is 1. |
| `height` | The height of the start, in layout units. Only a level that starts low has it. `start` can replace it. |
| `limits` | One object with the limits for each of Easy, Medium and Hard. It is in `limits.mjs`. |
| `texts(level, scale)` | Returns `task`, `brief`, `tip` and the numbers that the page or a test reads. |
| `tips` | The tip for each crash reason: a text, or a function of the flight that returns a text. |
| `otherTip` | The tip for all other crash reasons. |
| `ground`, `start` and others | The place and the rules. See below. |
| `scene` | The look of the level. See "Drawing". |

- Raise a route number when old times do not compare with the new route. The level then starts a new score list. The game keeps the old list but does not show it.
- `limits.mjs` must not import anything. The rules of the level read it, and `index.mjs` reads the rules.
- `dist/shared/tips.mjs` has the tips that several levels use. To change such a tip for one level, put a text in `tips` of that level.
- `dist/shared/recorded-tips.mjs` has tips for crashes that cannot happen. Only the recordings need them. #87 deletes both.
- Shared code gets the level object as input. Do not add a check for a mission key.

#### The place and the rules of a level

`rules.mjs` of the level usually exports these fields, and `index.mjs` adds them to the object. Each field is optional. A level without the field gets the default.

`s` is the flight. Its `s.mission` is the level object, and `s.level` is the difficulty. Times are in seconds.

| Field | Content | Default |
| --- | --- | --- |
| `ground(level)` | The plan of the ground. See "The ground of a level". | Level ground at height 0 |
| `track` | The gates of a flight with laps, from `placeGates()`. | No laps |
| `start(level)` | The start: `x`, `y`, `z` in layout units, `vy`, `vz`, `pitch`, `throttle`, `pace` and `cruise`. Each one is optional. | Before the first gate |
| `starts` | The start modes that the level permits. The first one replaces the others. | All modes |
| `state(level, mode)` | More fields for the flight, for example `defence` from `newDefence()`. | None |
| `target(s)` | The place to reach, in layout units. | No target |
| `approach(s)` | The way to the target for the instruments, from `toTarget()` or `landingApproach()`. `s` is in layout units. | `toTarget()` |
| `waypoint(s)` | The next place on the way to the outpost. | None |
| `area(level)` | The limits `side`, `bottom`, `top`, `back` and `front` in layout units that are not the defaults. | The box in `bounds.mjs` |
| `floor(s)` | The height in metres of the level surface below the drone. | 0 |
| `streets` | The city from `cityMap()`. | No city |
| `space` | True if there is no ground. Then only `check` applies. | False |
| `wind(s)` | The wind at the drone. | No wind |
| `beforeStep(s)` | Rules before the movement, for example a time limit. | None |
| `check(s, from, dt)` | Obstacles and objectives after the movement. `from` is the old position in metres. | None |
| `isSafe(s, { x, y, z, h })` | True if the terrain warning must ignore a place. `h` is the height of the ground. | False |
| `range(dx, dy, dz)`, `altitude(s, range)` | The distance and the height on the instruments, in metres. | Level distance, height above the surface |
| `endsQuietly(s)` | True if a failed flight has no crash animation. | False |
| `surfaceDistance(p, limit)` | The distance to the nearest surface, in layout units. Only a level with points has it. | No points |
| `landedView(s)` | The view after a landing. | The normal view |
| `longerIsBetter`, `oldBestLap` | True if a longer time is a better score, and true for old saved best laps. | False |

- `spawn(mission, settings)` is the only place where a level object enters a flight. The page finds the object with the key. After that, all shared functions read `s.mission`.
- `check` sets `s.complete` at the goal. It calls `resolveContact(s, reason, face)` for a hit, and sets `s.crash` for a failure.
- `advance()` calls `check` 240 times per second. Do not search all solids in each step, and do not allocate without a reason.

#### The ground of a level

`ground(level)` returns a plan, and `dist/shared/ground-mesh.mjs` builds the triangle mesh from it. `heightAt()` and `landscape()` get the function as input and keep the mesh.

| Field | Content | Default |
| --- | --- | --- |
| `peaks` | The mountains: x, z, height, radius in x, radius in z and true for a dome. | Required |
| `height(x, z, peak)` | The height at a point. `peak` is the height of the mountains there. | Required |
| `level` | The difficulty, if the ground is different for each one. | The same ground |
| `spacing` | The size of a cell. | 16 |
| `south`, `north`, `side` | The size of the mesh from the start. | 624 |
| `line(i, z)`, `center(z)` | The x of grid line `i`, and the x of the middle line. | Straight lines |
| `relief(profile)` | A factor for the height of a mountain at a part of its profile. | 1 |
| `adjust(heights, grid)` | Changes the heights of the mountains before `height`. | None |
| `belowZero` | True if the ground also goes below 0. | False |

#### Drawing

`scene` is an object with these functions. It is usually in `scene.mjs`. A small one is in `index.mjs`. If a scene is too large for one file, give the other files names that end with `-view.mjs`. `review-level.mjs` finds drawing code by these names.

| Field | Content | Default |
| --- | --- | --- |
| `draw(view)` | Draws the level, from far to near. | Required |
| `sky(view)` | Draws the sky. The renderer keeps this picture until the camera turns. | `nightSky()` |
| `skyPhase(eye)` | A value that changes when the sky needs a new picture. | None |
| `inCloud(eye)` | True if the pilot is in a cloud. The video signal is then worse. | False |
| `marks(view, state)` | Draws the marks for the pilot, for example a locator or a radar. They are above the video signal. `state` is the state of the page, for example `flying`. The renderer does not call it after a crash. | None |

`view` has the canvas, the camera and the tools. `dist/shared/drawing/view.mjs` makes it. All positions are in layout units. Colors are texts. A point for the camera is right, up and ahead of the camera.

| Field | Content |
| --- | --- |
| `c`, `w`, `h` | The canvas context, its width and its height. |
| `mid`, `cy`, `f` | The middle of the picture and the focal length, in pixels. |
| `wide` | True for a screen that is wider than it is high. |
| `quality` | The graphics mode: `eco`, `balanced` or `full`. |
| `eye` | The flight in layout units. |
| `R`, `U`, `F` | The directions right, up and forward of the camera. |
| `playing` | True during the flight. |
| `impact` | The animation after a crash, or nothing. |
| `cam(x, y, z)`, `rot(x, y, z)` | A point for the camera from a place in the level, or from a direction. |
| `scale(p)` | The place on the screen of a point for the camera. |
| `face(points, fill, edge, width)` | Draws a shape. |
| `flat(points, fill, edge, width)` | Draws a shape on the ground. Each point is x and z. |
| `line(a, b, color, width)` | Draws one line. |
| `segment(a, b)`, `stroke(color, width)` | Add a line to the current path, and draw the path. |
| `path(points)`, `disk(x, y, r, color)` | A closed shape and a circle in pixels of the screen. |
| `glow(p, r, color, height)` | Draws the light around a lamp. |
| `boundsVisible(box)`, `boxDistance(box)` | The test if a box is on the screen, and its distance. |

- Read `view.eye` and the other fields in each call. They change for each frame.
- The order of the calls decides the picture. Draw far objects first.
- Draw a solid from the same data that the rules test. Do not write its size a second time.
- The modules in `dist/shared/drawing/` do not know a level. Give them data or a function.
- Do not make an array or an object for each drawn point.

#### Files of a change

To change one level, change only these files:

- `dist/missions/<key>/`
- `tests/missions/<key>.test.mjs`, or the older test of that level in `tests/`
- `docs/missions/<key>.md`, if the details there become wrong
- `tests/recordings/<key>.json`, with `npm run record -- <key>`

To add a level:

1. Make `dist/missions/<key>/index.mjs`, with a `scene`.
2. Add its import and its name to `dist/missions/index.mjs`. The order is the order in the game.
3. Make `tests/missions/<key>.test.mjs` with the checks in `tests/level-checks.mjs`. Add the key to the order in `tests/campaign.test.mjs`.
4. Make `docs/missions/<key>.md` and add one row to the table in `README.md`.
5. Run `npm run record -- <key>`.
6. Until #86 is merged, also add its instruments to `dist/app.mjs`.

## Limits

ESLint enforces these limits in `dist/` and `scripts/`:

- A function has at most 50 lines, a complexity of 10, 4 parameters and 3 levels of nesting.
- A file has at most 300 lines.
- A ternary is not inside another ternary.

`eslint-suppressions.json` lists the older code that breaks the limits, as a number for each file and rule. The list can only get shorter:

- Do not add an exception. `npm test` compares the total for each rule with `main`.
- If you remove a problem, `npm run lint` fails until the list is correct. Run `npm run lint -- --prune-suppressions`.
- If you move a file with exceptions, run `npm run lint -- --suppress-all`, then `npm run lint -- --prune-suppressions`. Read the diff of the list.

## Recordings

`tests/recordings/<key>.json` describes how each level flies and looks. `npm test` compares the game with it.

- The flight test replays recorded stick inputs on each level. It compares the positions, instruments, warnings, hits, results and tips. It also compares the texts, the ground and the things to hit.
- The drawing test compares the canvas calls for views of each level, with the compass and the gyro.
- A failure names the level, the flight or view, the moment and the first difference.

Rules:

- **A refactoring PR never changes a recording.** If a recording test fails there, the code is wrong. You can change the imports and the calls of moved functions in `tests/recordings/*.mjs`.
- After a change that the player must see or feel, run `npm run record -- <key>` for the changed levels. Say in the PR why the recording changed.
- The recordings do not contain the page (`app.mjs`), the sound or the text on the instruments.
- On Fly Under the Radar, the last digit of `Math.cos` decides the height of a few points of the ground. If only `valley` fails after an update of Node.js, this can be the reason.

## Traps

- `scripts/version.mjs` makes `offline.json`, the import map and version stamps in `index.html`, and the revision in `sw.js`. Git does not contain these parts. Do not add them to `dist/`.
- `npm start` makes the same parts for each request. It does not read `build/`.
- `scripts/portable.mjs` joins the modules with regular expressions. Write each import as `import { a, b } from './file.mjs';`. The path can also start with `../` and contain folders. Export only `const` and `function` declarations. Do not make circular imports.
- Prettier does not format `dist/index.html`, because the build scripts match its exact markup.
- A new module in `dist/` needs an import from another module. Restart the local server after you add a file.

## Conventions

- The game must work with touch and with a keyboard. Check a visible change on a 360x740 phone, a phone on its side and a desktop.
- The game must work offline. Do not load anything from another site.
- Saved data must always load. Do not change the `localStorage` keys (they start with `vector.`) or the mission keys. If you change a saved format, still read the old one.
- Keep mission and flight rules out of `app.mjs`, in modules that a test can import.
- Every graphics mode must have the same flight physics and input.
- Use the names in `README.md` for missions, modes and settings.
- Update `README.md` and `docs/missions/<key>.md` in the same change when the change makes them wrong.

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
- Put a test for the texts, tips or scores of one level in `tests/missions/<key>.test.mjs`. A test for all levels loops over the list.
- Never make a test or a lint rule weaker to get a pass.

## Way of working

- Find the root cause before you fix a bug.
- Stay in scope. Report unrelated problems, but do not fix them in the same change.
- Ask before you add a dependency, delete data or change saved data.
- Never put a key or a password in the repo, an issue or a PR. The repo is public.
- Never use `--no-verify`, `git reset --hard`, `git clean -fd` or `git push --force`. A hook (`.claude/hooks/guard-git.mjs`) stops them. You may use `--force-with-lease` on your own `agent/` branch.
- Commit messages: a lowercase type, an optional scope and a plain sentence for the player, e.g. `fix(landing): show the correct tip after a hard landing`.
- A task is done when the tests pass and you looked at each visible change. In your report, say what you did not check.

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

A PR must contain the latest commit of `main` before it merges. If `main` changed, update the branch, run `npm test`, and wait for CI again.

Each agent PR gets a `review:*` label that says how much review it needs. The file rules are in `.claude/skills/flow/review-level.mjs`. A file with no rule means `review:full`.
