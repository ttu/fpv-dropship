# FPV DROPSHIP

Keep your FPV drone muscle memory sharp.

Fly missions in a retro vector cockpit, practice landing on a pad, run two gate circuits or explore the city, the harbor and the mountains in free flight. The game runs entirely in the browser.

## Graphics

Open **Flight settings → Flight → Graphics**. Each mode keeps the same flight physics, stick rates and input handling. The limits below are frame rate targets. Actual performance depends on your device.

- **Balanced** is the default. It targets up to 60 fps. Analog video keeps grain, tracking faults and ghosting at a reduced resolution.
- **Eco** targets up to 30 fps. It reduces scenery detail and resolution further, and skips the extra ghost image.
- **Full** follows the screen refresh rate and uses the original resolution limits and analog color separation.

For the lightest load, combine Eco with **Video signal → Clean**. Select Balanced for a smoother FPV view on most devices.

## Play offline

On a phone or tablet, install the game as an app. The app opens without the bars of the browser and also works offline. **Flight settings → App → Install the app** shows the steps for your device.

On an iPhone or iPad:

1. Tap **Share**. If you cannot see it, open the menu of the browser first.
2. Scroll down and tap **Add to Home Screen**. It may be under **View More**.
3. Keep **Open as Web App** on and tap **Add**.
4. Open **FPV Dropship** from your home screen while you are online. After that it also works offline.

The app keeps its own scores and settings, separate from Safari.

On Android:

1. Tap the menu of the browser, the three dots.
2. Tap **Add to Home screen**, then **Install**.
3. Open **FPV Dropship** from your home screen.

If the browser can install the game directly, on Android or on a computer, the settings show **Install now** and not the steps. If the page is open inside another app, open it in Safari or Chrome first.

The game also works offline in the browser. Open the hosted game over HTTPS or on localhost while you are online. Check **Flight settings → App → Offline play** for **Ready offline**. Then you can open the same URL or a bookmarked mission in that browser without a connection. If you clear the site data, you remove the offline copy.

## Run locally

Use Node.js 22 or later with npm. The game has no package dependencies, so you can start it without `npm install`. Run these commands from the folder containing this README.

```sh
npm start
```

Open [the local game](http://127.0.0.1:8080/) in a modern browser. Press Ctrl+C in the terminal to stop the server. If the port is busy, use `PORT=8081 npm start` on macOS or Linux.

The server adds the version stamps and the offline copy to the files in `dist/`. Reload the page to see an edit.

## Fly

| Control | Action |
| --- | --- |
| W / S | Raise or lower throttle |
| A / D | Yaw left or right |
| Arrow keys | Pitch and roll |
| Shift | Faster throttle and rotation |
| Space | Launch, pause or resume. After Tab, press the focused button |
| R | Reset flight |

Use the on-screen sticks for touch control, or [connect a gamepad or an RC transmitter](#gamepad-or-rc-transmitter). Flight settings include stick mode, rates, camera tilt and video signal. Settings, completed missions and scores are stored in the browser for each site address. A local copy starts with its own progress.

In **Flight settings → Top speed**, Standard gives about 80 km/h in level flight at the default thrust setting. Original gives about 142 km/h. The extra drag builds above 50 km/h. Wind, dives and power settings can change the measured speed. Switching presets restarts the flight.

### Gamepad or RC transmitter

Connect the controller by USB or Bluetooth, then press a button or move a stick. The browser does not show a controller to the game before that. The sticks follow the stick layout, rates and deadband from Flight settings.

| | Gamepad | RC transmitter |
| --- | --- | --- |
| Throttle stick when you let go | Springs back to the center | Stays where you leave it |
| Setup | Not needed for a standard gamepad | Needed once, before the sticks fly |
| Throttle | The stick position is the throttle. The center is **Hover throttle** from Flight settings | The stick position is the throttle |
| Launch | A or ✕ | Space or the Launch button on the screen |
| Launch, pause or resume | Start | Space or the buttons on the screen |
| Reset | Back or Select | R or the reset button on the screen |

To set up a controller, set the transmitter to USB joystick mode and connect it. Open **Flight settings → Controls → Set up the sticks** and follow the steps. There you can also reverse an axis.

The game finds the controller type. It recognises EdgeTX and OpenTX radios, for example a RadioMaster Pocket. For other controllers, the last step of the setup shows if the throttle stick springs back. If the type is wrong, set up the sticks again or change it below the setup. The browser remembers the setup for each controller.

At launch and after a pause, the throttle of a transmitter waits. The game shows where to move the stick. The stick takes over when it meets the throttle of the drone, so the drone does not jump. The throttle of a gamepad follows the stick at once. Only on the ground, it waits until you move the throttle stick.

The last input that you used flies. A flight key or a touch takes over at once. A controller takes over when you move a stick or press one of its game buttons. If the controller that flies disconnects, the game pauses. If the drone turns when you release the sticks, raise **Stick deadband** or set up the sticks again.

### Scores

After a flight, the game shows its time or points and the best of today, of the last 7 days and ever. Open **Select flight → Scores** to see all kept scores and to erase one or all of them. The mission marks and settings stay.

- Missions 01 to 04, missions 06 and 07, and Landing practice score the fastest successful time. Gate circuit and Long circuit score the fastest lap.
- Follow the Leader scores the longest time before the flight ends. A crash counts.
- Free flight scores points. A crash, leaving the flight area, a reset or choosing another flight ends the flight, and its points always count. All difficulty levels share one list.
- City Free Flight and Harbor Free Flight have no score.

Each flight, level, top speed and time scale has its own scores. A level with a new route starts a new list. The browser keeps the old list, but the game does not show it. The game keeps the latest 50 of each, and also the current bests. A best lap from an older version has no date, so it counts only as best ever.

### Missions and practice flights

In the game, **Select flight** shows all flights. Here, each name opens more details.

| Mission | Name | What you do | Local game |
| --- | --- | --- | --- |
| 01 | [Race to the Outpost](docs/missions/port.md) | Find a fast way through the mountains to the outpost. | [Open](http://127.0.0.1:8080/?mission=port&level=1) |
| 02 | [Fly Under the Radar](docs/missions/valley.md) | Follow a canyon below the radar grid. | [Open](http://127.0.0.1:8080/?mission=valley&level=1) |
| 03 | [Breach the Planet’s Defenses](docs/missions/descent.md) | Fly through enemy fire and land on Pad 07. | [Open](http://127.0.0.1:8080/?mission=descent&level=1) |
| 04 | [Board the Enemy Ship](docs/missions/carrier.md) | Fly through the convoy and ram the hatch. | [Open](http://127.0.0.1:8080/?mission=carrier&level=1) |
| 05 | [Follow the Leader](docs/missions/courier.md) | Stay close to the leader in the city. | [Open](http://127.0.0.1:8080/?mission=courier&level=1) |
| 06 | [Bring Them Home](docs/missions/rescue.md) | Fetch hurt people in the city and bring them to the clinic. | [Open](http://127.0.0.1:8080/?mission=rescue&level=1) |
| 07 | [Thread the Passes](docs/missions/narrows.md) | Fly through narrow passes to the outpost. | [Open](http://127.0.0.1:8080/?mission=narrows&level=1) |
| Practice | [Free flight](docs/missions/free.md) | Explore the mountains and earn points close to surfaces. | [Open](http://127.0.0.1:8080/?mission=free) |
| Practice | [Landing practice](docs/missions/pad.md) | Land on a pad, a tower or between buildings. | [Open](http://127.0.0.1:8080/?mission=pad&level=1) |
| Practice | [Gate circuit](docs/missions/circuit.md) | Fly timed laps through 12 gates. | [Open](http://127.0.0.1:8080/?mission=circuit) |
| Practice | [Long circuit](docs/missions/longcircuit.md) | Fly longer laps with a climb, a dive and a slalom. | [Open](http://127.0.0.1:8080/?mission=longcircuit) |
| Practice | [City Free Flight](docs/missions/city.md) | Explore the city, with a park, a building site and a road tunnel. | [Open](http://127.0.0.1:8080/?mission=city) |
| Practice | [Harbor Free Flight](docs/missions/harbor.md) | Explore the harbor at night, with tall bridges and a canyon. | [Open](http://127.0.0.1:8080/?mission=harbor) |

Change `level=1` to `level=2` or `level=3` for Medium or Hard. The mission keys in the links also identify saved progress.

### Course scale

Standard uses 0.5625 metres per layout unit. Original uses 1 metre per layout unit. All seven missions and six practices use the same scale for scenery, collision geometry and distances. The drone retains its physical size, gravity, thrust and stick rates. The HUD uses actual flight metres throughout the approach, including the orbital section of mission 3. The game rounds distance limits down to one decimal. Scores are stored separately for each preset.

Mission timers and patrol windows are unchanged. Moving ships traverse their scaled routes on the original schedule. The controller has full authority from launch.

### Mountain wind

In missions 1 and 7 on Standard, strong winds over the valley start building at 45 m above the launch reference and reach full strength at 72 m. On Original, these heights are 80 m and 128 m. Local turbulence also depends on proximity to the slopes and height relative to the nearest summit.

## Develop and publish

Edit the game in `dist/`. The files that players get also have version stamps and a copy of the complete game for offline play. Scripts make these parts, and Git does not contain them.

| File | Purpose |
| --- | --- |
| `dist/index.html`, `dist/style.css`, `dist/app.mjs` | Page, controls, UI and main loop |
| `dist/flight.mjs`, `dist/navigation.mjs`, `dist/scale.mjs` | Shared flight physics, instruments and layout conversions |
| `dist/gates.mjs` | Gates of Gate circuit and Long circuit: positions, directions and size |
| `dist/keyboard.mjs` | Rule for how a held key moves a stick |
| `dist/gamepad.mjs` | Rules for gamepads and RC transmitters: channels, setup, throttle, buttons and which input flies |
| `dist/missions/index.mjs` | List of missions and practice flights, and the progression |
| `dist/missions/<key>/` | One mission or practice flight: name, texts, tips after a crash, limits and route numbers |
| `dist/shared/` | Code and texts that several missions use |
| `dist/missions.mjs` | Targets, landings and the rules for reaching them |
| `dist/meridian.mjs`, `dist/narrows.mjs`, `dist/defence.mjs`, `dist/descent.mjs`, `dist/boarding.mjs`, `dist/courier.mjs`, `dist/rescue.mjs` | Mission logic and routes |
| `dist/rocks.mjs` | Obstacles of mission 2: pillars, split rocks, the rock roof, bridges and pipes, with their collision and warnings |
| `dist/landing.mjs` | The pads of Landing practice: tower, buildings, glass wall and their collision geometry |
| `dist/settings.mjs` | Default settings, their limits and the check of saved settings |
| `dist/points.mjs` | Rule for the points in Free flight |
| `dist/scores.mjs` | Rules for scores: which count, the bests, the limit, the check of saved scores and erasing |
| `dist/bounds.mjs` | Limits of the flight area and the warning before them |
| `dist/contact.mjs`, `dist/impact.mjs` | Collision response, hull damage and terminal effects |
| `dist/arch.mjs` | Rock arch of Free flight: shape, distance and collision geometry |
| `dist/urban.mjs` | City blocks, towers, bridge spans and collision geometry |
| `dist/landmarks.mjs` | Park, building site and road tunnel of City Free Flight: where they are and their parts |
| `dist/harbor.mjs` | Harbor layout, canyon hills and collision geometry |
| `dist/scenery.mjs` | Far-to-near drawing order for the harbor |
| `dist/view.mjs`, `dist/terrain.mjs`, `dist/video.mjs` | World rendering, terrain and analog video |
| `dist/sw.js`, `dist/install.js`, `dist/manifest.json` | Browser offline cache, readiness, install steps, installation metadata |
| `scripts/portable.mjs`, `scripts/version.mjs` | Page for offline play, and the build that writes the published files to `build/` |
| `scripts/og-image.mjs` | Draws `dist/og-image.jpg`, the picture for shared links |
| `tests/` | Node tests, including simulated flights using stick inputs. `tests/missions/` has one file for the texts, tips and scores of each mission |
| `docs/missions/` | Details of each mission and practice flight |
| `tests/recordings/` | Recordings of how each level flies and looks, which the tests compare with the game |
| `e2e/` | Browser tests that open and launch every mission and use the held keys, fake controllers, the Scores page, the points, the install steps and offline play |

Run `npm install` once to get the development tools. After editing, run `npm run format` to format the code and `npm run lint` to find mistakes. `npm run e2e` opens every mission in a browser. It needs `npx playwright install chromium` once.

Run `npm test` to verify the game and offline behavior, or `npm run validate` for the format, ESLint, the tests and the build. Restart the local server after adding new files.

GitHub Actions runs the tests on every pull request and every push to `main`. It also runs the build and checks that the history has no secrets.

Cloudflare Workers Builds runs `scripts/version.mjs` and serves `build/` as static files ([`wrangler.jsonc`](wrangler.jsonc)). If the build fails, the old version stays online. A push to `main` updates the live game at [fpvdropship.app](https://fpvdropship.app). Each pull request gets a preview URL in a bot comment, in the form `https://<id>-fpv-dropship.tomi-tuhkanen.workers.dev`.

To deploy somewhere else, run `npm run offline` and publish only the contents of `build/` on a static host with JavaScript MIME support for `.mjs`. Keep the repository root and `.git` outside the public directory.

## Contact

FPV Dropship is free and open source. Bug reports, ideas and new features are welcome.

- Code and issues: [github.com/ttu/fpv-dropship](https://github.com/ttu/fpv-dropship)
- Email: [help@fpvdropship.app](mailto:help@fpvdropship.app?subject=FPV%20Dropship%20feedback)

The game shows the same information in **Flight settings → About**.

## License

[MIT](LICENSE) © 2026 Tomi Tuhkanen
