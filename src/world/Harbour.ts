import { Bridge } from '../game/Bridge'
import { apart } from '../game/Vehicle'
import type { Ground, Post, Surface, Wall } from '../game/Vehicle'

/**
 * One character per 10 m tile, north up: `.` road, `q` dry quay, `w` wet quay, `~` water, `B` the swing bridge, `p` the
 * slipway (down to the east), `s` beach, `,` grass, `y` boats in the yard, `#` building, `x` outside. Below the last row it is all sea.
 */
export const MAP = [
  'xxxxxxxxxxxxxxxxxxxxxxxxxx',
  'x........................x',
  'x.####.###.####.###.####.x',
  'x.####.###.####.###.####.x',
  'x........................x',
  'x.##.qqqqqqqqqqqqqqq.yyy.x',
  'x.##.qwwwwwwwwwwwwwq.qqq.x',
  'x....qw~~~~~~~~~~~wq.qqq.x',
  'x.##.qw~~~~~~~~~~~wq.....x',
  'x.##.qw~~~~~~~~~~~wq.###.x',
  'x.##.qwwwww~~~wwwwwq.###.x',
  'x....qqqqqw~~~wqqqqq.....x',
  'x..........BBB...........x',
  'x.##.q####w~~~wqqqqq.###.x',
  'x.##.qwwwww~~~wwwwwq.###.x',
  'x....p~~~~~~~~~~~~~w.....x',
  'xss..w~~~~~~~~~~~~~wqqqqqx',
  'xssss~~~~~~~~~~~~~~~##,,,x',
]
export const TILE = 10
export const KERB = 3.5 // half the width of a carriageway (m); beyond it is pavement, on sides with a building or the edge of the map
export const LANE = 1.75 // middle of the left-hand lane, from the centre line (m)
export const KERB_HEIGHT = 0.1
export const WATER = -1.7 // the tide is low
const SEABED = -9
export const COLS = MAP[0].length, ROWS = MAP.length
export type Tile = readonly [col: number, row: number]
export interface Point { x: number; z: number }
export interface Pose extends Point { yaw: number }
/** East, south, west, north: turning right adds one. */
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

export const at = (col: number, row: number) => MAP[row]?.[col] ?? (row >= ROWS ? '~' : 'x')
/** Somewhere to drive. */
export const open = (col: number, row: number) => !'#x~py'.includes(at(col, row))
/** Something to drive into, not off. */
export const solid = (col: number, row: number) => '#x'.includes(at(col, row))
export const centre = ([col, row]: Tile): Point => ({ x: col * TILE, z: row * TILE })
export const tileAt = (x: number, z: number): Tile => [Math.round(x / TILE), Math.round(z / TILE)]
export const headingOf = (d: number) => Math.atan2(DIRS[d][0], DIRS[d][1])
/** Nearest compass direction to a heading (atan2(x, z)). */
export const dirOf = (yaw: number) => DIRS.reduce((best, [x, z], d) =>
  x * Math.sin(yaw) + z * Math.cos(yaw) > DIRS[best][0] * Math.sin(yaw) + DIRS[best][1] * Math.cos(yaw) ? d : best, 0)
export const tiles: Tile[] = MAP.flatMap((row, r) => [...row].flatMap((_, c) => open(c, r) ? [[c, r] as Tile] : []))

// Where things are.
export const START: Pose = { x: 60, z: 120, yaw: Math.PI / 2 }
export const BAY = 4.6 // radius of a painted bay (m)
/** The fish market: its bay, and the door the crates go in at. */
export const MARKET = { x: 75, z: 130, bay: { x: 75, z: 140 }, door: { x: 75, z: 135.4 } }
export interface Trawler extends Pose { name: string; colour: number; bay: Point }
/** Trawlers tied up along the quay, each with the bay its crates are swung over to. */
export const TRAWLERS: Trawler[] = [
  { name: 'Codfather', colour: 0x2f7fc1, x: 181.9, z: 158, yaw: Math.PI, bay: { x: 190, z: 158 } },
  { name: 'Net Profit', colour: 0x2f8f63, x: 160, z: 148.1, yaw: -Math.PI / 2, bay: { x: 160, z: 140 } },
  { name: 'Prawn Broker', colour: 0xe08a2a, x: 90, z: 68.1, yaw: Math.PI / 2, bay: { x: 90, z: 60 } },
]
export interface Home extends Pose { name: string; colour: number }
/** Small boats on trailers, bow to the south: three in the boatyard and one on the quay. */
export const HOMES: Home[] = [
  { name: 'Knot Today', colour: 0x2f9e6e, x: 211, z: 49, yaw: 0 },
  { name: 'Buoy Racer', colour: 0xee8a2c, x: 220, z: 49, yaw: 0 },
  { name: 'Pier Pressure', colour: 0x3a78c9, x: 229, z: 49, yaw: 0 },
  { name: 'Seas the Day', colour: 0x8456b8, x: 171, z: 106.5, yaw: 0 },
]
/** Where to stop beside the slipway, and the way a boat then takes: to the top, down it and out to sea. */
export const SLIP = { bay: { x: 40, z: 162 }, top: 45, slope: 0.2, wet: 51.5, way: [{ x: 43, z: 150 }, { x: 62, z: 150 }, { x: 80, z: 172 }, { x: 86, z: 250 }] }
export const LIGHTHOUSE = { x: 205, z: 170 }

/** Things standing about on the quays: solid, and drawn by Buildings.ts. Each points along its own +z. */
export type ClutterKind = 'containers' | 'crane' | 'dinghy' | 'nets' | 'pallets' | 'ice' | 'capstan' | 'anchor'
export const CLUTTER: { kind: ClutterKind; x: number; z: number; yaw: number; length: number; r: number }[] = [
  { kind: 'containers', x: 159, z: 128.6, yaw: Math.PI / 2, length: 6.2, r: 1.5 },
  { kind: 'containers', x: 167, z: 128.6, yaw: Math.PI / 2, length: 6.2, r: 1.5 },
  { kind: 'containers', x: 183, z: 128.6, yaw: Math.PI / 2, length: 6.2, r: 1.5 },
  { kind: 'crane', x: 175, z: 133, yaw: 0, length: 2.8, r: 1.4 },
  { kind: 'dinghy', x: 45, z: 87, yaw: 0.08, length: 4, r: 0.9 },
  { kind: 'dinghy', x: 45, z: 93, yaw: -0.1, length: 4, r: 0.9 },
  { kind: 'dinghy', x: 211, z: 75, yaw: 1.5, length: 4, r: 0.9 },
  { kind: 'dinghy', x: 230, z: 75, yaw: 1.65, length: 4, r: 0.9 },
  { kind: 'nets', x: 134, z: 45, yaw: Math.PI / 2, length: 5, r: 1.1 },
  { kind: 'nets', x: 195, z: 86, yaw: 0, length: 5, r: 1.1 },
  { kind: 'nets', x: 78, z: 105, yaw: 1.5, length: 5, r: 1.1 },
  { kind: 'pallets', x: 62, z: 105, yaw: 1.5, length: 3, r: 1.3 },
  { kind: 'pallets', x: 195, z: 105, yaw: 0.1, length: 3, r: 1.3 },
  { kind: 'pallets', x: 152, z: 45, yaw: 1.5, length: 3, r: 1.3 },
  { kind: 'ice', x: 45, z: 133, yaw: 0, length: 3.2, r: 1.2 },
  { kind: 'capstan', x: 104, z: 45.4, yaw: 0, length: 1.6, r: 0.8 },
  { kind: 'anchor', x: 222, z: 163, yaw: 1.4, length: 3.6, r: 0.8 },
]
const bar = (x0: number, z0: number, x1: number, z1: number, r: number): Wall => ({ x0, z0, x1, z1, r })

/** Runs of closed tiles along each side of a free row (or column), each as one long wall. */
function edges(free: (c: number, r: number) => boolean): Wall[] {
  const walls: Wall[] = [], h = TILE / 2
  for (const [across, length, width] of [[false, COLS, ROWS], [true, ROWS, COLS]] as const) {
    const test = (i: number, j: number) => across ? free(j, i) : free(i, j)
    for (let j = 0; j < width; j++) for (const s of [-1, 1]) {
      let start = -1
      for (let i = 0; i <= length; i++) {
        const edge = i < length && test(i, j) && !test(i, j + s)
        if (edge && start < 0) start = i
        if (!edge && start >= 0) {
          const a = start * TILE - h, b = i * TILE - h, k = j * TILE + s * h
          walls.push(across ? bar(k, a, k, b, 0.05) : bar(a, k, b, k, 0.05))
          start = -1
        }
      }
    }
  }
  return walls
}
const clutter = CLUTTER.map(({ x, z, yaw, length, r }) => { const k = length / 2 - r, u = Math.sin(yaw) * k, v = Math.cos(yaw) * k; return bar(x - u, z - v, x + u, z + v, r) })
const BAYS = [MARKET.bay, SLIP.bay, ...TRAWLERS.map(t => t.bay)]
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
/** Iron bollards along the edge of the quay, solid as anything here. */
export const BOLLARDS: Point[] = tiles.flatMap(([c, r]) => at(c, r) === 'w' ? DIRS.flatMap(([x, z]) => {
  const p = { x: c * TILE + x * 4.45, z: r * TILE + z * 4.45 }
  return at(c + x, r + z) === '~' && (c + r) % 2 === 0 ? [p] : []
}) : [])
/** Every solid thing that never moves. There is nothing along the edge of the quay to stop you but the bollards. */
export const WALLS: Wall[] = [...edges((c, r) => !solid(c, r)), ...clutter, ...BOLLARDS.map(p => bar(p.x, p.z, p.x, p.z, 0.32))]
/** The same with the water's edge as well, for finding a way about and a safe place to put things. */
export const BOUNDS: Wall[] = [...edges(open), ...clutter]
/** Room between a line and the nearest of some walls (m). */
export const room = (a: Point, b: Point, walls: Wall[] = BOUNDS) => walls.reduce((d, w) => Math.min(d, apart(a.x, a.z, b.x, b.z, w)), Infinity)

/** Room either side of the way from the middle of each tile to the middle of the next, in each direction. Negative if it is shut. */
const gaps = new Map(tiles.map(t => [t[1] * COLS + t[0], DIRS.map(([x, z]) => { const n: Tile = [t[0] + x, t[1] + z]; return open(...n) ? room(centre(t), centre(n)) : -1 })]))
const NARROW = 2.1 // the truck needs this much each side
/** Ways out of a tile for the truck. */
export const exits = (t: Tile) => (gaps.get(t[1] * COLS + t[0]) ?? []).flatMap((g, d) => g > NARROW ? [d] : [])
/** Tiles with room to stop, turn and be found in: where the truck is put back, and the dry ones where dropped things land. */
const berths = tiles.filter(t => '.qw'.includes(at(...t)) && room(centre(t), centre(t)) > 3.4 && exits(t).length > 1)
export const roomy = berths.filter(t => at(...t) !== 'w')

/** Best way from one tile to another without turning round. `dir` is the way the driver is facing. Keeps to the dry, hard ground. `not`: a way it mustn't arrive. */
export function route(from: Tile, to: Tile, dir: number, tow = false, not = -1): [Tile, number][] | undefined {
  interface State { tile: Tile; dir: number; cost: number; last?: State }
  const key = (t: Tile, d: number) => (t[1] * COLS + t[0]) * 4 + d, best = new Map<number, number>([[key(from, dir), 0]]), edge: State[] = [{ tile: from, dir, cost: 0 }]
  while (edge.length) {
    let k = 0
    for (let i = 1; i < edge.length; i++) if (edge[i].cost < edge[k].cost) k = i
    const [s] = edge.splice(k, 1), { tile: t, dir: d } = s
    if (s.cost > best.get(key(t, d))!) continue
    if (t[0] === to[0] && t[1] === to[1] && d !== not) {
      const path: [Tile, number][] = []
      for (let q: State | undefined = s; q; q = q.last) path.unshift([q.tile, q.dir])
      return path
    }
    const gap = gaps.get(t[1] * COLS + t[0])
    for (const n of exits(t)) {
      if (n === (d + 2) % 4) continue
      const next: Tile = [t[0] + DIRS[n][0], t[1] + DIRS[n][1]], g = gap![n], ground = at(...next)
      const cost = s.cost + (',s'.includes(ground) ? 2.5 : ground === 'w' ? 1.8 : 1) + (n === d ? 0 : tow ? 1.2 : 0.4) + (g < 3.6 ? tow ? 6 : 1.5 : 0)
      if (cost < (best.get(key(next, n)) ?? Infinity)) { best.set(key(next, n), cost); edge.push({ tile: next, dir: n, cost, last: s }) }
    }
  }
}

/** A smooth line through a list of [tile, direction entered], `off` metres left of the middle of the road. */
export function lane(path: [Tile, number][], off: number, loop = false): Point[] {
  const points: Point[] = [], last = path.length - 1
  path.forEach(([tile, into], i) => {
    const out = i < last ? path[i + 1][1] : loop ? path[0][1] : into, c = centre(tile)
    const [ix, iz] = DIRS[into], [ox, oz] = DIRS[out], h = TILE / 2
    // Left of a direction (x, z) is (z, -x).
    const a = { x: c.x - ix * h + iz * off, z: c.z - iz * h - ix * off }, b = { x: c.x + ox * h + oz * off, z: c.z + oz * h - ox * off }
    const m = into === out ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : { x: c.x + (iz + oz) * off, z: c.z - (ix + ox) * off }
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = 1 - t
      points.push({ x: u * u * a.x + 2 * u * t * m.x + t * t * b.x, z: u * u * a.z + 2 * u * t * m.z + t * t * b.z })
    }
    if (i === last && !loop) points.push(b)
  })
  return points
}

/** True on the flat, false on the pavement beside a road. */
export function flatAt(x: number, z: number) {
  const [c, r] = tileAt(x, z)
  if (at(c, r) !== '.') return !solid(c, r)
  const dx = x - c * TILE, dz = z - r * TILE, ex = Math.abs(dx) > KERB ? Math.sign(dx) : 0, ez = Math.abs(dz) > KERB ? Math.sign(dz) : 0
  if (ex && ez) return !solid(c + ex, r) && !solid(c, r + ez) && !solid(c + ex, r + ez)
  return !solid(c + ex, r + ez)
}

export type Bill = 'cone' | 'pots' | 'splash' | 'lamp' | 'boat'
/** Something that gives way when it is hit. `facing`: the way a lamp's arm points. */
export interface Thing extends Post { kind: 'lamp' | 'pots' | 'cone'; facing: number }
const thing = (kind: Thing['kind'], x: number, z: number, facing = 0): Thing => ({ kind, x, z, facing, r: kind === 'cone' ? 0.3 : kind === 'pots' ? 0.8 : 0.12, dx: 0, dz: 0, down: false, wobble: 0, soft: kind !== 'lamp' })
/** Beside every other stretch of road that has a building or the edge of the map along it, half a metre behind the kerb. */
const lamps = () => tiles.filter(([c, r]) => at(c, r) === '.').flatMap(([c, r], i) => {
  const sides = DIRS.map((_, d) => d).filter(d => solid(c + DIRS[d][0], r + DIRS[d][1]))
  if (i % 2 || !sides.length || sides.length > 2 || sides.length === 2 && (sides[0] + sides[1]) % 2) return []
  const d = sides[(i / 2) % sides.length], [x, z] = DIRS[d]
  return BAYS.some(b => far(b, { x: c * TILE, z: r * TILE }) < 8) ? [] : [thing('lamp', c * TILE + x * (KERB + 0.5), r * TILE + z * (KERB + 0.5), Math.atan2(-x, -z))]
})
/** Lamps out on the quays, where there is no kerb. */
const QUAY: [number, number, number][] = [[70, 55, 0], [105, 55, 0], [140, 55, 0], [168, 55, 0], [55, 75, Math.PI / 2], [55, 98, Math.PI / 2], [185, 70, -Math.PI / 2], [185, 90, -Math.PI / 2], [90, 115, Math.PI], [145.6, 105, Math.PI / 2], [146, 125.4, 0.6], [195, 136, -Math.PI / 2], [96, 135.6, 0], [55, 136, 0], [212, 164.7, Math.PI], [236, 164.7, Math.PI]]
/** Lobster pots, stacked wherever somebody got tired of carrying them. */
const POTS: [number, number][] = [[64.6, 55.2], [66.7, 54.9], [115, 55.2], [147, 55], [175, 55], [55, 82], [55, 84.2], [185, 78], [185, 96], [89, 105], [91, 105.3], [195, 98], [146, 134.8], [61, 136.1], [88, 136.1], [195, 146], [195, 148.2], [227, 164.4], [229.1, 164.2], [239, 164], [204.8, 66], [51, 163], [165, 135], [167.2, 135.2]]
const CONES: [number, number][] = [[46.5, 155.6], [46.5, 144.4], [69, 136], [81, 136], [204.6, 47], [235.4, 47], [176, 104.6], [177.6, 135.4], [172.4, 135.4], [154, 131.6]]

/** The harbour as the truck feels it. `movers` holds whatever is solid and moves: other vehicles, boats on trailers and the bridge's gates. */
export class Harbour implements Ground {
  readonly things: Thing[] = [...lamps(), ...QUAY.map(([x, z, a]) => thing('lamp', x, z, a)), ...POTS.map(([x, z]) => thing('pots', x, z, x * 7)), ...CONES.map(([x, z]) => thing('cone', x, z))]
  readonly bridge: Bridge
  movers: Wall[] = []
  readonly walls: Wall[] = [...WALLS]
  private kinds: Record<string, Surface>
  constructor(snow = false, seed = 0) {
    this.bridge = new Bridge(seed)
    if (snow) this.walls.push(bar(TREE.x, TREE.z, TREE.x, TREE.z, TREE.r))
    const grip = snow ? 0.75 : 1, drag = snow ? 1.15 : 1, soft = { grip: 0.75 * grip, drag: 9 * drag }, wet = { grip: 0.52 * grip, drag }
    this.kinds = { ',': soft, s: soft, w: wet, p: wet, '.': { grip, drag } }
  }
  surfaceAt(x: number, z: number) { return this.kinds[at(...tileAt(x, z))] ?? this.kinds['.'] }
  /** Nothing under you but the tide. */
  wet(x: number, z: number) { const t = at(...tileAt(x, z)); return t === '~' || t === 'p' && x > SLIP.wet || t === 'B' && !this.bridge.carries(z) }
  heightAt(x: number, z: number) { return this.wet(x, z) ? SEABED : at(...tileAt(x, z)) === 'p' ? (SLIP.top - x) * SLIP.slope : flatAt(x, z) ? 0 : KERB_HEIGHT }
  postsNear(x: number, z: number) { return this.things.filter(p => !p.down && Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7) }
  wallsNear(x: number, z: number, reach = 5) {
    const near = (w: Wall) => x > Math.min(w.x0, w.x1) - w.r - reach && x < Math.max(w.x0, w.x1) + w.r + reach && z > Math.min(w.z0, w.z1) - w.r - reach && z < Math.max(w.z0, w.z1) + w.r + reach
    return [...this.walls, ...this.movers, ...this.bridge.rails].filter(near)
  }
  /** Middle of the closest roomy tile that is at least `min` metres away and passes the test. */
  clearNear(x: number, z: number, min = 0, ok: (p: Point) => boolean = () => true, wet = false): Point {
    let best: Point = START, distance = Infinity
    for (const t of wet ? berths : roomy) {
      const p = centre(t), d = Math.hypot(p.x - x, p.z - z)
      if (d >= min && d < distance && ok(p)) { best = p; distance = d }
    }
    return best
  }
  /** Where a truck that goes over the edge comes down: the nearest open water with room for all of it, clear of the trawlers. */
  splashdown({ x, z, yaw }: Pose): Point {
    const s = Math.sin(yaw), c = Math.cos(yaw), afloat = (p: Point) => [-3.9, -2, 0, 2, 3.9].every(l => [-1.7, 1.7].every(w => this.wet(p.x + s * l + c * w, p.z + c * l - s * w)))
      && TRAWLERS.every(t => { const u = Math.sin(t.yaw) * 5, v = Math.cos(t.yaw) * 5; return apart(p.x - s * 2.2, p.z - c * 2.2, p.x + s * 2.2, p.z + c * 2.2, { x0: t.x - u, z0: t.z - v, x1: t.x + u, z1: t.z + v, r: 2.4 }) > 1.6 })
    for (let d = 2; d < 14; d += 0.5) for (let k = 0; k < 16; k++) { const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, p = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }; if (afloat(p)) return p }
    return { x: x + s * 6, z: z + c * 6 }
  }
}
/** The Christmas tree, on the quay at the head of the basin. */
export const TREE = { x: 119, z: 45.2, r: 1.8 }
