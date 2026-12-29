# Development and verification

This project verifies the installed `@lewismoten/gamemaker-sandbox-engine` npm package from a separate Vite application. See the [README](../README.md) for setup.

For fixture development and browser checks, install development dependencies with `npm ci`. The engine and tools are installed from npmjs.org.

## Verify the package integration

These commands use the installed npm package and committed game data without requiring another source checkout:

```sh
npm run check
npm run build
npm run check:release
npm run check:guidance
npm run check:music
npm run check:isolation
npm run check:archives
npm run check:loading
npm run check:buttons
npm run check:launch
npm run check:watch
```

`check:loading` and `check:launch` run regressions for download recovery, folder limits, launch cleanup and overlay focus without a browser server. `check:buttons` checks held inputs and uses a browser on port 6114 to check Tab navigation in Play and Watch Teddy, keyboard activation, and simultaneous touches in Play. `check` typechecks the application. `build` typechecks and builds it with Vite. The browser checks use Playwright's bundled Chromium. Checks using the shared `scripts/page-check.mjs` helper, including `check:watch` and `check:buttons`, require the Chromium browser and headless shell matching the installed `playwright-core` version. After `npm ci`, install them with `npx playwright-core install chromium`.

- `check:release` builds into a temporary directory and previews it on port 6120. Public page controls play the complete shipped demonstration, check the mobile finale, and start a new game. It checks for missing assets and browser errors, removes the scratch build, and stops its server.
- `check:guidance` uses port 6111. It checks each level's guidance text, the road atlas (one entry per level) and the tip on a phone after continuing at the hill.
- `check:browser` uses port 6110. It plays the hill with the real keyboard in the browser engine: the 20 mph climb, the crest scene change, the 30 mph descent and the start of the next chapter, reading the engine's world every frame.
- `check:axe` uses ports 6115 to 6118. axe-core at 1440 and 390, light and dark, and no sideways scroll at 390.
- `check:archives` uses a scratch production server on port 6119. It checks the ZIP download, single-file bundled loading with loose game requests blocked, ZIP/SFX imports, keyboard access, and accessibility at 1440/390 in light/dark settings.
- `check:watch` uses port 6113. It rejects empty, incomplete, and missing recordings in otherwise valid ZIPs and retries Watch with corrected download bytes. With the engine clock at 10×, it checks title-button releases during replay and an early Escape. The full tour releases Hop at tick 2, blurs the window, and applies live Right inputs, requiring zero button injections during replay. It checks the finale and requires Enter to dismiss the first results card before its timeout, then finishes the closing screens.
- `check:music` uses port 6112. It checks muted intros, level songs, current-track resume, the saved setting, and audible barks while music is off.

The checks use their own servers and leave the maintainer’s port 5173 server alone.

## Rebuild or inspect the fixture

All commands work from this repository alone. Generic development APIs come from the `@lewismoten/gamemaker-sandbox-tools` devDependency; game-specific content is copied into `assets/source/`. Browser playback uses `@lewismoten/gamemaker-sandbox-engine` and the runtime `@lewismoten/gamemaker-sandbox-archives` package to unpack the committed `public/hypothesis.zip`.

```sh
npm run build:art
npm run build:zip
npm run build:game
npm run check:game
npm run check:browser
```

`build:zip` creates the downloadable `public/hypothesis.zip` from the generated game files, instructions, license, and notices, using a fixed DOS timestamp and sorted entries. `build:game` also runs this step. `build:art` renders the landing page’s worn CitiCar. `build:game` writes the native DOS files to `public/game/`. These generated files are committed with their source. The toolkit is needed only when running development scripts.

`check:game` validates the fixture with the headless reference simulation from the tools package. It checks the scene graph, the garage door and its pickups, the three car speeds (20, 25 and 30 mph) with their speedometers, the stripe palette swaps, the timed turtle crossing, text and animation limits, and the shipped recording, which must win without losing a try and use only arrows, Space and Enter, one key at a time. `check:speed` runs just the speed measurements.

`npm run check:browser` opens one 1280 × 900 Chromium page on port 6110. It continues from the uphill checkpoint, holds Right for the climb, checks the speed change at the crest, and drives downhill until the next chapter starts. Run `npm run check:axe` for accessibility checks at 390 × 800 and 1440 × 900 in light and dark themes.

Use `npm run record:demo` to save a headless recording to `assets/teddy-tour.rec`. Run `npm run build:game` to include it in the game download.

## Source map

| Path                                              | Purpose                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| `src/game-files.ts`                               | Fetch the game ZIP and unpack bundled or selected archives into engine files. |
| `scripts/build-zip.ts`                            | Create the game distribution ZIP with the archives package.                   |
| `src/main.ts`                                     | Load game files and run the npm engine; connect page controls and status.     |
| `src/chapters.ts`                                 | Level names, goals, entrances, doors, and guidance.                                |
| `src/checkpoint.ts`                               | Remember a validated level entrance.                                        |
| `src/road-guide.ts`                               | Experiment log and contextual hints.                                              |
| `src/music-control.ts`                            | Persistent music preference independent of effects.                           |
| `scripts/build-game.ts`                           | Build the complete native game and its scene graph.                           |
| `scripts/hypo-art.ts`                             | Palettes, the stripe palette-swap car and the speedometer drawing.            |
| `scripts/hypo-car.ts`                             | The 20, 25 and 30 mph car characters, each carrying its own speedometer.      |
| `scripts/hypo-driveway.ts`                        | Level 1: four-way Teddy, pickups and the garage door.                         |
| `scripts/hypo-street.ts`                          | Level 2: the flat street and the timed turtle crossing.                       |
| `scripts/hypo-hill.ts`                             | Level 3: the hill, sheared along the car's path, with the 20 and 30 mph cars. |
| `scripts/hypo-cards.ts`                           | Title, level and results cards; intro, garage and results cartoons.           |
| `scripts/check-speed.ts`                          | Measures the three speeds in the headless simulation and the crest link.      |
| `scripts/record-demo.ts`                          | Plays the game headless and saves the shipped `.REC` demonstration.           |
| `scripts/music.ts`                                | Original level and ending themes.                                           |

`assets/gwinn-door.voc`, `assets/teddy-bark.voc`, and `assets/teddy-yawn.voc` are short edits of Lewis Moten’s recordings. Gwinn cheers when Teddy opens a car door, Teddy barks at balloon dogs, and his yawn plays during a nap.

See [Game data and engine techniques](engine-techniques.md) for implementation details and [NOTICE.md](../NOTICE.md) for credits.

## Development toolkit

The toolkit is a development dependency (`^3.1.0`) installed from npmjs.org. The project's `.npmrc` routes the `@lewismoten` scope to `https://registry.npmjs.org/`, and the lockfile records the published download URL and integrity checksum. No GitHub Packages login is needed for this setup.

```sh
npm ci
```

The toolkit's source is maintained in Game-Maker: Sandbox Edition; rebuilding or publishing that package is separate from building this consumer. Package tarballs are not committed here.

`npm run check:isolation` copies this project into a temporary consumer with no sibling repository, runs a fresh `npm ci`, rebuilds the game and art, runs native checks and typechecking, and compares every public file byte. It removes the installed tools package before building the browser application and rejects any tools-package module in the runtime graph. The scratch installation is removed afterwards.

See [copied-content provenance](../assets/source/README.md) for the game-specific source assets and their license.

To verify a future toolkit candidate, supply its tarball from outside this repository:

```sh
npm run check:isolation -- --tools-package /path/to/gamemaker-sandbox-tools.tgz
```

This overrides the dependency only in the temporary consumer; the project manifest and lockfile continue to use the registry version.

## Archive package release

`@lewismoten/gamemaker-sandbox-archives` is a runtime dependency (`^3.1.0`); it contains no development tools. Its source package and `archives-v3.1.0` release workflow live in Game-Maker: Sandbox Edition. Publish that package to the consumer's configured registry before a normal fresh installation. Until that first release, use the separately supplied npm candidate outside the repository:

```sh
npm install --no-save --package-lock=false /path/to/gamemaker-sandbox-archives.tgz
npm run check:isolation -- --archives-package /path/to/gamemaker-sandbox-archives.tgz
```

The candidate override changes only the scratch consumer. No npm tarballs are committed. `public/hypothesis.zip` is the intended game distribution asset and is committed with the game builder. Its files can also be unpacked by ordinary ZIP utilities.
