# Collider 118

A one-button timing game built with strict TypeScript, Vite, Three.js, GLSL, SVG and Web Audio. All in-game geometry, lighting, particles and sounds are procedural.

## Play

Download [Collider-118.html](./Collider-118.html) and open the saved file in a WebGL 2 browser, or use the local servers below. The standalone game works offline.

Start with Space, Enter or the orange button. Lock the left needle in green, then do the same on the right. A single miss gives one rescue pass. A second miss ends the run. Gold center hits count as resonances. The question mark opens instructions and records, and pauses the game.

## Develop

Use Node.js 22.17 or newer with npm. Install Google Chrome for the browser tests.

```sh
git clone https://github.com/mikesmnx/collider-118.git
cd collider-118
npm ci
npm run dev
```

Open [the desktop game](http://127.0.0.1:5118/) for live updates while editing. Vite listens only on this computer.

### Playtest on a phone

1. Connect the computer and phone to the same trusted Wi-Fi.
2. In a second terminal run `npm run mobile`. Open the printed HTTP address on the phone in Safari or Chrome.
3. After edits, run `npm run build` in another terminal and refresh the phone. Stop each server with Ctrl+C.

The phone preview serves only the standalone game on port 5119 to devices on the selected subnet. If multiple adapters are available, choose the computer's Wi-Fi IPv4 address with `npm run mobile -- <IPv4>`. Guest networks may block connections between devices. Records are separate for each browser and address.

### Local checks

| Command | Result |
| --- | --- |
| `npm test` | Runs engine tests, builds the game and runs the Chrome checks. |
| `npm run test:unit` | Checks timing boundaries, rescue outcomes, victory and replay. |
| `npm run build` or `npm run offline` | Type-checks and rebuilds both `dist/` and `Collider-118.html`. |
| `npm run test:browser` | Builds and checks all stages, saved records, touch controls and phone rotation in Chrome. |
| `npm run preview` | Previews the latest `dist/` build locally. |

Track tasks and playtest findings in [GitHub Issues](https://github.com/mikesmnx/collider-118/issues). Reference the issue number in related commits. Run `npm test` before committing and include the rebuilt `Collider-118.html` with game changes. Keep `dist/`, local captures and dependencies out of Git.

## Tuning

Stage data lives in src/elements.ts. Targets and widths are degrees across the semicircle. Sweep time is the duration of a one-way pass in milliseconds. Each rescue takes one pass at 1.15 times the stage duration. The 18 ms grace window applies at each boundary, in either direction. A resonance requires a hit within 3 degrees of center or a quarter of the target width, whichever is smaller.

The run clock starts with the first load and stops at the last successful lock or failure. Hidden tabs and the help dialog pause the clock. Best element means the last element synthesized successfully. Browser storage is optional and may be isolated for local files.

This is an arcade model. Gauge values, reaction paths, colors, distances and decay timing are stylized. Heavy-element capture chains are compressed into one stage each. Graphics Low reduces the pixel budget, sphere detail, casing detail and particle count.
