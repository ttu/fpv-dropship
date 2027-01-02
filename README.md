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

In Free flight, each metre flown earns (10 − distance in m) × (speed in km/h ÷ 100) points. The distance goes to the nearest surface in any direction, so a mountainside counts like flat ground. ALT still shows the height above the ground. You earn no points at 10 m or more from every surface, below 20 km/h, or while the drone touches a surface and for a moment after.

Each flight, level, top speed and time scale has its own scores. A level with a new route starts a new list. The browser keeps the old list, but the game does not show it. The game keeps the latest 50 of each, and also the current bests. A best lap from an older version has no date, so it counts only as best ever.

### Landing practice

[Landing practice on Easy](http://127.0.0.1:8080/?mission=pad&level=1) starts in a level hover at 3.9 m, with the pad 42 m ahead on Standard. Medium and Hard start farther away and to one side. On Medium, the pad is on a tower, and a landing beside the pad does not count. On Hard, a small pad lies between buildings, behind a glass wall. Fly over the wall, then descend steeply. ALT shows the height above the surface below the drone. That surface is the ground or the top of the tower. Pitch forward to fly to the pad, and pitch back to brake. Close to the pad, it leaves the picture and the radar shows it. When you hover over the H with default settings, ease throttle to 29% and hold. Leave pitch and roll centered. The HUD adapts the suggested throttle to your hover setting.

In mission 3, touch down inside Pad 07 with any hull remaining. The radar turns green over the pad when the ship can survive the current descent rate. A hard touchdown can still damage or destroy the hull. Surviving with even 1% hull completes the mission immediately. The display shows descent and drift in m/s.

In Landing practice, the radar turns green when position, tilt, descent rate and horizontal speed meet the limits for the level. After a rough touchdown in practice, climb above 1 m and try again. In mission 4, a slow hit on the hatch of the enemy ship lets you back away and make another run. Resetting restores the hull.

### Long circuit

Open [Long circuit](http://127.0.0.1:8080/?mission=longcircuit) or select it under Practice. A lap has 18 gates and is about 360 m long on Standard, twice as long as Gate circuit. It starts with a fast straight. Then it climbs to a gate 17 m above the ground, dives and ends with a slalom. Gate 08 lies flat, and the arrows above it point down. It counts only when you fly through it from above.

### Free flight

Open [Free flight](http://127.0.0.1:8080/?mission=free) or select it under Practice. Fly around the mountains and through the valleys in any direction. The mountains are sharp peaks, twin summits, ridges, domes and foothills, and winding valleys go between them. The flight area is about 1240 m across on Standard and ends at a height of 350 m. The game shows a warning first. You can also find three places far from the start: a rock arch in the south-west, a winding canyon in the north-east and a mountain with a flat top in the south-east. You can land on the flat top. You earn points close to all surfaces.

### City Free Flight

Open [City Free Flight](http://127.0.0.1:8080/?mission=city) or select it under Practice. The first bridge has 8.4 m of clearance on Standard and 15 m on Original. The city extends in all horizontal directions. Try the narrow service alleys, the gap between the two elevated roads, and the skybridges high above the avenues. The flight area extends to 350 m above street level.

Three places help you to know where you are. The first of each is within 300 m of the start, and more of them are farther away. The city of Bring Them Home does not have them.

- **Park**: a low, open lawn with trees between the towers.
- **Building site**: an unfinished skyscraper with two cranes. Each open floor has 6.7 m of clearance on Standard and 12 m on Original, so you can fly in on one side and out on another.
- **Road tunnel**: a lit road through two blocks in a row, 7.8 m high on Standard and 14 m on Original.

A block is 40.5 m long on Standard and 72 m on Original. Both take about 1.82 seconds to pass at top speed. All seven missions and six practices use the same scale for scenery, collision geometry and distances.

### Harbor Free Flight

Open [Harbor Free Flight](http://127.0.0.1:8080/?mission=harbor) or select it under Practice. It is one fixed place, about 600 m across on Standard. The flight starts in an avenue between tall buildings and leads out over the water. Tall bridges cross open water, and a raised train track runs from south to north. In the west, a small canyon runs between rocky hills, with bridges from rim to rim. The flight area ends about 310 m from the center on Standard, and at a height of 350 m. The game shows a warning first.

### Race to the Outpost

Choose your own route through the open valleys. About halfway, a narrow gap splits the mountain in front of the cyan marker. This shortcut is faster than the ways around the mountain.

| Level | Width of the shortcut | Time limit |
| --- | --- | --- |
| Easy | 15 m | 2:00 |
| Medium | 11 m | 1:45 |
| Hard | 8 m | 1:25 |

The widths are for Standard.

### Bring Them Home

Fly from the clinic to a patient in the city and back, one patient at a time. To take a patient aboard or hand one over, stay in the circle for 3 seconds. You can hover or land. The count pauses when you leave the circle, or when you are too high or too fast.

| Level | Patients | Time for each | Circle radius | Height below | Speed at most |
| --- | --- | --- | --- | --- | --- |
| Easy | 1 | 3:00 | 9 m | 8.4 m | 5 m/s |
| Medium | 2 | 2:00 | 7.3 m | 6.7 m | 4 m/s |
| Hard | 3 | 1:45 | 5.6 m | 5 m | 3 m/s |

The distances are for Standard. The time of a patient runs until the clinic. An amber light marks the patient, and a green light marks the clinic when a patient is aboard.

### Fly Under the Radar

The canyon has parts that differ, in this order: a wide entrance, narrow walls, rock pillars, a deep drop, a rock step, a split rock, a fork, an open bowl and a long straight. A rock roof over the drop reaches the radar grid, so the only way is under it. Green lights on the floor lead past each obstacle. A green line marks the side of a bridge or a pipe that borders the free way.

At the fork, the left way is a narrow shortcut. The right way is wider and takes about 3 seconds longer. The two ways meet again.

| Level | Length | Bends | Obstacles |
| --- | --- | --- | --- |
| Easy | 714 m | 15 | Pillars, a split rock and bridges |
| Medium | 868 m | 21 | Also fallen pillars, low pipes and tight switchbacks |
| Hard | 954 m | 26 | Also high pipes |

The lengths are for Standard.

### Thread the Passes

The route goes to the same outpost as mission 1, through narrow passes with open valleys between them. Green lights mark the next pass. The cyan marker shows the first pass, then the outpost. Low ridges cross the valleys, so no flight can stay at one height.

At the radio tower, the route splits. The slot straight ahead is short and tight. The valley on the left is longer and wide. The two ways meet again at a crashed dropship.

| Level | Width of the passes | Time limit |
| --- | --- | --- |
| Easy | 15 m | 2:10 |
| Medium | 11 m | 1:50 |
| Hard | 8 m | 1:35 |

The widths are for Standard.

### Course scale

Standard uses 0.5625 metres per layout unit. Original uses 1 metre per layout unit. The drone retains its physical size, gravity, thrust and stick rates. The HUD uses actual flight metres throughout the approach, including the orbital section of mission 3. On Standard, the Shadow Pass radar ceiling is 11.2 m on Easy and 8.4 m on Medium and Hard. On Original, it is 20 m and 15 m respectively. The game rounds distance limits down to one decimal. Mission 3 keeps the lower ceiling on every difficulty. Scores are stored separately for each preset.

Mission timers and patrol windows are unchanged. Moving ships traverse their scaled routes on the original schedule. On Standard, the flying start in Follow the Leader matches the leader on the opening straight. The controller has full authority from launch.

### Mountain wind

In missions 1 and 7 on Standard, strong winds over the valley start building at 45 m above the launch reference and reach full strength at 72 m. On Original, these heights are 80 m and 128 m. Local turbulence also depends on proximity to the slopes and height relative to the nearest summit. In mission 1, follow the cyan marker between the peaks.

### Campaign links

| Mission | Local link |
| --- | --- |
| 01 | [Race to the Outpost](http://127.0.0.1:8080/?mission=port&level=1) |
| 02 | [Fly Under the Radar](http://127.0.0.1:8080/?mission=valley&level=1) |
| 03 | [Breach the Planet’s Defenses](http://127.0.0.1:8080/?mission=descent&level=1) |
| 04 | [Board the Enemy Ship](http://127.0.0.1:8080/?mission=carrier&level=1) |
| 05 | [Follow the Leader](http://127.0.0.1:8080/?mission=courier&level=1) |
| 06 | [Bring Them Home](http://127.0.0.1:8080/?mission=rescue&level=1) |
| 07 | [Thread the Passes](http://127.0.0.1:8080/?mission=narrows&level=1) |

Change `level=1` to `level=2` or `level=3` for Medium or Hard. The mission keys also identify saved progress.

## Develop and publish

Edit the game in `dist/`. The files that players get also have version stamps and a copy of the complete game for offline play. Scripts make these parts, and Git does not contain them.

| File | Purpose |
| --- | --- |
| `dist/index.html`, `dist/style.css`, `dist/app.mjs` | Page, controls, UI and main loop |
| `dist/flight.mjs`, `dist/navigation.mjs`, `dist/scale.mjs` | Shared flight physics, instruments and layout conversions |
| `dist/gates.mjs` | Gates of Gate circuit and Long circuit: positions, directions and size |
| `dist/keyboard.mjs` | Rule for how a held key moves a stick |
| `dist/gamepad.mjs` | Rules for gamepads and RC transmitters: channels, setup, throttle, buttons and which input flies |
| `dist/missions.mjs` | Mission list, objectives and progression |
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
| `tests/` | Node tests, including simulated flights using stick inputs |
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
