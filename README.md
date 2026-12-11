# vibe snake

A smooth, friendly take on Snake that runs in your browser.

**[Play it in your browser](https://atriaybagur.github.io/vibe-snake/)**

[![vibe snake: a coral snake curling across a plum board toward a mint fruit](docs/preview.png)](https://atriaybagur.github.io/vibe-snake/)

## What makes it nice to play

- **Smooth movement.** The snake glides between cells instead of jumping, at any frame rate.
- **Turns are never lost.** Quick key presses are queued, so "up, then left" really does both. You can't accidentally reverse into yourself.
- **Fair collisions.** Chasing your own tail is allowed, because the tail moves out of the way.
- **It speeds up as you grow.** Each fruit makes the snake a little faster, up to a limit set by the pace you chose.
- **Bonus stars.** Every sixth fruit, a star appears for a few seconds. Catch it for 50 points.
- **Three paces and two edge modes.** Choose Chill, Normal or Fast, and whether the edges wrap around or are solid walls. Each combination keeps its own best score.
- **Works on phones.** Swipe on the board or use the on-screen arrows. Swipes can be chained without lifting your finger.
- **Pauses itself** when you switch tabs or windows.
- Small touches: blinking eyes, a flicking tongue, a bulge that travels down the body after each meal, and synthesized sound effects (no audio files).

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | Arrow keys or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Swipe, or tap the arrows |
| Start, pause, resume | <kbd>Space</kbd> or <kbd>Enter</kbd> (<kbd>P</kbd> and <kbd>Esc</kbd> also pause) | Tap the board to start or resume, ⏸ button to pause |
| Restart | <kbd>R</kbd> | ↻ button |
| Mute | <kbd>M</kbd> | 🔈 button |

## Run it locally

You need [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173/vibe-snake/).

Other scripts:

```bash
npm test          # game-logic unit tests (Vitest)
npm run lint      # ESLint
npm run build     # production build in dist/
```

## How it's built

React 19 and Vite, with the game drawn on a `<canvas>`. No game engine and no CSS framework.

```
src/
  game/
    engine.js       Pure game rules: movement, turn queue, collisions, scoring.
                    No DOM, so it's easy to test.
    engine.test.js  Unit tests for the rules.
    render.js       Draws a game state to the canvas, interpolating between ticks.
    sound.js        Tiny Web Audio sound effects.
  SnakeGame.jsx     The game loop, input (keys, swipes, d-pad), overlays and settings.
  useStored.js      useState that persists to localStorage.
  index.css         All styles.
```

The game advances in fixed ticks. Each animation frame, the renderer draws the snake part-way between the last tick and the current one, so movement is smooth whatever the tick speed or screen refresh rate.

## Deploying

Every push to `main` is checked (lint, tests, build) and then published to GitHub Pages by [the CI workflow](.github/workflows/ci.yml). Pull requests run the same checks without publishing. You can also re-publish by hand from the Actions tab with **Run workflow**.

The site is served at `/vibe-snake/`. If you fork it under another name, change `base` in `vite.config.js` and set **Settings → Pages → Source** to **GitHub Actions**.

## Credits

Typeface: [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque), self-hosted via Fontsource. Icons: [Lucide](https://lucide.dev).

## License

[MIT](LICENSE). The Bricolage Grotesque typeface is licensed separately under the SIL Open Font License.
