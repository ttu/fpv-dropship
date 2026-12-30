# FPV DROPSHIP

Keep your FPV drone muscle memory sharp.

Fly five missions in a retro vector cockpit, practice landing at Kestrel Outpost, run a gate circuit or explore the city and mountains in free flight. The game runs entirely in the browser.

## Graphics

Open **Flight settings → Flight → Graphics**. Each mode keeps the same flight physics, stick rates and input handling. The limits below are frame rate targets. Actual performance depends on your device.

- **Balanced** is the default. It targets up to 60 fps. Analog video keeps grain, tracking faults and ghosting at a reduced resolution.
- **Eco** targets up to 30 fps. It reduces scenery detail and resolution further, and skips the extra ghost image.
- **Full** follows the screen refresh rate and uses the original resolution limits and analog color separation.

For the lightest load, combine Eco with **Video signal → Clean**. Select Balanced for a smoother FPV view on most devices.

## Play offline

Open `fpv-dropship-offline.html` from the extracted folder in a current desktop browser. It includes all five missions and four practice modes. No server, network connection or Node.js installation is needed for this file. Local progress and settings are separate from the website and depend on browser storage for local files. Keep the file in the same location.

On an iPhone or iPad, save the HTML to local storage in Files. Import it into an HTML reader that runs JavaScript, such as Sitecase. A static attachment preview can only show opening instructions. When the game is running, the mission name and terrain appear and you can tap the list beside Launch. Storage restrictions may prevent settings and progress from persisting.

For browser caching, open the hosted game over HTTPS or on localhost while online. Check **Flight settings → Flight → Offline play** for **Ready offline**. Open the same URL or a bookmarked mission in that browser when disconnected. If you add the game to your home screen, launch it once online from its icon and check the status there too. Clearing site data removes the offline copy. You can also download the HTML file from the same settings while online.

## Run locally

Use Node.js 22 or later with npm. The game has no package dependencies, so you can start it without `npm install`. Run these commands from the folder containing this README.

```sh
npm start
```

Open [the local game](http://127.0.0.1:8080/) in a modern browser. Press Ctrl+C in the terminal to stop the server. If the port is busy, use `PORT=8081 npm start` on macOS or Linux.

For development, serve the modules in `dist/` over HTTP. With Python 3 you can also run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`.

## Keep the Git history

The extracted project is already a Git repository on `main`. Keep the hidden `.git` directory when moving it. The first 37 commits preserve the original history through version 37 (`2b0cf44`). The export commit adds the local tools and documentation and removes the hosting manifest from the working tree. The old project ID remains in earlier commits. No remote is configured.

Check the repository from the extracted folder.

```sh
git status
git log --oneline -3
git remote -v
```

To push the history to your own Git host, create an empty repository without an initial README, license or .gitignore. Replace the example URL below with the clone URL for that repository.

```sh
git remote add origin git@github.com:YOUR-ACCOUNT/fpv-dropship.git
git push -u origin main
```

For a new private repo using the GitHub CLI, you can instead run `gh repo create fpv-dropship --private --source=. --remote=origin --push` from this folder. This creates a repository in the authenticated account and pushes the history.

## Fly

| Control | Action |
| --- | --- |
| W / S | Raise or lower throttle |
| A / D | Yaw left or right |
| Arrow keys | Pitch and roll |
| Shift | Faster rotation |
| Space | Launch, pause or resume |
| R | Reset flight |

Use the on-screen sticks for touch control. Flight settings include stick mode, rates, camera tilt and video signal. Settings, completed missions and best times are stored in the browser for each site address. A local copy starts with its own progress.

In **Flight settings → Top speed**, Standard gives about 80 km/h in level flight at the default thrust setting. Original gives about 142 km/h. The extra drag builds above 50 km/h. Wind, dives and power settings can change the measured speed. Switching presets restarts the flight.

### Landing practice

[Easy Kestrel](http://127.0.0.1:8080/?mission=pad&level=1) starts directly above the H at 4.5 m on Standard. With default settings, ease throttle from 32% to 29% and hold. Leave pitch and roll centered. The HUD adapts the suggested throttle to your hover setting.

In mission 3, touch down inside Pad 07 with any hull remaining. The radar turns green over the pad when the ship can survive the current descent rate. A hard touchdown can still damage or destroy the hull. Surviving with even 1% hull completes the mission immediately. The display shows descent and drift in m/s.

At Kestrel, the radar turns green when position, tilt, descent rate and horizontal speed meet the practice limits. After a rough touchdown in practice, climb above 1 m and try again. A slow hit on the Wayfarer hatch lets you back away and make another run. Resetting restores the hull.

### City Free Flight

Open [City Free Flight](http://127.0.0.1:8080/?mission=city) or select it under Practice. The first bridge has 8.44 m of clearance on Standard and 15 m on Original. The city extends in all horizontal directions. Try the narrow service alleys, the gap between the two elevated roads, and the skybridges high above the avenues. The flight area extends to 350 m above street level.

A block is 40.5 m long on Standard and 72 m on Original. Both take about 1.82 seconds to pass at top speed. All five missions and four practices use the same scale for scenery, collision geometry and distances.

### Course scale

Standard uses 0.5625 metres per layout unit. Original uses 1 metre per layout unit. The drone retains its physical size, gravity, thrust and stick rates. The HUD uses actual flight metres throughout the approach, including the orbital section at Sable. On Standard, the Shadow Pass radar ceiling is 11.25 m on Easy and 8.44 m on Medium and Hard. On Original, it is 20 m and 15 m respectively. Sable keeps the lower ceiling on every difficulty. Gate circuit best times are stored separately for each preset.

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

Change `level=1` to `level=2` or `level=3` for Medium or Hard. The mission keys also identify saved progress.

## Develop and publish

Edit the game in `dist/`. The generated file `dist/offline.json` contains a copy of the complete game. Keep it tracked in Git.

| File | Purpose |
| --- | --- |
| `dist/index.html`, `dist/style.css`, `dist/app.mjs` | Page, controls, UI and main loop |
| `dist/flight.mjs`, `dist/navigation.mjs`, `dist/scale.mjs` | Shared flight physics, instruments and layout conversions |
| `dist/missions.mjs` | Mission list, objectives and progression |
| `dist/meridian.mjs`, `dist/defence.mjs`, `dist/descent.mjs`, `dist/boarding.mjs`, `dist/courier.mjs` | Mission logic and routes |
| `dist/contact.mjs`, `dist/impact.mjs` | Collision response, hull damage and terminal effects |
| `dist/urban.mjs` | City blocks, towers, bridge spans and collision geometry |
| `dist/view.mjs`, `dist/terrain.mjs`, `dist/video.mjs` | World rendering, terrain and analog video |
| `dist/sw.js`, `dist/install.js`, `dist/manifest.json` | Browser offline cache, readiness and download UI, installation metadata |
| `scripts/portable.mjs`, `scripts/version.mjs` | Self-contained HTML export and versioned assets |
| `tests/` | Node tests, including simulated flights using stick inputs |
| `e2e/` | Browser tests that open and launch every mission |

Run `npm install` once to get the development tools. After editing, run `npm run format` to format the code and `npm run lint` to find mistakes. `npm run e2e` opens every mission in a browser. It needs `npx playwright install chromium` once.

After editing game files, run `npm run offline` to refresh the versioned assets, offline cache and standalone HTML. Commit changes under `dist/` including the generated offline JSON. The standalone HTML in the project root is ignored by Git and can be rebuilt with the same command after cloning or applying a patch. Run `npm test` to verify the game and offline behavior. Restart the local server after adding new files.

GitHub Actions runs the tests on every pull request and every push to `main`. It also checks that the generated files are current and that the history has no secrets.

Cloudflare Workers Builds serves `dist/` as static files ([`wrangler.jsonc`](wrangler.jsonc)). Each pull request gets a preview URL in a bot comment, in the form `https://<id>-fpv-dropship.tomi-tuhkanen.workers.dev`.

To deploy somewhere else, publish only the contents of `dist/` on a static host with JavaScript MIME support for `.mjs`. Keep the repository root and `.git` outside the public directory. A Git push alone does not update the original hosted game.

## License

[MIT](LICENSE) © 2026 Tomi Tuhkanen
