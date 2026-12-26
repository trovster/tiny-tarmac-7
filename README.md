![Tiny Tarmac: The Harbour, a red truck piled with crates of fish on a wet quay, beside a trawler](public/assets/img/og-image.jpg)

# Tiny Tarmac: The Harbour

> **Low tide, high speed.**

[![Play Tiny Tarmac: The Harbour](play-the-game.svg)](https://tiny-tarmac-harbour.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac-harbour/)

The truck from [Tiny Tarmac](https://github.com/trovster/tiny-tarmac) has gone to sea, or as near as it can get without going in. The trawlers are back, the market is open, and there are small boats waiting to be launched. Between you and them are wet quays, a swing bridge that opens when it feels like it, and a great many lobster pots. Stay dry if you can.

Follow the arrow: white means something to pick up, yellow means somewhere to take it. Stop in the yellow ring. There are two kinds of job.

- **Fish.** Stop beside the trawler while five crates come aboard, then get them to the market before the ice melts. The gauge under the crates shows how much is left. When it runs out they go off, one at a time, from the top.
- **Boats.** Stop in front of a boat with your back to it to hitch up its trailer, then tow it to the slipway. It slides down into the water and motors off. It cuts the corners behind you, so leave it room.

And three things to look out for.

- **The swing bridge** is the quick way across. When a boat wants to come through, a bell rings and the lights flash for five seconds before the gates come down. Wait, or go round by the top road.
- **Wet quays** are the dark ones, with puddles. The truck runs wide on them and takes longer to stop.
- **The edge.** Go over it and you are fished out near by, but it costs you £50, and your top crate or the boat behind you.

A hard knock throws your top crate on to the ground, or breaks the boat loose, and you have to go back for it. Whatever you flatten goes on the bill: a cone is £5, lobster pots £20, a lamppost £250 and a bent boat £400.

There are three stars a shift: finish it, beat the bot's time, and lose nothing. A crate that goes off counts as lost. There are five shifts, and finishing one opens the next.

| Shift | Jobs |
| --- | --- |
| Fresh Catch | Two loads of fish, first thing in the morning |
| Slip Away | A boat, some fish and another boat |
| Red Sky | Fish, a boat and more fish, at sunset |
| Night Tide | A boat, some fish and another boat, by the light of the lighthouse |
| Christmas | Fish, a boat, fish and a boat, in the snow |

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Drive / brake and reverse | ↑ ↓ or W S | Pedals, bottom right |
| Handbrake | Space | Pedal |
| Horn | H | Tap the screen |
| Lights on or off | L | – |
| Reset to the nearest clear spot | R | Button |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the harbour, the truck, both jobs, the ice, the bridge, the splash, the traffic and the bot
npm run build
node tests/play.mjs  # the bot works every shift and reports its time
```

`?unlock` opens every shift, `?shift=3` starts one, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests replay whole shifts:

- `src/world/Harbour.ts` is the map, one character for each 10 m tile, with the water, walls, bays, lampposts, lobster pots and cones.
- `src/game/Shift.ts` has the shifts and the rules, `Bridge.ts` the swing bridge and the boat it opens for, `Tow.ts` the boats behind the truck, `Traffic.ts` everyone else, and `Bot.ts` the driver who sets the times to beat and plays behind the title.
- `src/world/Scenery.ts`, `Buildings.ts` and `Boats.ts` draw the harbour, and `src/models.ts` the truck, the traffic and the crates.

Which trawler and which boat come first, and when the bridge first opens, come from each shift's `seed`. After changing a seed or the map, run `node tests/play.mjs` and set the shift's `par` a little above the bot's time.

See `docs/artwork.md` to regenerate the icons, logo and launch images (`npm run artwork`).
