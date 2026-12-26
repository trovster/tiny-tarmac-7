![Tiny Tarmac 7: Harbour](public/assets/img/og-image.jpg)

# Tiny Tarmac 7

> **Low tide, high speed.**

[![Play Tiny Tarmac 7](play-the-game.svg)](https://tiny-tarmac-7.games.trovster.com)

Stay dry if you can. Tow boats to the slipway, rush fish crates to market before the ice melts, and cross a swing bridge that opens on a timer. Wet quays make the truck slide.

Part of the Tiny Tarmac series, after [Tiny Tarmac](https://github.com/trovster/tiny-tarmac), [2](https://github.com/trovster/tiny-tarmac-2) and [3](https://github.com/trovster/tiny-tarmac-3), with the same truck and the same top-down driving.

**Status:** not built yet. The repository, icons, launch images, social card and deployment are set up; the page shows the logo and "Coming soon".

## Develop

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the brand files exist and agree
npm run build
npm run artwork      # icons, logo, social card and launch images: see docs/artwork.md
```

TypeScript and Vite. When the game is built it will use three.js, as the others do; copy the engine from [Tiny Tarmac 3](https://github.com/trovster/tiny-tarmac-3).
