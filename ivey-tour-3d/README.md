# Thomas Ivey's Pro Croquet League

A mobile-first WebGL 2 croquet game with three original lawns. Solo, CPU and local multiplayer run in the browser. Online matches use Netlify Server. Sound preferences, personal bests and League Cup progress stay on the device.

<img src="preview/gameplay.jpg" width="31%" alt="Tom aiming at the first hoop"> <img src="preview/replay.jpg" width="31%" alt="Slow motion replay"> <img src="preview/victory.jpg" width="31%" alt="Winning celebration">

## Play

1. Choose **Play Game**, a mode, a lawn and a hoop width. **Club** is forgiving. **Precision** leaves 38 mm of clearance on each side of a centered ball, uses finer aim adjustments and tracks a separate set of records. Tap anywhere to skip the opening camera move.
2. Drag left or right to aim. The arrows make finer adjustments. The crosshair aligns the shot with the current target or a setup position if the angle is too tight.
3. Hold **Swing**. Keep still for a normal drive or slide your thumb slightly to move the dot on the ball and add spin. Release as the white marker enters the green zone. The meter shows range on open grass. The ring predicts the actual finish, including rebounds from posts. Orange means the ball will go out.
4. Roll the whole ball through the marked hoops in order, from either direction. If the ball stops in an opening, continue through on your next shot. Hit the striped peg to finish. Use the map button for an overhead route.

Tom responds to the result of each stroke. Tap a reaction to skip it. After the ball stops, choose **Pause → Replay last shot** to see the strike in slow motion and follow the ball from the side. You can also watch the winning shot from the results. Replays run a private copy of the shot and never change the score. Replays require WebGL. Both graphics modes show the player reactions. Automatic reactions and the introduction respect reduced motion.

On a keyboard, use the left and right arrows to aim, Space to charge and release, arrow keys while holding Space to adjust spin, B to aim at the other ball, C to recenter, M for the map and Escape to pause.

| Lawn | Hoops | Par |
| --- | ---: | ---: |
| Ivey Manor | 3 | 6 |
| Amber Grove | 4 | 8 |
| Sunset Bay | 5 | 10 |

In solo play, finish all three lawns at par or better at the same hoop width to win the League Cup and equip the golden mallet. In a CPU or two-player round, red goes first. Red and Blue take one shot each in turn, including after clearing a hoop or hitting the other ball. The scoreboard highlights who is playing. Blue swings automatically in Vs CPU. In 2 Players, pass the device when the turn changes. The first ball to finish wins.

### Online head-to-head

Choose **Play game → Online**. **Quick match** pairs two waiting players on Ivey Manor with Club hoops. **Host a private match** lets you choose the course and hoop width. Share the link or six-character code. The guest taps **Join**. Red starts, and the opening stroke alternates on each accepted rematch.

Each device shows both players’ aim, power, contact point, ball paths and strokes. The score panel marks your color. Tap **Taunt** for a shared voice line. Both players must be on the lawn for the next shot. Returning from a pause or a background tab automatically resumes play. Reopen the same tab within two minutes of a disconnect to recover your seat. Leaving through the menu forfeits an active match. Rooms expire after 12 minutes without a game update.

The client sends shot inputs over a same-origin WebSocket. The server verifies the seat, revision and stroke, runs the shared physics, and saves the result in Netlify Blobs before broadcasting it. Both devices animate that stroke locally and adopt the server’s final positions. Only the invite code is shared. The tab keeps its own random seat secret in session storage.

### Soundtrack and celebrations

The first menu tap starts “Sunday Doubles,” an original 32-bar instrumental. **Pause → Music** toggles just the soundtrack. **Sound** mutes everything. Listen for the short chime when the meter enters green. The music drops under shots, dialogue and the crowd.

Each score cycles through **YEAH!**, **BOOM!**, **WOO!** and **NICE!** in a shuffled order, with a different crowd call for each. The final peg adds a second wave of confetti and a louder cheer. Both renderers share the animation. Reduced motion replaces it with a still badge.

To regenerate the stereo MP3s in `public/audio`, run `python3 art/score.py` and `python3 art/cheers.py` with NumPy, SciPy and FFmpeg installed. The normal build uses the checked-in recordings. With the development server running, use `node tests/encore.js` for a full round, `LITE=1` for light graphics and `REDUCE=1` for reduced motion.

### Speech and rivalry scenes

In **Vs CPU**, Thomas faces Preston. Each lawn has its own introduction. Knocking a ball away or going out can trigger a confrontation, and each winner gets a different ending. Tap the screen to skip a scene. During a local head-to-head round, press **Taunt** or T once per turn for a skippable, two-line exchange. Your aim and shot count are preserved. Both local players can use it. Solo keeps Tom’s shot reactions.

Open **Pause → Dialogue & scenes** to choose voices with captions, voices alone, captions alone or silence, and to switch automatic scenes on or off. In either head-to-head mode, the same menu lets you watch all eight scenes. Gameplay waits for a scene to finish. Ordinary remarks play during the action. Reduced motion skips automatic scenes. Both graphics modes animate the 3D cast. Captions stay available if audio is muted or a clip fails.

### Playing for position

- **Aim blue** or **Aim red** lines up a full hit. Adjust the cut angle with the arrows, or drag to aim freely. The shot preview simulates a medium clearance while aiming, then follows the exact power during your swing. Each ball’s dots and ring show its own path and finish. Use the crosshair to return to the hoop.
- **Backspin** (drag down) leaves your ball near contact on close clearances. **Topspin** (drag up) helps it follow through. The grass gradually dissipates the difference.
- **Sidespin** (drag left or right) bends the roll slightly and changes the rebound off a ball or post. Drag diagonally to mix both axes. Farther from center means more spin. Slide back to the starting point for a plain drive. The preview follows the dot and power together. Each shot starts centered.
- Touching the white boundary takes the ball out of play until its next turn. Aim inward from the exit point. The shot counts normally with no extra penalty. An occupied spot moves the returning ball along the line into contact.

This is a short arcade race using a boundary rule adapted from [Golf Croquet rules 6.4–6.7](https://www.croquet.org.uk/?Service=gcRules). The 180 Hz simulation models skid, rolling resistance, rebound and momentum transfer between balls. Both renderers read the same ball orientation, which follows its spin through the whole shot. The low tracking camera follows the roll, with distance and speed shown as it settles. The two players share a rig. Blue wears a blue polo and cap.

## Run locally

Use Node.js 22.12 or later and a modern browser. WebGL 2 enables the full 3D presentation. If it is unavailable, loses its context or draws a blank frame, the game switches to a perspective Canvas 2D view that keeps the current round. To switch manually, open **Pause → Use light graphics**. This lasts for the round. Reload the page to retry WebGL after a graphics failure.

```sh
npm ci
npm run dev
```

The game needs an HTTP server. For a local production preview run `npm run build` and then `npm run preview`.

## Netlify

For the shared site, keep the Netlify base at the repository root. The root netlify.toml builds both games into `public`, preserving the original at `/` and placing this version at `/3d/`.

Online play needs the root `package.json`, lockfile and `netlify/server/index.mjs`. The server handles only `/api/croquet` and scales to one small instance so both sockets share a live room. See [Netlify Server configuration](https://docs.netlify.com/build/server/configuration/) and [WebSockets](https://docs.netlify.com/build/server/real-time/). Keep the repository root as the Netlify base for this setup. Vite dev and preview use the same game server with an in-memory store. Run `node tests/online.js` against Vite for a two-browser round. Add `QUICK=1` to test the queue on an isolated deployment, or `GL=1` to pair WebGL with light graphics.

For a separate static 3D-only site without online matches, use `ivey-tour-3d` as the base directory, build with `npm run build` and publish `dist` relative to that base.

The build uses Netlify's URL variable for absolute Open Graph and Twitter image links. Set SITE_URL to the public origin to override it. The included 1200 × 630 card is at /social.jpg.

For a manual deployment, the contents of `dist` can be uploaded directly or as the supplied static ZIP. A build without a site URL uses root-relative image links. For clients requiring absolute social links, build with your actual domain before zipping.

```sh
SITE_URL=https://your-site.netlify.app npm run build
(cd dist && zip -qr ../pro-croquet-netlify.zip .)
```

## Recording and testing dialogue

The 124 short recordings in `public/voices` ship as static assets. Playing a match needs no ElevenLabs account or API key. The browser loads clips as needed and keeps up to 20 decoded clips cached. The cast uses synthetic stock voices and an original script.

Edit `src/script.js` to change the dialogue. Each entry has a speaker (0 for Thomas, 1 for Preston), voice direction, caption and optional stage action. To replace a take, move the previous MP3 out of `public/voices`. With FFmpeg installed and `ELEVENLABS_API_KEY` set in the local shell, run `node art/voices.js manor-1` to record that take. Omitting the take IDs records all missing files. New recordings consume ElevenLabs credits. Raw takes stay in the ignored `screens/booth` directory. The build never invokes this tool.

The two players share an articulated rig. The shoes drive the lower leg bones, the sleeves and forearms follow an elbow solver, and the hands blend between grips, fists, open palms and pointing poses. Speech amplitude drives the jaw and a frequency estimate shapes the lips. These are approximations, without phoneme timestamps. Stage directions, line delivery and listener timing drive body gestures.

Light graphics uses a software depth buffer to draw lower-detail versions of the same meshes onto the lawn. Emergency panels and baked swings cover the transition after a graphics failure and remain available if the meshes cannot load or draw. Run `node art/stills.js` to refresh those panels after changing the cinematics.

`node tests/dialogue.js` and `LITE=1 node tests/dialogue.js` exercise playback, captions, skipping, pausing, the scuffle and handoff. `node tests/endings.js` plays two rounds through both endings.

## Assets and tests

The title screen uses the playable Tom model with a separate resting pose. Reduced motion keeps the pose still. Run `node art/players.js` after changing the rig to render the loading portrait, fallback animation and swing frames. This requires Playwright Chromium.

Three.js renders Tom, the equipment, turf and flags in real time. The distant scenery uses panoramic image textures blended around each lawn. The face uses front and profile textures fitted to a subdivided mesh. Tom’s swing uses a two-handed grip, separately solved arms and a skinned shirt and trousers. His cheeks, brows, eyelids and lips move with his expression. The camera shifts focus as the player bends into the opening shot. Run `node art/gallery.js` to regenerate the crowd and garden texture from the [gallery master](art/gallery.md). The renderer adapts its resolution to sustained slow frames. See `art/prompts.md` for the built-in imagegen prompts. The new masters include the HD portraits and polo, trousers, turf and the four landscape textures in `art/`. The PNG masters are outside the published folder. Run `npm run art` to rebuild the WebP textures and cover assets, icons and social card.

`npm test` runs the simulation tests. To exercise the UI with a local server running, install Playwright browsers with `npx playwright install chromium webkit`. Use `npm run smoke` for Chromium and `node tests/webkit.js` for WebKit. Run `node tests/turns.js` and `LITE=1 node tests/turns.js` to check successful multiplayer shots, CPU play and the handoff back to Red. Run `node tests/skills.js` and `LITE=1 node tests/skills.js` to test cut previews, a clearance out of bounds and the return shot. Run `node tests/pixel.js` to check scene pixels, idle motion and continued play through simulated graphics failures in Chromium with Pixel emulation. The tests target port 5173 by default. Set URL_TEST to test another local preview. The screenshot scripts write to `screens/`.

To check the stripe moving across the ball during an actual scored shot, run `node tests/drive.js` for WebGL and `LITE=1 node tests/drive.js` for light graphics. Add `CAPTURE=1` to save all frames at 30 simulation frames per second. The test drives a fixed clock and does not measure device performance.

`node tests/reactions.js` checks Precision, skipping a reaction, replaying twice and preserving the score on a mobile viewport. [Visual review notes](GAUNTLET.md) list the reference material and the comparison process.

Font and Three.js licenses are included in `public/licenses`.

On the development Mac running macOS 14, the current Playwright WebKit launcher could not open its frozen browser build. The WebKit test passed using a separate Playwright 1.52 runner with WebKit 18.4. Chromium tests used the pinned project dependency.
