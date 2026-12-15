# Thomas Ivey's Pro Croquet League

A mobile-first WebGL 2 croquet game with three original lawns. The game runs entirely in the browser. Sound preferences, personal bests and League Cup progress stay on the device.

<img src="preview/gameplay.jpg" width="31%" alt="Tom aiming at the first hoop"> <img src="preview/replay.jpg" width="31%" alt="Slow motion replay"> <img src="preview/victory.jpg" width="31%" alt="Winning celebration">

## Play

1. Choose **Play Game**, a mode, a lawn and a hoop width. **Club** is forgiving. **Precision** leaves 38 mm of clearance on each side of a centered ball, uses finer aim adjustments and tracks a separate set of records. Tap anywhere to skip the opening camera move.
2. Drag left or right to aim. The arrows make finer adjustments. The crosshair aligns the shot with the current target or a setup position if the angle is too tight.
3. Hold **Swing** and release as the white marker enters the green zone. The ring shows stopping distance on open grass. The line indicates the shooting direction, so watch for balls, rails and posts.
4. Roll the whole ball through the marked hoops in order, from either direction. If the ball stops in an opening, continue through on your next shot. Hit the striped peg to finish. Use the map button for an overhead route.

Tom responds to the result of each stroke. Tap a reaction to skip it. After the ball stops, choose **Pause → Replay last shot** to see the strike in slow motion and follow the ball from the side. You can also watch the winning shot from the results. Replays run a private copy of the shot and never change the score. Replays and reactions use WebGL. Automatic reactions and the introduction respect reduced motion.

On a keyboard, use the left and right arrows to aim, Space to charge and release, M for the map and Escape to pause.

| Lawn | Hoops | Par |
| --- | ---: | ---: |
| Ivey Manor | 3 | 6 |
| Amber Grove | 4 | 8 |
| Sunset Bay | 5 | 10 |

In solo play, finish all three lawns at par or better at the same hoop width to win the League Cup and equip the golden mallet. In a CPU or two-player round, red goes first. Red and Blue take one shot each in turn, including after clearing a hoop or hitting the other ball. The scoreboard highlights who is playing. Blue swings automatically in Vs CPU. In 2 Players, pass the device when the turn changes. The first ball to finish wins.

These are short arcade rules with wider hoops and bankable boundaries. The 180 Hz simulation models skid, rolling resistance, rebound and momentum transfer between balls. Both renderers read the same ball orientation, which follows its spin through the whole shot. The low tracking camera follows the roll, with distance and speed shown as it settles. The two players share a rig. Blue wears a blue polo and cap.

## Run locally

Use Node.js 22.12 or later and a modern browser. WebGL 2 enables the full 3D presentation. If it is unavailable, loses its context or draws a blank frame, the game switches to a perspective Canvas 2D view that keeps the current round. To switch manually, open **Pause → Use light graphics**. This lasts for the round. Reload the page to retry WebGL after a graphics failure.

```sh
npm ci
npm run dev
```

The game needs an HTTP server. For a local production preview run `npm run build` and then `npm run preview`.

## Netlify

For the shared site, keep the Netlify base at the repository root. The root netlify.toml builds both games into `public`, preserving the original at `/` and placing this version at `/3d/`.

For a separate 3D-only site, use `ivey-tour-3d` as the base directory, build with `npm run build` and publish `dist` relative to that base.

The build uses Netlify's URL variable for absolute Open Graph and Twitter image links. Set SITE_URL to the public origin to override it. The included 1200 × 630 card is at /social.jpg.

For a manual deployment, the contents of `dist` can be uploaded directly or as the supplied static ZIP. A build without a site URL uses root-relative image links. For clients requiring absolute social links, build with your actual domain before zipping.

```sh
SITE_URL=https://your-site.netlify.app npm run build
(cd dist && zip -qr ../pro-croquet-netlify.zip .)
```

## Assets and tests

The title screen uses the playable Tom model with a separate resting pose. Reduced motion keeps the pose still. Run `node art/players.js` after changing the rig to render the loading portrait, fallback animation and swing frames. This requires Playwright Chromium.

Three.js renders Tom, the equipment, turf and flags in real time. The distant scenery uses panoramic image textures blended around each lawn. The face uses front and profile textures fitted to a subdivided mesh. Tom’s swing uses a two-handed grip, separately solved arms and a skinned shirt and trousers. His cheeks, brows, eyelids and lips move with his expression. The camera shifts focus as the player bends into the opening shot. Run `node art/gallery.js` to regenerate the crowd and garden texture from the [gallery master](art/gallery.md). The renderer adapts its resolution to sustained slow frames. See `art/prompts.md` for the built-in imagegen prompts. The new masters include the HD portraits and polo, trousers, turf and the four landscape textures in `art/`. The PNG masters are outside the published folder. Run `npm run art` to rebuild the WebP textures and cover assets, icons and social card.

`npm test` runs the simulation tests. To exercise the UI with a local server running, install Playwright browsers with `npx playwright install chromium webkit`. Use `npm run smoke` for Chromium and `node tests/webkit.js` for WebKit. Run `node tests/turns.js` and `LITE=1 node tests/turns.js` to check successful multiplayer shots, CPU play and the handoff back to Red. Run `node tests/pixel.js` to check scene pixels, idle motion and continued play through simulated graphics failures in Chromium with Pixel emulation. The tests target port 5173 by default. Set URL_TEST to test another local preview. The screenshot scripts write to `screens/`.

To check the stripe moving across the ball during an actual scored shot, run `node tests/drive.js` for WebGL and `LITE=1 node tests/drive.js` for light graphics. Add `CAPTURE=1` to save all frames at 30 simulation frames per second. The test drives a fixed clock and does not measure device performance.

`node tests/reactions.js` checks Precision, skipping a reaction, replaying twice and preserving the score on a mobile viewport. [Visual review notes](GAUNTLET.md) list the reference material and the comparison process.

Font and Three.js licenses are included in `public/licenses`.

On the development Mac running macOS 14, the current Playwright WebKit launcher could not open its frozen browser build. The WebKit test passed using a separate Playwright 1.52 runner with WebKit 18.4. Chromium tests used the pinned project dependency.
