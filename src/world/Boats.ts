import { Group } from 'three'
import type { Boat } from '../game/Tow'
import { CREAM, crateAt, DARK, GLASS, solid, STEEL, wheel } from '../models'
import { TRAWLERS, WATER } from './Harbour'
import type { Home, Pose, Trawler } from './Harbour'
import { Batch, shade } from './Shapes'
import type { Colour, Place } from './Shapes'

type XZ = [number, number]
const WHITE = 0xf4f3ee, WOOD = 0xb98a57, NAVY = 0x2b3f63
/** The outline of a hull seen from above, bow along +z: `w` wide and `l` long. blunt: how square the bow is, 0 to 1. */
const hull = (w: number, l: number, blunt = 0): XZ[] => {
  const h = w / 2, half: XZ[] = [[h * 0.82, -l / 2], [h, -l * 0.2], [h, l * 0.12], [h * 0.8, l * 0.3], [h * (0.36 + blunt * 0.2), l * 0.44]]
  return [...half, [0, l / 2], ...half.map(([x, z]): XZ => [-x, z]).reverse()]
}
const scaled = (list: XZ[], x: number, z = x): XZ[] => list.map(([a, b]) => [a * x, b * z])
/** A hull with its deck let in below the rail: `deep` from the keel to the rail. */
function body(b: Batch, w: number, l: number, deep: number, { side, stripe, rail, deck, blunt = 0, sunk = 0.3 }: { side: Colour; stripe: Colour; rail: Colour; deck: Colour; blunt?: number; sunk?: number }, place: Place = {}) {
  const out = hull(w, l, blunt), y = place.y ?? 0, base = scaled(out, 0.74, 0.8)
  b.prism(stripe, base, deep * 0.45, { ...place, y }, 1.2)
  b.prism(side, scaled(out, 0.88, 0.89), deep * 0.55, { ...place, y: y + deep * 0.45 }, 1.1, deck)
  const inner = scaled(out, 0.84, 0.9), rim = scaled(out, 1.0)
  // The rail, all the way round, a little proud of the deck.
  out.forEach((_, i) => {
    const j = (i + 1) % out.length, [ax, az] = rim[i], [bx, bz] = rim[j], [cx, cz] = inner[i], [dx, dz] = inner[j], mx = (ax + bx + cx + dx) / 4, mz = (az + bz + cz + dz) / 4, len = Math.hypot(bx - ax, bz - az)
    b.box(rail, w * 0.09, sunk, len * 1.02, { x: (place.x ?? 0) + mx, y: y + deep, z: (place.z ?? 0) + mz, ry: Math.atan2(bx - ax, bz - az) })
  })
}
/** A sail or a flag standing up along the boat, its corners given as [along, up]. */
const sail = (b: Batch, colour: Colour, corners: XZ[], place: Place) => {
  const pts = corners.map(([z, y]): XZ => [y, z]), area = pts.reduce((s, [x, z], i) => { const [u, w] = pts[(i + 1) % pts.length]; return s + x * w - u * z }, 0)
  b.prism(colour, area > 0 ? pts : [...pts].reverse(), 0.08, { ...place, rz: Math.PI / 2 })
}

/** A small motor boat, keel at `y` = 0.45, on a trailer with its hitch towards +z. */
export class BoatModel {
  readonly root = new Group()
  constructor({ colour }: Home) {
    const b = new Batch(), t = new Batch()
    body(b, 2.3, 5.3, 0.95, { side: WHITE, stripe: colour, rail: shade(colour, 1.05), deck: 0xd9b98a, sunk: 0.16 }, { y: 0.45, z: -0.1 })
    const y = 1.42
    b.poly(shade(colour, 1.1), scaled(hull(1.86, 4.7), 1).filter(([, z]) => z > 0.4), { y: y + 0.09, z: -0.1 }) // the foredeck
    b.box(CREAM, 0.12, 0.02, 1.5, { y: y + 0.1, z: 1.2 }).box(STEEL, 0.1, 0.16, 0.4, { y: y + 0.1, z: 2 })
    b.box(GLASS, 1.6, 0.5, 0.1, { y: y + 0.05, z: 0.5, rx: -0.5 }).box(0x8fb9c6, 1.3, 0.3, 0.05, { y: y + 0.16, z: 0.56, rx: -0.5 })
    for (const s of [-1, 1]) b.box(GLASS, 0.08, 0.36, 0.7, { x: s * 0.84, y: y + 0.05, z: 0.1 }).box(WHITE, 0.6, 0.3, 0.55, { x: s * 0.42, y, z: -0.5 }).box(colour, 0.6, 0.4, 0.14, { x: s * 0.42, y: y + 0.2, z: -0.82 })
    b.box(WHITE, 1.6, 0.28, 0.5, { y, z: -1.8 }).box(0xe5772e, 0.4, 0.12, 0.4, { x: 0.45, y: y + 0.28, z: -1.8 })
    b.box(DARK, 0.5, 0.6, 0.6, { y: y - 0.02, z: -2.72 }).box(colour, 0.52, 0.12, 0.62, { y: y + 0.3, z: -2.72 }).box(DARK, 0.16, 1.1, 0.2, { y: y - 1.1, z: -2.85 }) // outboard
    // The trailer.
    for (const s of [-1, 1]) t.box(STEEL, 0.12, 0.14, 4.2, { x: s * 0.62, y: 0.42, z: -0.4 }).box(STEEL, 0.12, 0.12, 1.9, { x: s * 0.32, y: 0.42, z: 2.4, ry: -s * 0.36 }).box(0xd8452f, 0.3, 0.14, 0.08, { x: s * 0.72, y: 0.56, z: -2.5 }).box(DARK, 0.36, 0.08, 0.8, { x: s * 1.06, y: 0.72, z: 0 })
    t.box(STEEL, 1.9, 0.12, 0.14, { y: 0.36 }).box(STEEL, 1.6, 0.1, 0.12, { y: 0.42, z: -2.4 }).box(STEEL, 0.16, 0.5, 0.16, { y: 0.42, z: 3 })
    const g = wheel(0.36, 0.26, STEEL)
    for (const s of [-1, 1]) t.add(g, DARK, { x: s * 1.06, y: 0.36 })
    this.root.rotation.order = 'YXZ'
    this.root.add(solid(b), solid(t)) // the trailer goes down with it, and is out of sight by the time it floats
  }
  update(b: Boat) {
    this.root.visible = b.state !== 'gone'
    this.root.position.set(b.x, b.y, b.z); this.root.rotation.set(-b.pitch, b.yaw, b.roll)
    this.root.children[1].visible = !b.afloat
  }
}

/** A trawler tied up alongside, bow along +z: a wheelhouse aft, a gantry, a net drum and a deck full of crates. The origin is at the waterline. */
export function trawler({ colour }: Trawler) {
  const b = new Batch(), y = 1.5
  body(b, 4.4, 14, 2.6, { side: colour, stripe: 0xa3392e, rail: WHITE, deck: 0x9a7550, blunt: 0.6, sunk: 0.5 }, { y: -1.1 })
  for (let i = 0; i < 7; i++) b.box(shade(0x9a7550, 0.86 + (i % 3) * 0.09), 0.46, 0.02, 9.5, { x: -1.5 + i * 0.5, y, z: 0.2 })
  // Wheelhouse, with its windows looking forward.
  b.box(WHITE, 2.9, 1.9, 3, { y, z: -4 }).box(GLASS, 2.95, 0.7, 2.4, { y: y + 1, z: -3.75 }).box(colour, 3.2, 0.2, 3.4, { y: y + 1.9, z: -4 }).box(shade(WHITE, 0.92), 2.7, 0.06, 2.9, { y: y + 2.1, z: -4 })
  b.cylinder(0xe5772e, 0.4, 1.1, { x: -0.7, y: y + 2.1, z: -4.8 }, 10).cylinder(DARK, 0.42, 0.25, { x: -0.7, y: y + 3.2, z: -4.8 }, 10).box(WHITE, 1.3, 0.12, 0.28, { x: 0.5, y: y + 2.6, z: -3.9, ry: 0.5 }).cylinder(STEEL, 0.07, 0.6, { x: 0.5, y: y + 2.1, z: -3.9 }, 6)
  b.cylinder(0xe5772e, 0.42, 0.12, { x: 1.5, y: y + 0.9, z: -4.6, rz: -Math.PI / 2 }, 12).cylinder(WHITE, 0.2, 0.14, { x: 1.5, y: y + 0.9, z: -4.6, rz: -Math.PI / 2 }, 10)
  // Mast, boom and stays.
  b.cylinder(0xd8a24a, 0.13, 6.2, { y, z: -2 }, 8, 0.08).box(0xd8a24a, 0.14, 0.14, 5, { y: y + 3.4, z: 0.3, rx: -0.22 }).box(0xe9dfc6, 0.04, 0.04, 8.2, { y: y + 3.1, z: 1.9, rx: 0.68 })
  b.cylinder(STEEL, 0.55, 2.3, { x: -1.15, y: y + 0.55, z: -6, rz: -Math.PI / 2 }, 12).cylinder(0x3f8f6a, 0.8, 1.7, { x: -0.85, y: y + 0.55, z: -6, rz: -Math.PI / 2 }, 12) // the net, on its drum
  ;[[-1, 0.3, 0], [0.1, 0.1, 2], [1.1, 0.4, 1], [-0.9, 2, 3], [0.3, 1.9, 4]].forEach(([x, z, look]) => crateAt(b, look, 1.05, { x, y, z, ry: (look - 2) * 0.05 }))
  crateAt(b, 3, 1, { x: 0, y: y + 0.52, z: 0.5, ry: 0.2 })
  b.cylinder(0xe9dfc6, 0.5, 0.2, { x: 0, y, z: 4.3 }, 10).cylinder(DARK, 0.18, 0.5, { x: 0, y, z: 5.4 }, 8)
  for (const s of [-1, 1]) for (const z of [-4, -1, 2]) b.cylinder(DARK, 0.42, 0.24, { x: s * 2.2 - 0.12, y: 0.55, z, rz: -Math.PI / 2 }, 10) // fenders
  return b
}
/** The boat the bridge opens for: a ketch with tan sails, bow along +z. The origin is at the waterline. */
export function ketch() {
  const b = new Batch(), y = 1.0
  body(b, 3.6, 11, 1.7, { side: NAVY, stripe: 0xa3392e, rail: WOOD, deck: 0xc79a62, sunk: 0.2 }, { y: -0.7 })
  b.taper(WHITE, 1.9, 0.7, 3.6, 1.7, 3.3, { y, z: -0.2 }).box(GLASS, 1.92, 0.24, 2.6, { y: y + 0.25, z: -0.2 }).box(WOOD, 1.5, 0.08, 1, { y: y + 0.7, z: -0.4 }).box(DARK, 1.7, 0.03, 1.8, { y: y + 0.02, z: -3.2 }).box(WOOD, 0.12, 0.12, 2.2, { y: y + 0.2, z: 5.9 })
  b.cylinder(0xd8a24a, 0.12, 9.5, { y, z: 1.2 }, 8, 0.07).cylinder(0xd8a24a, 0.1, 6, { y, z: -3.6 }, 8, 0.06)
  const tan = 0xc4552e, out = 0.95 // the booms are let right out, so the sails show from above
  sail(b, tan, [[-0.2, 1.6], [-3.8, 1.8], [-2.8, 6.2], [-0.2, 8.8]], { y, z: 1.2, ry: out }); sail(b, shade(tan, 1.15), [[0.3, 8.4], [5, 0.7], [0.7, 1]], { y, z: 1.2, ry: 0.16 }); sail(b, shade(tan, 0.9), [[-0.2, 1.4], [-2.4, 1.6], [-1.6, 4], [-0.2, 5.4]], { y, z: -3.6, ry: out })
  b.box(0xd8a24a, 0.12, 0.12, 3.7, { x: -Math.sin(out) * 1.9, y: y + 1.55, z: 1.2 - Math.cos(out) * 1.9, ry: out })
  return b
}
/** Something small on a mooring, bow along +z: a rowing boat, a day boat or a yacht with its sails down. */
export function moored(kind: number, colour: number) {
  const b = new Batch()
  if (kind === 0) {
    body(b, 1.7, 4, 0.8, { side: colour, stripe: shade(colour, 0.7), rail: WOOD, deck: 0x8a6a48, sunk: 0.14 }, { y: -0.3 })
    for (const z of [-1.1, 0, 0.9]) b.box(0xd9b98a, 1.3, 0.08, 0.36, { y: 0.56, z })
    for (const s of [-1, 1]) b.box(0xd9b98a, 0.08, 0.06, 2.6, { x: s * 0.4, y: 0.66, z: -0.2, ry: s * 0.08 })
  } else if (kind === 1) {
    body(b, 2.3, 5.8, 1.1, { side: WHITE, stripe: colour, rail: colour, deck: 0xd9b98a, sunk: 0.16 }, { y: -0.35 })
    b.box(WHITE, 1.4, 0.9, 1.5, { y: 0.75, z: 0.5 }).box(GLASS, 1.45, 0.4, 1.2, { y: 1.1, z: 0.6 }).box(colour, 1.6, 0.1, 1.8, { y: 1.65, z: 0.5 }).box(DARK, 0.5, 0.6, 0.5, { y: 0.7, z: -2.9 }).box(0xe5772e, 0.7, 0.3, 0.7, { x: -0.3, y: 0.75, z: -1.4 })
  } else {
    body(b, 2.4, 7.4, 1.2, { side: colour, stripe: 0x9b3b30, rail: WHITE, deck: 0xc79a62, sunk: 0.14 }, { y: -0.4 })
    b.taper(WHITE, 1.4, 0.5, 2.6, 1.2, 2.4, { y: 0.8, z: 0.3 }).box(GLASS, 1.42, 0.2, 1.9, { y: 0.95, z: 0.3 }).cylinder(0xe9e4d8, 0.09, 8, { y: 0.8, z: 0.9 }, 7).box(shade(colour, 1.1), 0.32, 0.32, 2.9, { y: 2, z: -0.8 }).box(DARK, 1.2, 0.03, 1.4, { y: 0.83, z: -2.3 })
  }
  return b
}

/** Boats on moorings in the inner basin and off the beach, out of the way of the bridge's traffic. */
const MOORINGS: [kind: number, colour: number, x: number, z: number, yaw: number][] = [
  [2, 0x3f8f86, 76, 80, 0.5], [0, 0xe5772e, 84, 90, 1.2], [1, 0x3f7fc1, 95, 84, 0.4], [0, 0x74b98a, 72, 91, -0.5], [2, 0xd8b048, 99, 77, 2.8], [2, NAVY, 144, 78, -0.4], [1, 0xc4552e, 154, 88, 0.7], [0, 0x4fb0c9, 164, 80, -0.9], [1, 0x74b98a, 165, 91, 2.4], [0, 0xe98a7a, 147, 91, 0.2],
  [2, 0x3f8f86, 70, 187, 1.7], [0, 0xd8452f, 56, 184, 0.9], [1, 0xe9b43a, 30, 190, 2.1], [2, 0xc4552e, 160, 178, -1.2], [1, 0x3f7fc1, 172, 190, -0.7], [0, 0xf0b43c, 150, 168, 0.6],
]
/** Everything afloat that isn't going anywhere, bobbing. */
export class Fleet {
  readonly root = new Group()
  private all: { m: Group; pose: Pose; big: number }[] = []
  readonly ketch = new Group()
  constructor() {
    const add = (b: Batch, pose: Pose, big: number) => { const m = new Group(); m.add(solid(b)); m.rotation.order = 'YXZ'; m.position.set(pose.x, WATER, pose.z); m.rotation.y = pose.yaw; this.root.add(m); this.all.push({ m, pose, big }) }
    for (const t of TRAWLERS) add(trawler(t), t, 0.3)
    for (const [kind, colour, x, z, yaw] of MOORINGS) add(moored(kind, colour), { x, z, yaw }, 1)
    this.ketch.add(solid(ketch())); this.ketch.rotation.order = 'YXZ'; this.root.add(this.ketch)
  }
  update(time: number, passing: Pose) {
    this.all.forEach(({ m, pose, big }, i) => {
      m.position.y = WATER + Math.sin(time * 1.3 + i * 1.7) * 0.09 * big; m.rotation.z = Math.sin(time * 1.1 + i * 2.3) * 0.06 * big; m.rotation.x = Math.sin(time * 0.9 + i) * 0.03 * big
      m.rotation.y = pose.yaw + (big === 1 ? Math.sin(time * 0.25 + i) * 0.12 : 0)
    })
    this.ketch.position.set(passing.x, WATER + Math.sin(time * 1.4) * 0.07, passing.z); this.ketch.rotation.set(Math.sin(time * 1.2) * 0.02, passing.yaw, Math.sin(time) * 0.05)
  }
}
