# Thomas Ivey's Pro Croquet League

A web-based, mobile-first 3D croquet game with PlayStation-era graphics: low-res rendering,
wobbly vertex snapping, affine texture warping, 15-bit dithered colour, Gouraud lighting and fog.
Plain static files with no build step, ready for Netlify.

![og image](public/img/og-image.png)

![screens](docs/screens.png)

## Play

- **The League**: a career across 9 venues in 3 tiers, from the Pemberton Vicarage garden party
  to a Grand Final against the Commissioner himself, **Thomas Ivey**, on his own lawn at sunset.
  Each event has 3 stars to earn.
- **Exhibition**: any character vs any rival on any lawn, in 3-, 6- or 12-hoop games.
- **2 Player**: pass-and-play on one device.
- **Hoop Drill**: run every hoop and peg out in the fewest strokes. Best scores are saved.

### Controls
| | Touch | Keyboard |
|---|---|---|
| Aim | drag left/right on the lawn, ◀ ▶ to fine-tune | ← → (Shift = fine) |
| Swing | pull down on the mallet pad, release to strike | hold Space, release |
| Croquet shot | STOP / DRIVE / ROLL, SPLIT | 1 / 2 / 3 |
| Camera | CAM | C |
| Fast-forward | tap while balls roll | Enter |

Pull the pad **straight**. A crooked pull pushes the ball off line, just like a crooked swing.

## The croquet

- **Ball physics** (`public/js/physics.js`): 92 mm balls and a solid-sphere slide→roll transition,
  so a struck ball skids, then rolls at 5/7 of its speed. Lawn pace comes from rolling resistance,
  and each venue has gentle undulation ("borrow"). Topspin carries through collisions, which
  gives follow-through after a roquet and realistic stop/drive/roll croquet shots. Iron hoop
  uprights rattle, plus a centre peg and boundary boards.
- **Rules** (`public/js/match.js`): single-ball Association-style croquet. Hoops must be run in
  order and direction: enter from the playing side and clear the back. Running a hoop earns a
  continuation stroke. A roquet takes croquet, then one continuation. Each ball can be roqueted
  once per hoop. Balls off the lawn go back on the yard-line. Peel your opponent through their
  hoop by accident. Hit the peg as a rover to win.
- **AI** (`public/js/ai.js`): Monte-Carlo shot search over the real physics, then robustness checks
  with simulated swing error, then human-like execution error scaled by each rival's skill.

## Run locally

```sh
cd public && python3 -m http.server 8080
# open http://localhost:8080
```

## Deploy to Netlify

Connect the repo. `netlify.toml` publishes `public/` and runs `tools/netlify-build.cjs`, which
turns the og:image URL into an absolute one using Netlify's `$URL`. The site is also an
installable, offline-capable PWA.

## Regenerating art

`node tools/make-assets.cjs` (needs Playwright) renders the game headlessly to produce
`img/og-image.png`, the app icons and `favicon.ico`.

`node tools/simtest.mjs <venue> <skillA> <skillB>` runs headless AI-vs-AI matches for balancing.

---
Three.js (MIT) is vendored in `public/vendor`. Fonts: Russo One and VT323 (SIL OFL).
