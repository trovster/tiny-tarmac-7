import { Group, Mesh, MeshBasicMaterial } from 'three'
import type { BufferGeometry, Object3D } from 'three'
import type { Item } from './game/Shift'
import { KINDS } from './game/Traffic'
import type { Kind, Mover } from './game/Traffic'
import { clamp, CAPACITY, TUNING } from './game/Vehicle'
import type { Vehicle } from './game/Vehicle'
import { Batch, flat, shade } from './world/Shapes'
import type { Place } from './world/Shapes'

const RED = 0xdf3b30
export const DARK = 0x26272d, STEEL = 0x8f949c, CREAM = 0xf3ead6, GLASS = 0x2c3f4d
/** How far the bed and cab stand above the chassis (m), and the underside of the bed in the body's own frame. */
const RAISE = 0.4, UNDER = 0.85, WHEEL = 0.52
const paint = flat() // shared by everything that moves
/** Moving things are lifted and warmed at night, so the truck and its boxes still stand out. */
export const vehicleMood = (glow: number) => { paint.color.setRGB(1 + glow * 2.4, 1 + glow * 1.5, 1 + glow * 0.5) }
const lamps = { head: new MeshBasicMaterial({ color: 0xfff2cf }), tail: new MeshBasicMaterial({ color: 0x7a1d1a }) }
export const solid = (b: Batch) => b.mesh(paint)

export function wheel(r: number, w: number, hub: number) {
  const b = new Batch()
  b.cylinder(DARK, r, w, { x: -w / 2, rz: -Math.PI / 2 }, 14).cylinder(hub, r * 0.55, w + 0.05, { x: -w / 2 - 0.025, rz: -Math.PI / 2 }, 8).box(STEEL, w + 0.08, r * 0.9, 0.12, { y: -r * 0.45 })
  return b.geometry()
}
/** Where each box sits on the bed: [x, y, z, size, turn]. Bigger ones at the bottom, so all five show from above. */
const SLOTS: [number, number, number, number, number][] = [
  [0, 1.12, -2.35, 2.4, 0.02], [0, 1.12, 0.1, 2.4, -0.03], [0.08, 2.33, -2.1, 2, 0.14], [-0.05, 2.33, -0.05, 1.95, -0.12], [0.02, 3.34, -1.1, 1.65, 0.3],
]
const LAYER = [0, 0, 1, 1, 2]
export const boxSize = (i: number) => SLOTS[clamp(i, 0, CAPACITY - 1)][3]

/** A colour for each kind of crate, and the fish in it. The same colours are in ui/UI.ts. */
const CRATES = [0x4fb0c9, 0xf0b43c, 0x74b98a, 0xe98a7a, 0xa58fd0], FISH = [0x8f9c9a, 0x3f78a8, 0xe5772e, 0xf2a08c, 0xd8452f]
const ROTTEN = 0x8ea05a
const items = new Map<string, BufferGeometry>()

/** A fish lying on its side, `l` long, nose along +x. */
function fish(b: Batch, colour: number, l: number, place: Place) {
  const at = b.offset, { x = 0, y = 0, z = 0, ry = 0 } = place
  b.blob(colour, l * 0.34, { ...place, sx: 1.15, sy: 0.32, sz: 0.5 }).blob(shade(colour, 1.45), l * 0.25, { x: x + Math.sin(ry) * l * 0.06, y: y + l * 0.03, z: z + Math.cos(ry) * l * 0.06, ry, sx: 1.1, sy: 0.34, sz: 0.4 })
  b.poly(shade(colour, 0.8), [[-l * 0.3, 0], [-l * 0.52, -l * 0.17], [-l * 0.52, l * 0.17]], { x, y: y + l * 0.05, z, ry }).disc(DARK, l * 0.035, x + Math.cos(ry) * l * 0.26, z - Math.sin(ry) * l * 0.26, y + l * 0.1, 6)
  b.offset = at
}
/** A slatted crate of fish on ice, `w` across. Once it has gone off the ice is water and the fish are green. */
function crate(b: Batch, { look, off }: Item, w: number) {
  const c = off ? shade(CRATES[look], 0.72) : CRATES[look], h = w * 0.5, d = w * 0.8, dark = shade(c, 0.66), t = w * 0.05
  b.box(dark, w - t, h * 0.5, d - t)
  for (let i = 0; i < 3; i++) { const y = h * (0.04 + i * 0.33); for (const s of [-1, 1]) b.box(c, w, h * 0.27, t, { y, z: s * (d - t) / 2 }).box(c, t, h * 0.27, d, { y, x: s * (w - t) / 2 }) }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(dark, w * 0.1, h * 1.02, w * 0.1, { x: x * w * 0.455, z: z * (d / 2 - w * 0.045) })
  b.box(off ? 0x77885a : 0xe4f4fa, w * 0.9, h * 0.26, d * 0.88, { y: h * 0.5 })
  if (!off) for (let i = 0; i < 12; i++) b.box(i % 2 ? 0xffffff : 0xc9e8f3, w * 0.11, w * 0.06, w * 0.1, { x: ((i * 37 % 11) / 10 - 0.5) * w * 0.74, y: h * 0.73, z: ((i * 23 % 9) / 8 - 0.5) * d * 0.66, ry: i, rx: 0.3 })
  const f = off ? ROTTEN : FISH[look], y = h * 0.8
  if (look === 4) for (const [x, z] of [[-0.2, -0.12], [0.19, 0.13]]) { // crabs
    b.blob(f, w * 0.13, { x: x * w, y, z: z * w, sy: 0.55, sx: 1.25 })
    for (const s of [-1, 1]) { b.blob(shade(f, 1.15), w * 0.055, { x: (x + s * 0.17) * w, y: y + 0.02, z: (z + 0.1) * w }); for (let i = 0; i < 3; i++) b.box(shade(f, 0.8), w * 0.12, w * 0.03, w * 0.03, { x: (x + s * 0.17) * w, y, z: (z - 0.08 + i * 0.05) * w, ry: s * (i - 1) * 0.5 }) }
  } else for (let i = 0; i < 3; i++) fish(b, f, w * (look === 3 ? 0.52 : 0.72), { x: (i - 1) * w * 0.03, y, z: (i - 1) * d * 0.27, ry: (i % 2 ? Math.PI : 0) + 0.12 * (i - 1) + look * 0.05 })
}
function itemGeometry(item: Item, size: number) {
  const key = `${item.look}${!!item.off},${size}`
  let g = items.get(key)
  if (!g) { const b = new Batch(); crate(b, item, size); items.set(key, g = b.geometry()) }
  return g
}
/** A crate, `size` across. */
export function itemMesh(item: Item, size: number) {
  const m = new Mesh(itemGeometry(item, size), paint)
  m.castShadow = m.receiveShadow = true
  return m
}
/** Crates for the stalls and decks that never move, drawn straight into something else. */
export const crateAt = (b: Batch, look: number, size: number, place: Place) => { const o = b.offset ?? {}, { x = 0, y = 0, z = 0, ry = 0 } = place, a = o.ry ?? 0; b.offset = { x: (o.x ?? 0) + x * Math.cos(a) + z * Math.sin(a), y: (o.y ?? 0) + y, z: (o.z ?? 0) - x * Math.sin(a) + z * Math.cos(a), ry: a + ry }; crate(b, { look }, size); b.offset = o }

export class Truck {
  readonly root = new Group()
  private body = new Group()
  private wheels: Object3D[] = []
  private boxes: Mesh[]
  private beacons: Mesh
  private head: Mesh
  private tail: Mesh
  private spin = 0
  /** Extra lean of each layer of boxes (rad) and its speed: each follows the one below. */
  private stack = [0, 0, 0]
  private rate = [0, 0, 0]

  constructor() {
    const base = new Batch(), b = new Batch(), head = new Batch(), tail = new Batch(), lift = -0.92
    // Chassis: stays with the wheels while the body sways above it.
    base.box(DARK, 0.3, 0.16, 0.7, { y: 0.45, z: -3.8 }).box(DARK, 1.5, 0.3, 7, { y: 0.45 }).box(DARK, 2.7, 0.34, 0.3, { y: 0.4, z: 3.55 }).box(STEEL, 0.5, 0.45, 1.2, { x: 1.1, y: 0.35, z: 0.2 }).box(STEEL, 0.5, 0.45, 1.2, { x: -1.1, y: 0.35, z: 0.2 })
    // Bed: planks, side rails and a headboard.
    b.box(0x9b3029, 2.9, 0.22, 5.3, { y: 0.85, z: -1.1 })
    for (let i = 0; i < 9; i++) b.box(shade(0x9a7550, 0.9 + (i % 3) * 0.08), 0.29, 0.06, 5.1, { x: -1.24 + i * 0.31, y: 1.06, z: -1.1 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.5, 5.3, { x: s * 1.44, y: 1.05, z: -1.1 }).box(shade(RED, 0.72), 0.16, 0.08, 5.3, { x: s * 1.44, y: 1.55, z: -1.1 })
      for (let i = 0; i < 5; i++) b.box(shade(RED, 0.72), 0.17, 0.5, 0.14, { x: s * 1.45, y: 1.05, z: -3.6 + i * 1.25 })
    }
    b.box(RED, 2.9, 0.5, 0.12, { y: 1.05, z: -3.7 }).box(CREAM, 1.6, 0.26, 0.06, { y: 1.16, z: -3.78 })
    b.box(shade(RED, 0.8), 2.9, 1.5, 0.14, { y: 1.05, z: 1.5 })
    // Cab: a fat, round-shouldered box with a big windscreen.
    b.taper(RED, 2.94, 1.15, 2.1, 2.94, 2.1, { y: 0.7, z: 2.68 }).taper(GLASS, 2.84, 0.78, 2.1, 2.5, 1.0, { y: 1.85, z: 2.58 })
    b.taper(0x7fa3b0, 2.3, 0.64, 2.14, 2.06, 1.16, { y: 1.93, z: 2.62 }) // sky in the windscreen
    b.taper(RED, 2.58, 0.24, 1.24, 2.4, 1.02, { y: 2.6, z: 2.42 }).box(CREAM, 0.5, 0.03, 0.96, { y: 2.83, z: 2.42 }).box(CREAM, 2.96, 0.16, 2.12, { y: 1.5, z: 2.68 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.85, 0.12, { x: s * 1.32, y: 1.84, z: 3.52, rx: -0.6 }).box(RED, 0.12, 0.85, 0.12, { x: s * 1.3, y: 1.84, z: 1.75 })
      b.box(DARK, 0.4, 0.07, 0.07, { x: s * 1.62, y: 2.1, z: 3.3 }).box(DARK, 0.1, 0.5, 0.34, { x: s * 1.78, y: 1.8, z: 3.3 })
      head.box(0xffffff, 0.5, 0.3, 0.1, { x: s * 1.02, y: 0.98, z: 3.72 })
      tail.box(0xffffff, 0.42, 0.18, 0.08, { x: s * 1.15, y: 0.88, z: -3.78 })
    }
    b.box(DARK, 1.3, 0.42, 0.08, { y: 0.88, z: 3.73 }).cylinder(STEEL, 0.13, 2.1, { x: -1.22, y: 1.1, z: 1.68 }, 8).cylinder(DARK, 0.16, 0.2, { x: -1.22, y: 3.2, z: 1.68 }, 8)
    b.box(DARK, 1.5, 0.08, 0.34, { y: 2.84, z: 2.08 })
    b.box(DARK, 2, RAISE, 6.6, { y: UNDER - RAISE, z: -0.2 }) // the frame, never taller than the bed's floor
    const lights = new Batch()
    for (const s of [-1, 1]) lights.cylinder(0xff9d2e, 0.17, 0.2, { x: s * 0.55, y: 2.92, z: 2.08 }, 8)
    this.beacons = lights.mesh(new MeshBasicMaterial({ vertexColors: true }), false)
    this.head = head.mesh(lamps.head.clone(), false); this.tail = tail.mesh(lamps.tail.clone(), false)
    this.boxes = SLOTS.map(() => new Mesh(undefined, paint))
    for (const m of this.boxes) m.castShadow = m.receiveShadow = true
    this.body.add(solid(b), this.head, this.tail, this.beacons, ...this.boxes)
    const chassis = solid(base), g = wheel(WHEEL, 0.44, CREAM)
    this.wheels = [[-1, TUNING.rearAxle], [1, TUNING.rearAxle], [-1, TUNING.frontAxle], [1, TUNING.frontAxle]].map(([s, z]) => {
      const pivot = new Group(), m = new Mesh(g, paint)
      m.castShadow = true; pivot.add(m); pivot.position.set(s * TUNING.wheelX, 0, z); return pivot
    })
    chassis.position.y = lift; this.body.position.y = lift + RAISE
    this.root.add(chassis, this.body, ...this.wheels)
  }
  /** World position of a box slot, for boxes hopping on and off. */
  slot(i: number) {
    const [x, y, z] = SLOTS[clamp(i, 0, CAPACITY - 1)]
    this.root.updateMatrixWorld()
    return this.body.localToWorld(this.root.position.clone().set(x, y, z))
  }
  /** Headlamps on or off. */
  lights(on: boolean) { (this.head.material as MeshBasicMaterial).color.set(on ? 0xfff2cf : 0x8f8b80) }
  /**
   * The highest a wheel's middle can be drawn: just under the bed as it leans. A hard sway would carry the wheels up through
   * the planks, so past this they sink into the road instead, which can't be seen from above. See "wheels" in tests/sim.test.mjs.
   */
  private ceiling(x: number) {
    const a = this.body.rotation.z, low = x - Math.sign(a) * 0.25 // the edge of the tyre that the bed comes down on
    return this.body.position.y + UNDER * Math.cos(a) + (low + UNDER * Math.sin(a)) * Math.tan(a) - WHEEL - 0.02
  }
  update(v: Vehicle, alpha: number, dt: number, load: Item[], time: number) {
    const { position, rotation } = v.interpolated(alpha)
    this.root.position.copy(position); this.root.quaternion.copy(rotation)
    this.body.rotation.z = v.roll - v.lean
    this.stack.forEach((_, i) => { // each layer chases the one below: further, and a little later
      const goal = (i ? this.stack[i - 1] : 0) + v.lean * 0.3
      this.rate[i] += ((goal - this.stack[i]) * 90 - this.rate[i] * 7) * dt
      this.stack[i] += this.rate[i] * dt
    })
    this.boxes.forEach((m, i) => {
      const [x, y, z, , turn] = SLOTS[i], tilt = this.stack[LAYER[i]]
      m.visible = i < load.length
      if (m.visible) m.geometry = itemGeometry(load[i], SLOTS[i][3])
      m.position.set(x + Math.sin(tilt) * (0.5 + LAYER[i] * 1.1), y, z)
      m.rotation.set(0, turn, -tilt * 0.8)
    })
    this.spin += v.signedSpeed * dt / WHEEL
    this.wheels.forEach((w, i) => {
      w.position.y = Math.min(v.wheels[i].mount.y - v.wheels[i].length + 0.09, this.ceiling(w.position.x))
      w.rotation.set(0, i > 1 ? -v.steerAngle : 0, 0); w.children[0].rotation.x = this.spin
    })
    ;(this.tail.material as MeshBasicMaterial).color.set(v.reversing ? 0xffffff : v.braking ? 0xff4a3a : 0x7a1d1a)
    ;(this.beacons.material as MeshBasicMaterial).color.setScalar(v.boxes === CAPACITY || v.reversing ? 0.55 + 0.6 * Math.max(0, Math.sin(time * 9)) : 0.6)
  }
}

type Build = (b: Batch, colour: number) => void
const windows = (b: Batch, w: number, l: number, y: number, h: number) => { for (const s of [-1, 1]) for (let z = -l / 2 + 0.6; z < l / 2 - 0.3; z += 1.15) b.box(GLASS, 0.06, h, 0.85, { x: s * w / 2, y, z }) }
const BODIES: Record<Kind, Build> = {
  bus(b, c) { // to the beach, with the top down
    b.box(c, 2.6, 1.7, 8.5, { y: 0.4 }).box(CREAM, 2.62, 0.3, 8.52, { y: 1.95 }).box(shade(CREAM, 0.9), 2.4, 0.1, 8.3, { y: 2.2 })
    windows(b, 2.62, 8, 1.05, 0.75)
    b.box(GLASS, 2.3, 0.8, 0.08, { y: 1.05, z: 4.23 })
    for (const s of [-1, 1]) b.box(c, 0.1, 0.6, 8.4, { x: s * 1.24, y: 2.25 })
    b.box(c, 2.5, 0.9, 0.1, { y: 2.25, z: 4.2 }).box(c, 2.5, 0.6, 0.1, { y: 2.25, z: -4.2 })
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      b.box(0xd8a24a, 0.85, 0.16, 0.6, { x: s * 0.62, y: 2.5, z: 3 - i * 1.2 }).box(0xb9853a, 0.85, 0.5, 0.14, { x: s * 0.62, y: 2.5, z: 2.72 - i * 1.2 })
      if ((i * 3 + s) % 4) b.box([0x4fb0c9, 0xe98a7a, 0x74b98a][i % 3], 0.46, 0.5, 0.34, { x: s * 0.62, y: 2.62, z: 3 - i * 1.2 }).blob([0xe8b896, 0x9a6b4a, 0xd9a07c][(i + s + 3) % 3], 0.2, { x: s * 0.62, y: 3.3, z: 3 - i * 1.2 }) // passengers
    }
  },
  van(b, c) { // ice creams, with one on the roof
    b.box(CREAM, 2.2, 1, 5.5, { y: 0.4 }).box(c, 2.2, 1.3, 3.8, { y: 1.4, z: -0.85 }).taper(GLASS, 2.1, 0.8, 1.5, 1.8, 0.7, { y: 1.4, z: 1.75 }).box(CREAM, 1.9, 0.12, 3.9, { y: 2.7, z: -0.8 }).box(c, 2.22, 0.3, 5.52, { y: 0.75 })
    for (const s of [-1, 1]) { b.box(GLASS, 0.06, 0.8, 1.9, { x: s * 1.1, y: 1.6, z: -0.7 }); for (let i = 0; i < 6; i++) b.box(i % 2 ? CREAM : 0xdf5a4a, 0.6, 0.06, 0.36, { x: s * 1.35, y: 2.45, z: -1.6 + i * 0.36, rz: s * -0.35 }) }
    b.cone(0xd9a05c, 0.5, 1.5, { y: 3, z: 0.55, rx: -Math.PI / 2 }, 9).blob(0xfff3ea, 0.6, { y: 3.05, z: 0.75 }).blob(0xf08fa8, 0.44, { y: 3.15, z: 1.2 }).blob(0xd8452f, 0.16, { y: 3.2, z: 1.65 })
  },
  lorry(b, c) { // refrigerated, with a fish on top
    b.box(c, 2.4, 1.6, 1.8, { y: 0.5, z: 2.7 }).taper(GLASS, 2.3, 0.7, 1.6, 2, 1.1, { y: 2.1, z: 2.7 }).box(shade(c, 1.15), 2.1, 0.14, 1.1, { y: 2.8, z: 2.7 }).box(DARK, 2.2, 0.4, 7.2, { y: 0.5 })
    b.box(0xf1f3f2, 2.5, 2.4, 5.1, { y: 0.9, z: -1.05 }).box(c, 2.52, 0.4, 5.12, { y: 1.3, z: -1.05 }).box(0xdfe4e4, 2.3, 0.06, 4.9, { y: 3.3, z: -1.05 }).box(STEEL, 1.5, 0.5, 0.6, { y: 2.9, z: 1.7 })
    fish(b, c, 3, { y: 3.4, z: -1.05, ry: Math.PI / 2 })
  },
  car(b, c) { // off sailing, with a dinghy on the roof
    b.taper(c, 2.1, 0.75, 3.9, 1.98, 3.7, { y: 0.35 }).taper(GLASS, 1.86, 0.55, 2.3, 1.45, 1.45, { y: 1.1, z: -0.25 }).taper(c, 1.5, 0.14, 1.5, 1.25, 1.2, { y: 1.64, z: -0.25 }).box(STEEL, 1.9, 0.08, 0.1, { y: 1.82, z: 0.2 }).box(STEEL, 1.9, 0.08, 0.1, { y: 1.82, z: -0.8 })
    b.box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: 1.97 }).box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: -1.97 })
    b.prism(CREAM, [[0.55, -1.7], [0.62, 0.4], [0, 1.8], [-0.62, 0.4], [-0.55, -1.7]], 0.4, { y: 1.9, z: -0.3 }, 0.7, shade(CREAM, 0.94)).box(0xd8452f, 0.12, 0.05, 2.8, { y: 2.31, z: -0.3 })
  },
  tractor(b, c) {
    b.box(c, 1, 0.8, 2.2, { y: 0.8, z: 0.8 }).box(shade(c, 1.2), 0.9, 0.06, 2, { y: 1.6, z: 0.8 }).box(DARK, 1, 0.5, 0.1, { y: 0.9, z: 1.92 }).cylinder(DARK, 0.09, 1.1, { x: 0.3, y: 1.6, z: 1.3 }, 7)
    b.box(c, 1.5, 0.5, 1.4, { y: 0.8, z: -0.9 }).box(DARK, 0.7, 0.6, 0.2, { y: 1.3, z: -1.3 }).box(CREAM, 1.6, 0.12, 1.7, { y: 2.6, z: -0.8 })
    for (const x of [-0.7, 0.7]) for (const z of [-1.5, -0.1]) b.box(DARK, 0.08, 1.4, 0.08, { x, y: 1.25, z })
    for (const s of [-1, 1]) b.cylinder(DARK, 0.85, 0.42, { x: s * 0.9 - 0.21, y: 0.85, z: -0.9, rz: -Math.PI / 2 }, 14).cylinder(0xe9b43a, 0.42, 0.48, { x: s * 0.9 - 0.24, y: 0.85, z: -0.9, rz: -Math.PI / 2 }, 9)
  },
}
/** The other vehicles: oversized, and they sway too. */
export class TrafficModel {
  readonly root = new Group()
  private body = new Group()
  private wheels: Mesh[] = []
  private brakes: Mesh
  private spin = 0
  constructor(m: Mover) {
    const { length, width, axle } = KINDS[m.kind], head = new Batch(), tail = new Batch(), small = m.kind === 'car' || m.kind === 'tractor', r = small ? 0.4 : 0.48, g = wheel(r, 0.34, STEEL)
    const add = (to: Group, x: number, z: number) => { const w = new Mesh(g, paint); w.position.set(x, r, z); w.castShadow = true; this.wheels.push(w); to.add(w) }
    const lights = (w: number, l: number) => { for (const s of [-1, 1]) { head.box(0xffffff, 0.42, 0.24, 0.08, { x: s * (w / 2 - 0.36), y: 0.72, z: l / 2 + 0.02 }); tail.box(0xffffff, 0.34, 0.2, 0.08, { x: s * (w / 2 - 0.3), y: 0.75, z: -l / 2 - 0.02 }) } }
    const b = new Batch()
    BODIES[m.kind](b, m.colour); lights(width, length)
    this.body.add(solid(b))
    for (const s of [-1, 1]) for (const z of m.kind === 'tractor' ? [axle] : [-axle, axle]) add(this.root, s * (width / 2 - 0.2), z)
    this.root.add(this.body)
    this.brakes = tail.mesh(lamps.tail.clone(), false)
    this.body.add(head.mesh(lamps.head, false), this.brakes)
  }
  update(m: Mover, dt: number) {
    this.root.position.set(m.x, 0, m.z); this.root.rotation.y = m.yaw; this.body.rotation.z = -m.lean
    this.spin += m.v * dt / 0.48
    for (const w of this.wheels) w.rotation.x = this.spin
    ;(this.brakes.material as MeshBasicMaterial).color.set(m.v < 0.3 ? 0xff4a3a : 0x7a1d1a)
  }
}
