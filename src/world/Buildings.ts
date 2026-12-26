import { CREAM, crateAt, DARK, GLASS, STEEL } from '../models'
import { BOLLARDS, CLUTTER, HOMES, KERB_HEIGHT, LIGHTHOUSE, MARKET } from './Harbour'
import { shade } from './Shapes'
import type { Grid } from './Shapes'

type Pick = <T>(list: readonly T[]) => T
/** clean: like solid, but no snow settles on it and it is lit up at night, for whatever has to be recognised. */
export interface Kit { ground: Grid; solid: Grid; clean: Grid; leaves: Grid; glass: Grid; rand: () => number; pick: Pick }
/** Lettering for Scenery.ts to paint: text, colour, width (m), x, z, turn and height. */
export type Label = [text: string, colour: string, width: number, x: number, z: number, ry: number, y: number]

const WINDOW = 0x5f8494, SLATE = 0x5b6370
const Y = KERB_HEIGHT
const WALLS = [0xf2ead8, 0xf0c9b8, 0xbfd9dc, 0xf3dc9c, 0xd9e2c2, 0xe9b9a4, 0xdcd3e6], ROOFS = [0x6b7280, 0xb5614a, 0x5f6d7c, 0xa8583f, 0x79808a], DOORS = [0x2f6f9f, 0xc4452f, 0x2f7d5b, 0xe0a030, 0x6b4f8c]

/** One painted house with a pitched roof, its front to the south (or the north, turned round). */
function house(kit: Kit, x: number, z: number, w: number, d: number, ry: number, y = Y) {
  const { solid, glass, rand, pick } = kit, b = solid.put({ x, z }, ry, y), g = glass.put({ x, z }, ry, y), H = 3.4 + rand() * 1.2, roof = pick(ROOFS), wall = pick(WALLS), door = pick(DOORS), rise = 1.7 + rand() * 0.5
  b.box(wall, w, H, d).gable(roof, wall, w + 0.1, rise, d + 0.8, { y: H }).box(shade(roof, 0.75), w + 0.1, 0.14, 0.24, { y: H + rise - 0.06 })
  for (let k = 1; k < 4; k++) for (const s of [-1, 1]) b.box(shade(roof, 0.86), w + 0.12, 0.05, 0.07, { y: H + rise * (1 - k / 4) - 0.02, z: s * (d + 0.8) / 2 * k / 4, rx: s * Math.atan2(rise, d / 2 + 0.4) })
  const c = (rand() < 0.5 ? -1 : 1) * (w / 2 - 0.5)
  b.box(0xa8604a, 0.7, 1.4, 0.8, { x: c, y: H + rise - 0.6 }).cylinder(0xd08a5c, 0.16, 0.4, { x: c - 0.15, y: H + rise + 0.8 }, 7).cylinder(0xd08a5c, 0.16, 0.4, { x: c + 0.18, y: H + rise + 0.8 }, 7)
  const f = d / 2, u = rand() < 0.5 ? -1 : 1
  b.box(door, 0.9, 2, 0.12, { x: u * w * 0.26, z: f + 0.02 }).box(CREAM, 1.2, 0.14, 0.4, { x: u * w * 0.26, y: 2.1, z: f + 0.1 })
  for (const [a, h] of [[-u * w * 0.2, 0.9], [-0.25 * w, H - 1.3], [0.25 * w, H - 1.3]]) { b.box(0xffffff, 1.3, 1.1, 0.1, { x: a, y: h, z: f }); g.box(WINDOW, 1.05, 0.85, 0.16, { x: a, y: h + 0.12, z: f }) }
  if (rand() < 0.4) g.box(0x8fb9c6, 0.8, 0.06, 0.9, { x: -c * 0.4, y: H + rise * 0.5, z: f * 0.52, rx: Math.atan2(rise, d / 2 + 0.4) })
}
/** Two rows of houses back to back, with gardens and washing in between. */
function terrace(kit: Kit, x0: number, x1: number, z0: number, z1: number) {
  const { solid, ground, rand } = kit, w = x1 - x0 - 2.4, n = Math.round(w / 5.2), a = w / n, mid = (z0 + z1) / 2
  ground.at((x0 + x1) / 2, mid).quad(0x7f9452, w, z1 - z0 - 12, 0, 0, Y + 0.03)
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) house(kit, x0 + 1.2 + a * (i + 0.5), s > 0 ? z1 - 4.4 : z0 + 4.4, a, 5.8, s > 0 ? 0 : Math.PI)
  for (let i = 1; i < n; i++) solid.at(x0 + 1.2 + a * i, mid).box(0xb59a78, 0.1, 1, z1 - z0 - 14)
  for (let i = 0; i < n; i++) { // washing, or a tree
    const x = x0 + 1.2 + a * (i + 0.5)
    if (rand() < 0.45) { tree(kit, x + rand() - 0.5, mid + rand() - 0.5, 1 + rand() * 0.3); continue }
    const b = solid.at(x, mid)
    b.box(STEEL, a * 0.7, 0.03, 0.03, { y: 1.9 }); for (const s of [-1, 1]) b.cylinder(STEEL, 0.05, 1.9, { x: s * a * 0.35 }, 5)
    for (let k = 0; k < 4; k++) b.box([0xffffff, 0xe98a7a, 0x4fb0c9, 0xf0d060][k], 0.5, 0.7, 0.05, { x: -a * 0.26 + k * a * 0.17, y: 1.2 })
  }
}
/** A long shed with a ribbed roof, doors along the south and its name on a board over them. */
function shed(kit: Kit, labels: Label[], x: number, z: number, w: number, d: number, name: string, wall: number, roof: number, board = 0x2b3f63, size = Math.min(w - 2, name.length * 0.95)) {
  const b = kit.solid.put({ x, z }, 0, Y), g = kit.glass.put({ x, z }, 0, Y), c = kit.clean.put({ x, z }, 0, Y), H = 3.6, rise = 2, f = d / 2
  b.box(wall, w, H, d).gable(roof, wall, w + 0.6, rise, d + 0.8, { y: H }).box(shade(roof, 0.78), w + 0.7, 0.16, 0.4, { y: H + rise - 0.06 })
  const pitch = Math.atan2(rise, f + 0.4), slope = Math.hypot(rise, f + 0.4)
  for (let u = -w / 2 + 0.4; u < w / 2; u += 0.95) for (const s of [-1, 1]) b.box(shade(roof, 1.1), 0.12, 0.05, slope, { x: u, y: H + rise / 2, z: s * (f + 0.4) / 2, rx: s * pitch })
  for (let u = -w / 2 + 3; u < w / 2 - 1; u += 5) g.box(0x9cc3cf, 1.3, 0.08, slope * 0.4, { x: u, y: H + rise * 0.56, z: (f + 0.4) * 0.46, rx: pitch })
  const n = Math.max(2, Math.floor(w / 5.5)), a = w / n
  for (let i = 0; i < n; i++) { const u = -w / 2 + a * (i + 0.5); b.box(shade(board, 1.25), a * 0.6, 2.7, 0.14, { x: u, z: f + 0.02 }); for (let k = 0; k < 4; k++) b.box(shade(board, 0.95), a * 0.6, 0.06, 0.18, { x: u, y: 0.5 + k * 0.6, z: f + 0.02 }) }
  c.box(board, size + 1.1, 0.2, 1.9, { y: H + 0.5, z: f + 0.55, rx: 0.12 }).box(shade(board, 0.7), size + 1.1, 0.3, 0.14, { y: H + 0.16, z: f + 1.46 })
  labels.push([name, '#fff6e4', size, x, z + f + 0.55, 0, Y + H + 0.86])
}

/** The fish market: an open hall under a striped roof, with stalls along the front. */
function market({ solid, clean, glass }: Kit, labels: Label[]) {
  const w = 38, d = 8.4, z = MARKET.z - 0.4, H = 4, b = solid.put({ x: MARKET.x, z }, 0, Y), c = clean.put({ x: MARKET.x, z }, 0, Y), g = glass.put({ x: MARKET.x, z }, 0, Y), f = d / 2, teal = 0x1f8f96
  b.box(0xf2ead8, w, H, d - 1.4, { z: -0.7 }).box(0x4a5560, w - 1, 2.7, 0.3, { z: f - 1.35 })
  g.box(0xffdf9a, w - 2, 1.9, 0.1, { y: 0.6, z: f - 1.18 })
  for (let i = 0; i <= 10; i++) b.box(CREAM, 0.34, H - 0.6, 0.34, { x: -w / 2 + i * w / 10, z: f - 0.9 })
  // The roof is stripes of canvas, with a clock tower in the middle.
  const n = 24, a = w / n, rise = 1.5, pitch = Math.atan2(rise, f + 0.5), slope = Math.hypot(rise, f + 0.5)
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) c.box(i % 2 ? CREAM : teal, a, 0.14, slope, { x: -w / 2 + a * (i + 0.5), y: H + rise / 2 - 0.05, z: s * (f + 0.5) / 2, rx: s * pitch })
  c.box(shade(teal, 0.75), w + 0.3, 0.2, 0.4, { y: H + rise - 0.06 })
  c.box(teal, 17, 0.26, 2.7, { y: H + 0.72, z: f + 0.1, rx: 0.1 }).box(shade(teal, 0.7), 17, 0.34, 0.16, { y: H + 0.4, z: f + 1.4 })
  labels.push(['FISH MARKET', '#fff6e4', 14.4, MARKET.x, z + f + 0.1, 0, Y + H + 1.12])
  // Stalls either side of the door, heaped with ice.
  for (const u of [-15.5, -11.5, -7.5, 7.5, 11.5, 15.5]) {
    b.box(0x8a6a48, 3.2, 0.7, 1, { x: u, z: f - 0.5 }).box(0xe9f6fa, 3, 0.16, 0.9, { x: u, y: 0.7, z: f - 0.5, rx: 0.12 })
    for (let k = 0; k < 5; k++) b.blob([0xe5772e, 0x8f9c9a, 0xf2a08c, 0x3f78a8, 0xd8452f][(k + Math.round(u)) % 5 < 0 ? k : (k + Math.round(Math.abs(u))) % 5], 0.3, { x: u - 1.1 + k * 0.55, y: 0.92, z: f - 0.42, sy: 0.4, sx: 0.6, sz: 1.2 })
  }
  b.box(DARK, 5, 2.9, 0.2, { z: f - 1.1 }).box(0xb9b3a6, 6, 0.05, 1.4, { z: f + 0.35 })
}

/** Red and white, on the end of the quay. Its lamp is in Scenery.ts, because it turns. */
function lighthouse({ solid, clean, glass }: Kit) {
  const b = solid.put(LIGHTHOUSE), c = clean.put(LIGHTHOUSE), g = glass.put(LIGHTHOUSE)
  b.box(0x8f8b86, 18.6, 0.5, 8.4, { z: 0.4 }).box(0xa39c92, 18, 0.12, 7.8, { y: 0.5, z: 0.4 }).cylinder(0xb9b3a8, 3.4, 0.8, { y: 0.5 }, 16)
  const R = [2.5, 2.28, 2.06, 1.84, 1.62, 1.42]
  for (let i = 0; i < 5; i++) c.cylinder(i % 2 ? 0xf6f1e4 : 0xd23b30, R[i], 2.2, { y: 1.3 + i * 2.2 }, 16, R[i + 1])
  for (const y of [2.4, 6.8, 9.2]) g.box(GLASS, 0.6, 0.9, 0.3, { y, z: 2.45 - y * 0.1 })
  b.cylinder(DARK, 2.1, 0.24, { y: 12.3 }, 16).cylinder(0x3b4048, 2.1, 0.08, { y: 13.1 }, 16, 2.1).cylinder(0xd23b30, 1.5, 1.2, { y: 14.1 }, 12, 0.2)
  g.cylinder(0xffe7b0, 1.05, 1.7, { y: 12.5 }, 10)
  // The keeper's cottage.
  b.box(0xf2ead8, 5, 2.6, 4, { x: 6, y: 0.6, z: 0.4 }).gable(0xb5614a, 0xf2ead8, 5.4, 1.4, 4.8, { x: 6, y: 3.2, z: 0.4 }).box(0x2f6f9f, 0.8, 1.8, 0.1, { x: 6.8, y: 0.6, z: 2.42 }); g.box(WINDOW, 1, 0.9, 0.1, { x: 5, y: 1.4, z: 2.42 })
}
/** A church, because every harbour has one on the hill. */
function church(kit: Kit, x: number, z: number) {
  const b = kit.solid.put({ x, z }, 0, Y), g = kit.glass.put({ x, z }, 0, Y), stone = 0xb9b0a2
  kit.ground.at(x, z).quad(0x7f9452, 27, 17.4, 0, 0, Y + 0.03)
  b.box(stone, 13, 4, 6.4, { x: 3 }).gable(SLATE, stone, 13.4, 3, 7.2, { x: 3, y: 4 }).box(shade(stone, 1.06), 4.4, 8, 4.4, { x: -5.2 }).box(shade(stone, 0.85), 4.8, 0.4, 4.8, { x: -5.2, y: 8 }).cone(SLATE, 3, 5, { x: -5.2, y: 8.4, ry: Math.PI / 4 }, 4).box(0xe0a030, 0.12, 1.1, 0.12, { x: -5.2, y: 13.3 }).box(0xe0a030, 0.7, 0.12, 0.12, { x: -5.2, y: 13.9 })
  for (let i = 0; i < 4; i++) g.box(0x7f9fd0, 0.9, 2, 0.12, { x: -1.6 + i * 3, y: 1.2, z: 3.2 })
  b.cylinder(CREAM, 0.9, 0.1, { x: -5.2, y: 5.8, z: 2.15, rx: Math.PI / 2 }, 14).box(DARK, 0.1, 0.6, 0.1, { x: -5.2, y: 5.8, z: 2.28 }).box(0x7a4f36, 1.6, 2.4, 0.12, { x: -5.2, z: 2.22 })
  for (let i = 0; i < 11; i++) b.box(shade(0xa9a59c, 0.9 + (i % 3) * 0.08), 0.7, 0.9, 0.2, { x: -10 + i * 2.1, z: 6 + (i % 2) * 1.2, rz: (i % 3 - 1) * 0.08 })
  for (const u of [-11.5, 11.8]) tree(kit, x + u, z - 3, 1.5)
}

export function tree({ solid, leaves, rand }: Kit, x: number, z: number, r = 1.6 + rand() * 0.9) {
  solid.at(x, z).cylinder(0x6b5140, 0.18, r * 1.3, {}, 6)
  const b = leaves.at(x, z), light = 0.74 + rand() * 0.16
  b.blob(shade(0xffffff, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 5; i++, a += 1.26 + rand() * 0.3) { // clumps round the crown, lighter towards the top
    const q = r * (0.42 + rand() * 0.16), high = rand()
    b.blob(shade(0xffffff, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(0xffffff, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}

/** Odds and ends left about the quays, each pointing along its own +z. */
function clutter({ solid, rand, pick }: Kit) {
  for (const p of CLUTTER) {
    const b = solid.put(p, p.yaw)
    if (p.kind === 'containers') {
      const c = [0xc4552e, 0x3f7fc1, 0x4f9a6a][Math.round(p.x / 8) % 3], box = (c: number, y: number, z: number, ry: number) => {
        const o = b.offset; b.offset = { x: p.x, y, z: p.z + z, ry: p.yaw + ry }
        b.box(c, 2.7, 2.3, 6.1, { y: 0.06 }).box(shade(c, 0.72), 2.76, 0.16, 6.16).box(shade(c, 0.72), 2.76, 0.16, 6.16, { y: 2.26 })
        for (let i = -4; i <= 4; i++) b.box(shade(c, 1.12), 2.76, 2, 0.16, { y: 0.2, z: i * 0.66 }).box(shade(c, 0.88), 2.5, 0.05, 0.2, { y: 2.42, z: i * 0.66 })
        b.offset = o
      }
      box(c, 0, 0, 0)
      if (p.x < 180) box([0xe0a030, 0x7a8590][Math.round(p.x) % 2], 2.44, -0.1, 0.06)
    } else if (p.kind === 'crane') { // its jib reaches out over the trawler
      b.box(0x3b4048, 2.7, 0.9, 2.7).cylinder(STEEL, 0.9, 0.5, { y: 0.9 }, 12).box(0xe9b43a, 2.3, 2, 2.6, { y: 1.4, z: -0.2 }).box(GLASS, 1, 0.9, 0.1, { x: 0.5, y: 2.2, z: 1.14 }).box(shade(0xe9b43a, 0.8), 2.4, 0.16, 2.7, { y: 3.4, z: -0.2 }).box(DARK, 2, 1, 0.9, { y: 1.6, z: -1.7 })
      for (const s of [-1, 1]) b.box(0xe9b43a, 0.16, 0.24, 11, { x: s * 0.45 - 2.2, y: 6.2, z: 5, rx: -0.55, ry: -0.42 })
      for (let i = 0; i < 7; i++) b.box(shade(0xe9b43a, 0.85), 1, 0.12, 0.12, { x: -0.2 - i * 0.62, y: 3.9 + i * 0.83, z: 0.9 + i * 1.36, ry: -0.42 })
      b.box(DARK, 0.07, 4, 0.07, { x: -4.2, y: 5, z: 9.4 }).cylinder(0xd8332a, 0.3, 0.5, { x: -4.2, y: 4.6, z: 9.4 }, 8) // and the hook
    } else if (p.kind === 'dinghy') { // upside down, for the winter
      const c = pick([0x3f7fc1, 0xe0a030, 0xc4552e, 0x4f9a6a]), o: [number, number][] = [[0.8, -2], [0.95, -0.4], [0.7, 1.1], [0, 2.1], [-0.7, 1.1], [-0.95, -0.4], [-0.8, -2]]
      b.prism(c, o, 0.7, { y: 0.16 }, 0.62, shade(c, 1.15)).box(shade(c, 0.7), 0.12, 0.14, 3, { y: 0.84, z: -0.2 }).prism(CREAM, o.map(([x, z]) => [x * 1.05, z * 1.03]), 0.14, { y: 0.06 }).box(0x7a5a3c, 1.7, 0.16, 0.24, { z: 1 }).box(0x7a5a3c, 1.7, 0.16, 0.24, { z: -1.2 })
    } else if (p.kind === 'nets') {
      const c = pick([0x2f8f7a, 0x3f7fa8, 0xc4703a])
      for (let i = 0; i < 6; i++) b.blob(shade(c, 0.8 + rand() * 0.35), 0.62 + rand() * 0.3, { x: (rand() - 0.5) * 0.8, y: 0.3, z: -1.8 + i * 0.72, sy: 0.7, ry: rand() * 6 })
      for (let i = 0; i < 7; i++) b.blob(0xf07a22, 0.17, { x: (rand() - 0.5) * 1.6, y: 0.62 + rand() * 0.2, z: -1.9 + i * 0.62 })
    } else if (p.kind === 'pallets') for (let i = 0; i < 4; i++) {
      const u = i % 2 ? 0.7 : -0.7, v = i < 2 ? -0.75 : 0.75, high = 1 + Math.floor(rand() * 3)
      b.box(0x9a774f, 1.3, 0.16, 1.35, { x: u, z: v }); for (let k = 0; k < high; k++) crateAt(b, (i + k) % 5, 1.15, { x: u, y: 0.16 + k * 0.6, z: v, ry: (rand() - 0.5) * 0.2 })
    } else if (p.kind === 'ice') {
      b.box(0xdfeef3, 2.2, 1.6, 3, { y: 0.1 }).box(0x3f8fb5, 2.3, 0.2, 3.1, { y: 1.7 }).box(0xffffff, 1.9, 0.06, 2.7, { y: 1.9 })
      for (let i = 0; i < 9; i++) b.box(i % 2 ? 0xffffff : 0xc4e6f2, 0.4, 0.34, 0.4, { x: (i % 3 - 1) * 0.5, y: 1.92, z: (Math.floor(i / 3) - 1) * 0.7, ry: i })
    } else if (p.kind === 'capstan') b.cylinder(0x3b4048, 0.8, 0.3, {}, 12).cylinder(0x4a515c, 0.42, 0.9, { y: 0.3 }, 10, 0.55).cylinder(0x3b4048, 0.68, 0.24, { y: 1.2 }, 12).box(0x9a7550, 2.4, 0.12, 0.16, { y: 1.28, ry: 0.5 }).box(0x9a7550, 0.16, 0.12, 2.4, { y: 1.28, ry: 0.5 })
    else b.box(0x4a515c, 0.34, 0.3, 3.2, { y: 0.4 }).box(0x4a515c, 2, 0.28, 0.3, { y: 0.42, z: 1.2 }).box(0x4a515c, 1.5, 0.34, 0.4, { x: 0.7, y: 0.36, z: -1.3, ry: -0.6 }).box(0x4a515c, 1.5, 0.34, 0.4, { x: -0.7, y: 0.36, z: -1.3, ry: 0.6 }).cylinder(0x4a515c, 0.3, 0.12, { y: 0.4, z: 1.75 }, 9).box(0x9a9488, 2.6, 0.36, 3.8)
  }
  for (const { x, z } of BOLLARDS) solid.at(x, z).cylinder(0x2f343c, 0.3, 0.5, {}, 9, 0.24).cylinder(0x3b4048, 0.4, 0.2, { y: 0.5 }, 9, 0.36).cylinder(0xe9dfc6, 0.34, 0.12, { y: 0.24 }, 9)
}
/** Stands for the boats that live in the yard, painted on the ground with their names. */
export const berths = (labels: Label[]) => HOMES.forEach(h => labels.push([h.name.toUpperCase(), '#d8d2c4', 6, h.x, h.z + 5.6, 0, 0.03]))

/** Everything built, and the names to paint on it. */
export function buildings(kit: Kit): Label[] {
  const labels: Label[] = [], board = { navy: 0x2b3f63, red: 0xb0392e, green: 0x2f6b4f, teal: 0x1f7f86, plum: 0x5f3f66 }
  terrace(kit, 15, 55, 15, 35); church(kit, 80, 24.6); terrace(kit, 105, 145, 15, 35); terrace(kit, 155, 185, 15, 35); terrace(kit, 195, 235, 15, 35)
  shed(kit, labels, 25, 54.6, 17, 14, 'FISH & CHIPS', 0xf0c9b8, 0x4f7f9a, board.red)
  shed(kit, labels, 25, 85, 17, 10, 'THE ANCHOR', 0xf2ead8, 0xb5614a, board.green); shed(kit, labels, 25, 98, 17, 10, 'CHANDLERY', 0xbfd9dc, 0x79808a, board.navy)
  shed(kit, labels, 25, 134, 17, 14, 'SMOKEHOUSE', 0xa8604a, 0x4f545c, board.plum)
  shed(kit, labels, 220, 88.6, 27, 5, 'NET LOFT', 0xd9e2c2, 0x6b7280, board.teal); shed(kit, labels, 220, 98.4, 27, 9, 'BOATBUILDER', 0xe9dfc6, 0x3f7f86, board.navy)
  shed(kit, labels, 220, 129, 27, 5, 'ICE HOUSE', 0xdfeef3, 0x8fb4c4, board.teal); shed(kit, labels, 220, 138.6, 27, 9, 'LIFEBOAT', 0xf2ead8, 0xe0762e, board.navy)
  market(kit, labels); lighthouse(kit); clutter(kit); berths(labels)
  return labels
}
