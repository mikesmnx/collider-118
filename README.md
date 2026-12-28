# Collider 118

A one-button timing game built with strict TypeScript, Vite, Three.js, GLSL, SVG and Web Audio. All in-game geometry, lighting, particles and sounds are procedural.

## Play

**[Play Collider 118 online](https://collider-118.summonsense.com/)**

Download [Collider-118.html](./Collider-118.html) and open the saved file in a WebGL 2 browser, or use the local servers below. The standalone game works offline.

Start with Space, Enter or the Start button. Lock the left needle in green, then do the same on the right. Gold center hits count as resonances. Hit both gold ticks without a rescue on the same attempt for a double resonance. Your run score counts each stage and gauge once, up to 20. The lifetime total in Help includes repeat hits. The question mark opens instructions and records, and pauses the game.

Miss one gauge and you get one rescue sweep. Miss both or fail the rescue and Retry takes you two stages back, with Hydrogen as the earliest stage. For example, a failed Gold reaction sends you back to Silicon. Your time and resonances carry over. Restart and Replay after victory begin a fresh run at Hydrogen.

### Practice and replays

Each successful synthesis unlocks its tile in the element bar. On the start, retry or victory screen, select an unlocked tile to practice its two gauges. Choose Watch to see the reaction immediately, or Again for another attempt. Exit or Escape returns you to the same screen. Practice leaves your campaign, time, score and lifetime records unchanged.

## Visual references

The angled cutaway draws on the [layered CMS detector](https://cms.cern/about/detector) and [ATLAS magnet system](https://atlas.cern/discover/detector/magnet-system/). In the spirit of [ATLAS event displays](https://atlas.cern/Updates/Briefing/Tri-Boson-Production), charged tracks curl in opposite directions and straight photon and neutron paths end in amber and blue sensor clusters. A sampled cloud around the nucleus borrows the lobes and nodal planes of [orbital density plots](https://www.chm.davidson.edu/vce/AtomicOrbitals/AtomicOrbitals-Visualization.html). The geometry, particles and lighting are generated locally. The event displays are illustrative.

During fusion, the gauges fade out as the camera moves in for contact, arcs around the expanding tracks and returns to the playing view. A pulse of light travels across the detector. A second gold pulse marks a double resonance. Select an unlocked element and choose Watch to replay its camera move.

The reduced-motion preference keeps the camera still. On slower devices the game can reduce the 3D resolution between sweeps while keeping the gauges at screen resolution. The graphics button switches between High and Low detail.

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
| `npm run test:unit` | Checks timing boundaries, rescue outcomes, victory, replay, reaction effects and camera framing. |
| `npm run build` or `npm run offline` | Type-checks and rebuilds both `dist/` and `Collider-118.html`. |
| `npm run test:browser` | Builds and checks all stages, retries, gauge targets, records across two tabs, touch controls and phone rotation in Chrome. |
| `npm run preview` | Previews the latest `dist/` build locally. |

Track tasks and playtest findings in [GitHub Issues](https://github.com/mikesmnx/collider-118/issues). Reference the issue number in related commits. Run `npm test` before committing and include the rebuilt `Collider-118.html` with game changes. Keep `dist/`, local captures and dependencies out of Git.

## Publishing

The [production workflow](.github/workflows/deploy.yml) tests and deploys pushes to `main`.
See [deployment and rollback](deploy/README.md) for the release checks and server setup.

## Tuning

Stage data lives in src/elements.ts. Targets and widths are degrees across the semicircle. Sweep time is the duration of a one-way pass in milliseconds. Each rescue takes one pass at 1.15 times the stage duration. The green arc shows the full accepted time window, including 18 ms of grace at each boundary in either direction. A resonance requires a hit within 3 degrees of center or a quarter of the base target width, whichever is smaller.

The run clock starts with the first load and stops at the winning lock. Successful reactions play at half speed. Each counts its original duration toward the run time so existing records stay comparable. Failure animations, waiting for Retry, hidden tabs and the help dialog pause the clock. Best element means the furthest element synthesized successfully. Sound and graphics preferences are stored separately from records. Browser storage is optional and may be isolated for local files.

This is an arcade model. Gauge values, reaction paths, colors, distances and decay timing are stylized. Heavy-element capture chains are compressed into one stage each. Graphics Low reduces the pixel budget, sphere detail, casing detail and particle count.
