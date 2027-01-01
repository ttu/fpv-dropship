# FPV DROPSHIP

Keep your FPV drone muscle memory sharp.

Fly missions in a retro vector cockpit, practice landing on a pad, run a gate circuit or explore the city, the harbor and the mountains in free flight. The game runs entirely in the browser.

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

On a computer, you can also download the game as one file. Choose **Flight settings → App → Download offline game**, or build the file with `npm run offline`. Open `fpv-dropship-offline.html` in a current browser. It includes all missions and practice modes, and needs no server, network connection or Node.js. Its progress and settings are separate from the website and depend on browser storage for local files. Keep the file in the same location.

## Run locally

Use Node.js 22 or later with npm. The game has no package dependencies, so you can start it without `npm install`. Run these commands from the folder containing this README.

```sh
npm start
```

Open [the local game](http://127.0.0.1:8080/) in a modern browser. Press Ctrl+C in the terminal to stop the server. If the port is busy, use `PORT=8081 npm start` on macOS or Linux.

For development, serve the modules in `dist/` over HTTP. With Python 3 you can also run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`.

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

- Missions 01 to 04, mission 06 and Landing practice score the fastest successful time. Gate circuit scores the fastest lap.
- Follow the Leader scores the longest time before the flight ends. A crash counts.
- Free flight scores points. A crash, leaving the flight area, a reset or choosing another flight ends the flight, and its points always count. All difficulty levels share one list.
- City Free Flight has no score.

In Free flight and Harbor Free Flight, each metre flown earns (10 − distance in m) × (speed in km/h ÷ 100) points. The distance goes to the nearest surface in any direction, so a mountainside counts like flat ground. ALT still shows the height above the ground. You earn no points at 10 m or more from every surface, below 20 km/h, or while the drone touches a surface and for a moment after.

Each flight, level, top speed and time scale has its own scores. The game keeps the latest 50 of each, and also the current bests. A best lap from an older version has no date, so it counts only as best ever.

### Landing practice

[Landing practice on Easy](http://127.0.0.1:8080/?mission=pad&level=1) starts in a level hover at 3.9 m, with the pad 42 m ahead on Standard. Medium and Hard start farther away and to one side. Pitch forward to fly to the pad, and pitch back to brake. Close to the pad, it leaves the picture and the radar shows it. When you hover over the H with default settings, ease throttle to 29% and hold. Leave pitch and roll centered. The HUD adapts the suggested throttle to your hover setting.

In mission 3, touch down inside Pad 07 with any hull remaining. The radar turns green over the pad when the ship can survive the current descent rate. A hard touchdown can still damage or destroy the hull. Surviving with even 1% hull completes the mission immediately. The display shows descent and drift in m/s.

In Landing practice, the radar turns green when position, tilt, descent rate and horizontal speed meet the limits for the level. After a rough touchdown in practice, climb above 1 m and try again. A slow hit on the Wayfarer hatch lets you back away and make another run. Resetting restores the hull.

### City Free Flight

Open [City Free Flight](http://127.0.0.1:8080/?mission=city) or select it under Practice. The first bridge has 8.4 m of clearance on Standard and 15 m on Original. The city extends in all horizontal directions. Try the narrow service alleys, the gap between the two elevated roads, and the skybridges high above the avenues. The flight area extends to 350 m above street level.

A block is 40.5 m long on Standard and 72 m on Original. Both take about 1.82 seconds to pass at top speed. All six missions and five practices use the same scale for scenery, collision geometry and distances.

### Harbor Free Flight

Open [Harbor Free Flight](http://127.0.0.1:8080/?mission=harbor) or select it under Practice. It is one fixed place, about 600 m across on Standard. The flight starts in an avenue between tall buildings and leads out over the water. Tall bridges cross open water, and a raised train track runs from south to north. In the west, a small canyon runs between rocky hills, with bridges from rim to rim. The flight area ends about 310 m from the center on Standard, and at a height of 350 m. The game shows a warning first. Points also count the distance to roofs, walls, bridges and all other solid objects.

### Bring Them Home

Fly from the clinic to a patient in the city and back, one patient at a time. To take a patient aboard or hand one over, stay in the circle for 3 seconds. You can hover or land. The count pauses when you leave the circle, or when you are too high or too fast.

| Level | Patients | Time for each | Circle radius | Height below | Speed at most |
| --- | --- | --- | --- | --- | --- |
| Easy | 1 | 3:00 | 9 m | 8.4 m | 5 m/s |
| Medium | 2 | 2:00 | 7.3 m | 6.7 m | 4 m/s |
| Hard | 3 | 1:45 | 5.6 m | 5 m | 3 m/s |

The distances are for Standard. The time of a patient runs until the clinic. An amber light marks the patient, and a green light marks the clinic when a patient is aboard.

### Course scale

Standard uses 0.5625 metres per layout unit. Original uses 1 metre per layout unit. The drone retains its physical size, gravity, thrust and stick rates. The HUD uses actual flight metres throughout the approach, including the orbital section at Sable. On Standard, the Shadow Pass radar ceiling is 11.2 m on Easy and 8.4 m on Medium and Hard. On Original, it is 20 m and 15 m respectively. The game rounds distance limits down to one decimal. Sable keeps the lower ceiling on every difficulty. Scores are stored separately for each preset.

Mission timers and patrol windows are unchanged. Moving ships traverse their scaled routes on the original schedule. On Standard, the flying start in Follow the Leader matches the courier on the opening straight. The controller has full authority from launch.

### Meridian wind

On Standard, strong winds over the valley start building at 45 m above the launch reference and reach full strength at 72 m. On Original, these heights are 80 m and 128 m. Local turbulence also depends on proximity to the slopes and height relative to the nearest summit. Follow the cyan marker between the peaks.

### Campaign links

| Mission | Local link |
| --- | --- |
| 01 | [Race to Meridian](http://127.0.0.1:8080/?mission=port&level=1) |
| 02 | [Fly Under the Radar](http://127.0.0.1:8080/?mission=valley&level=1) |
| 03 | [Breach Sable’s Defenses](http://127.0.0.1:8080/?mission=descent&level=1) |
| 04 | [Board the Wayfarer](http://127.0.0.1:8080/?mission=carrier&level=1) |
| 05 | [Follow the Leader](http://127.0.0.1:8080/?mission=courier&level=1) |
| 06 | [Bring Them Home](http://127.0.0.1:8080/?mission=rescue&level=1) |

Change `level=1` to `level=2` or `level=3` for Medium or Hard. The mission keys also identify saved progress.

## Develop and publish

Edit the game in `dist/`. The generated file `dist/offline.json` contains a copy of the complete game. Keep it tracked in Git.

| File | Purpose |
| --- | --- |
| `dist/index.html`, `dist/style.css`, `dist/app.mjs` | Page, controls, UI and main loop |
| `dist/flight.mjs`, `dist/navigation.mjs`, `dist/scale.mjs` | Shared flight physics, instruments and layout conversions |
| `dist/keyboard.mjs` | Rule for how a held key moves a stick |
| `dist/gamepad.mjs` | Rules for gamepads and RC transmitters: channels, setup, throttle, buttons and which input flies |
| `dist/missions.mjs` | Mission list, objectives and progression |
| `dist/meridian.mjs`, `dist/defence.mjs`, `dist/descent.mjs`, `dist/boarding.mjs`, `dist/courier.mjs`, `dist/rescue.mjs` | Mission logic and routes |
| `dist/settings.mjs` | Default settings, their limits and the check of saved settings |
| `dist/points.mjs` | Rule for the points in Free flight and Harbor Free Flight |
| `dist/scores.mjs` | Rules for scores: which count, the bests, the limit, the check of saved scores and erasing |
| `dist/bounds.mjs` | Limits of the flight area and the warning before them |
| `dist/contact.mjs`, `dist/impact.mjs` | Collision response, hull damage and terminal effects |
| `dist/urban.mjs` | City blocks, towers, bridge spans and collision geometry |
| `dist/harbor.mjs` | Harbor layout, canyon hills and collision geometry |
| `dist/scenery.mjs` | Far-to-near drawing order for the harbor |
| `dist/view.mjs`, `dist/terrain.mjs`, `dist/video.mjs` | World rendering, terrain and analog video |
| `dist/sw.js`, `dist/install.js`, `dist/manifest.json` | Browser offline cache, readiness and download UI, install steps, installation metadata |
| `scripts/portable.mjs`, `scripts/version.mjs` | Self-contained HTML export and versioned assets |
| `scripts/og-image.mjs` | Draws `dist/og-image.jpg`, the picture for shared links |
| `tests/` | Node tests, including simulated flights using stick inputs |
| `e2e/` | Browser tests that open and launch every mission and use the held keys, fake controllers, the Scores page, the points and the install steps |

Run `npm install` once to get the development tools. After editing, run `npm run format` to format the code and `npm run lint` to find mistakes. `npm run e2e` opens every mission in a browser. It needs `npx playwright install chromium` once.

After editing game files, run `npm run offline` to refresh the versioned assets, offline cache and standalone HTML. Commit changes under `dist/` including the generated offline JSON. The standalone HTML in the project root is ignored by Git and can be rebuilt with the same command after cloning or applying a patch. Run `npm test` to verify the game and offline behavior. Restart the local server after adding new files.

GitHub Actions runs the tests on every pull request and every push to `main`. It also checks that the generated files are current and that the history has no secrets.

Cloudflare Workers Builds serves `dist/` as static files ([`wrangler.jsonc`](wrangler.jsonc)). A push to `main` updates the live game at [fpvdropship.app](https://fpvdropship.app). Each pull request gets a preview URL in a bot comment, in the form `https://<id>-fpv-dropship.tomi-tuhkanen.workers.dev`.

To deploy somewhere else, publish only the contents of `dist/` on a static host with JavaScript MIME support for `.mjs`. Keep the repository root and `.git` outside the public directory.

## Contact

FPV Dropship is free and open source. Bug reports, ideas and new features are welcome.

- Code and issues: [github.com/ttu/fpv-dropship](https://github.com/ttu/fpv-dropship)
- Email: [help@fpvdropship.app](mailto:help@fpvdropship.app?subject=FPV%20Dropship%20feedback)

The game shows the same information in **Flight settings → About**.

## License

[MIT](LICENSE) © 2026 Tomi Tuhkanen
