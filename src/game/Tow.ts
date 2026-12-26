import { centre, room, roomy, SLIP } from '../world/Harbour'
import type { Harbour, Home, Point, Pose, Thing } from '../world/Harbour'
import { clamp, closestOnSegments } from './Vehicle'
import type { Vehicle, Wall } from './Vehicle'

/** The hitch is this far behind the middle of the truck, and the trailer's wheels this far behind the hitch (m). */
export const HITCH = 4.1, BAR = 5
const FOLD = 1.48 // the furthest the trailer can fold round towards the side of the truck (rad)
const BOW = 2.4, STERN = 2.7, BEAM = 1.15 // half sizes of a small boat (m), from the trailer's wheels
const AFLOAT = -2.75 // how far down it goes before it floats off its trailer (m)
export const RING = 3.4 // radius of the ring to stop in (m)
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ahead = (p: Pose, d: number): Point => ({ x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d })

/** A boat on its trailer, as a wall. */
export function shape(p: Pose): Wall { const f = ahead(p, BOW), b = ahead(p, -STERN); return { x0: b.x, z0: b.z, x1: f.x, z1: f.z, r: BEAM } }
/** parked: waiting to be hitched up. adrift: rolling to a stop after breaking loose. leaving: down the slipway and away. */
export type BoatState = 'parked' | 'towed' | 'adrift' | 'leaving' | 'gone'

/** A small boat on a trailer: in the yard, behind the truck, or on its way out to sea. No forces, only geometry. */
export class Boat implements Pose {
  x: number
  z: number
  y = 0
  /** Bow up (rad). */
  pitch = 0
  /** Roll (rad), positive to its left: it rocks a little on its wheels, and more on the water. */
  roll = 0
  yaw: number
  state: BoatState = 'parked'
  speed = 0
  readonly home: Home
  private bar = BAR
  /** Still being drawn straight out of where it was parked: the way it pointed and where it was. It can't touch its neighbours. */
  private berth?: Pose
  private age = 0
  /** Where it broke loose, and where it is rolling to. */
  private drift: [from: Pose, to: Pose] = [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0 }]
  private way: Point[] = []
  constructor(home: Home) { this.home = home; this.x = home.x; this.z = home.z; this.yaw = home.yaw }

  get wall() { return shape(this) }
  get afloat() { return this.y < AFLOAT + 0.3 }
  get solid() { return this.state === 'parked' || this.state === 'leaving' && !this.afloat }
  /** Where to stop the truck to hitch up. */
  get ring(): Point { return ahead(this, 9.2) }
  /** True if the back of the truck is towards the boat, or at least its side. */
  faces(v: Vehicle) {
    const dx = v.position.x - this.x, dz = v.position.z - this.z, d = Math.hypot(dx, dz) || 1, f = v.forward
    return (f.x * dx + f.z * dz) / d > -0.65
  }
  hitch(v: Vehicle) {
    const h = hitchOf(v)
    this.state = 'towed'; this.berth = { x: this.x, z: this.z, yaw: this.yaw }; this.bar = Math.max(1, Math.hypot(h.x - this.x, h.z - this.z)); this.follow(v, 0)
  }
  /** A trailer: the wheels keep their distance from the hitch and never slip sideways. */
  private follow(v: Vehicle, dt: number) {
    const h = hitchOf(v), old = this.yaw
    this.bar += clamp(BAR - this.bar, -4.5 * dt, 4.5 * dt)
    if (this.berth) { // out first, turning its bow to the truck as it comes
      const { x, z, yaw } = this.berth, s = Math.sin(yaw), c = Math.cos(yaw), side = (h.x - x) * c - (h.z - z) * s
      const out = Math.max((this.x - x) * s + (this.z - z) * c, (h.x - x) * s + (h.z - z) * c - Math.sqrt(Math.max(0, this.bar ** 2 - side * side)))
      this.x = x + s * out; this.z = z + c * out
      this.yaw += angle(Math.atan2(h.x - this.x, h.z - this.z) - this.yaw) * Math.min(1, dt * 6)
      if (out > 7.4 || Math.abs(side) > this.bar) this.berth = undefined
      return
    }
    let yaw = Math.atan2(h.x - this.x, h.z - this.z)
    const fold = angle(yaw - v.yaw)
    if (Math.abs(fold) > FOLD) yaw = v.yaw + Math.sign(fold) * FOLD
    this.yaw = yaw; this.x = h.x - Math.sin(yaw) * this.bar; this.z = h.z - Math.cos(yaw) * this.bar
    if (dt) this.roll += (clamp(angle(yaw - old) / dt * v.speed * -0.03, -0.16, 0.16) - this.roll) * Math.min(1, dt * 5)
  }
  /**
   * One step behind the truck. Returns how hard the boat hit something solid (m/s), after moving the truck back out of it,
   * and anything it knocked over.
   */
  tow(v: Vehicle, dt: number, harbour: Harbour): { hit: number; felled: Thing[] } {
    const before = { x: this.x, z: this.z, yaw: this.yaw }
    this.follow(v, dt)
    if (this.berth) return { hit: 0, felled: [] }
    let hit = 0
    const felled: Thing[] = [], walls = harbour.wallsNear(this.x, this.z, 6)
    for (let pass = 0; pass < 3; pass++) {
      let clear = true
      for (const w of walls) {
        const part = shape(this), [a, b] = closestOnSegments(part.x0, part.z0, part.x1, part.z1, w.x0, w.z0, w.x1, w.z1)
        let nx = a[0] - b[0], nz = a[1] - b[1]
        const d = Math.hypot(nx, nz), depth = part.r + w.r - d
        if (depth <= 0) continue
        clear = false
        if (d > 1e-4) { nx /= d; nz /= d } else { const l = Math.hypot(this.x - b[0], this.z - b[1]) || 1; nx = (this.x - b[0]) / l; nz = (this.z - b[1]) / l }
        // How fast the part that touched was moving: with the boat, and round its wheels.
        const spin = angle(this.yaw - before.yaw) / dt, rx = a[0] - this.x, rz = a[1] - this.z
        hit = Math.max(hit, -(((this.x - before.x) / dt + spin * rz) * nx + ((this.z - before.z) / dt - spin * rx) * nz))
        // Swing the boat clear if the bar allows it; the truck gives way for the rest.
        this.x += nx * depth; this.z += nz * depth
        const h = hitchOf(v), l = Math.hypot(h.x - this.x, h.z - this.z) || 1, give = l - this.bar
        v.position.x -= (h.x - this.x) / l * give; v.position.z -= (h.z - this.z) / l * give
        this.yaw = Math.atan2(h.x - this.x, h.z - this.z)
        const into = v.velocity.x * nx + v.velocity.z * nz
        if (into < 0) { v.velocity.x -= nx * into; v.velocity.z -= nz * into; v.velocity.x *= 0.985; v.velocity.z *= 0.985 }
      }
      if (clear) break
    }
    for (const p of harbour.things) {
      if (p.down || Math.abs(p.x - this.x) > 6 || Math.abs(p.z - this.z) > 6) continue
      const w = shape(this), [a, b] = closestOnSegments(p.x, p.z, p.x, p.z, w.x0, w.z0, w.x1, w.z1)
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) >= w.r + p.r) continue
      const s = v.speed || 1
      p.down = true; p.dx = v.velocity.x / s; p.dz = v.velocity.z / s; felled.push(p)
      if (!p.soft) { v.velocity.x *= 0.6; v.velocity.z *= 0.6 }
    }
    return { hit, felled }
  }
  /** The bar breaks: it rolls to a clear spot near by. */
  breakLoose(v: Vehicle, harbour: Harbour) {
    this.drift = [{ x: this.x, z: this.z, yaw: this.yaw }, resting(this, v, harbour)]
    this.state = 'adrift'; this.age = 0; this.berth = undefined
  }
  /** Puts it straight behind the truck, after the truck has been moved. */
  line(v: Vehicle) { const h = hitchOf(v); this.berth = undefined; this.bar = BAR; this.yaw = v.yaw; this.x = h.x - Math.sin(v.yaw) * BAR; this.z = h.z - Math.cos(v.yaw) * BAR }
  /** Lets go by the slipway: it finds its own way to the top, slides down and motors off. */
  leave() { this.state = 'leaving'; this.way = [...SLIP.way]; this.speed = 1; this.age = 0 }

  step(dt: number, truck: Point): 'afloat' | undefined {
    this.age += dt
    if (this.state === 'adrift') {
      const t = Math.min(1, this.age / 1.1), k = t * (2 - t), [a, b] = this.drift
      this.x = a.x + (b.x - a.x) * k; this.z = a.z + (b.z - a.z) * k; this.yaw = a.yaw + angle(b.yaw - a.yaw) * k; this.roll = Math.sin(t * 14) * 0.12 * (1 - t)
      if (t === 1) { this.state = 'parked'; this.roll = 0 }
    }
    if (this.state !== 'leaving') return
    const [aim] = this.way
    if (!aim) { this.state = 'gone'; return }
    const was = this.afloat, turn = angle(Math.atan2(aim.x - this.x, aim.z - this.z) - this.yaw), near = Math.hypot(aim.x - this.x, aim.z - this.z)
    if (near < (was ? 5 : 1.2)) this.way.shift()
    const rate = was ? 0.7 : 2
    this.yaw += clamp(turn, -rate * dt, rate * dt)
    // Slow while it turns on the quay, quick down the slope, then the engine starts.
    const want = was ? 7.5 : Math.abs(turn) > 0.35 ? 0.4 : this.y < 0 ? 6 : 3.2
    this.speed += clamp(want - this.speed, -5 * dt, 3.5 * dt)
    this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt
    const slope = this.x > SLIP.top && !was ? SLIP.slope : 0
    this.y = was ? AFLOAT + Math.sin(this.age * 3) * 0.08 : Math.max(AFLOAT, Math.min(0, (SLIP.top - this.x) * SLIP.slope))
    this.pitch += ((was ? 0.05 + this.speed * 0.012 : -slope) - this.pitch) * Math.min(1, dt * 5)
    this.roll += ((was ? Math.sin(this.age * 2.3) * 0.07 - turn * 0.1 : 0) - this.roll) * Math.min(1, dt * 4)
    if (!this.y) { // keep off the truck on the way round it
      const dx = this.x - truck.x, dz = this.z - truck.z, d = Math.hypot(dx, dz) || 1
      if (d < 7) { this.x += dx / d * (7 - d) * 1.4 * dt; this.z += dz / d * (7 - d) * 1.4 * dt }
    }
    if (this.afloat && !was) return 'afloat'
  }
}
export function hitchOf(v: Vehicle): Point { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); return { x: v.position.x - s * HITCH, z: v.position.z - c * HITCH } }

/** Can a boat stand here, with room for the truck to get to its bow? */
export const fits = (p: Pose) => {
  const ring = ahead(p, 9.2), w = shape(p)
  return room({ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }) > w.r + 0.6 && room({ x: ring.x - 4, z: ring.z }, { x: ring.x + 4, z: ring.z }) > 0.8 && room({ x: ring.x, z: ring.z - 4 }, { x: ring.x, z: ring.z + 4 }) > 0.8
}
/** The nearest place for a boat to stand, clear of the truck and of other boats, turned as little as possible. */
function resting(p: Boat, v: Vehicle, harbour: Harbour): Pose {
  const { x, z } = v.position, off = (q: Point) => Math.hypot(q.x - p.x, q.z - p.z)
  for (const q of roomy.map(centre).sort((a, b) => off(a) - off(b))) for (const yaw of [0, 1, 2, 3].map(k => k * Math.PI / 2).sort((a, b) => Math.abs(angle(a - p.yaw)) - Math.abs(angle(b - p.yaw)))) {
    const pose = { ...q, yaw }, w = shape(pose)
    if (fits(pose) && room({ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }, harbour.movers) > w.r + 0.5 && room({ x, z }, { x, z }, [w]) > 5) return pose
  }
  return { x: p.x, z: p.z, yaw: p.yaw }
}
