import { BAY, exits, Harbour, headingOf, HOMES, MARKET, SLIP, START, tileAt, TRAWLERS } from '../world/Harbour'
import type { Bill, Point, Pose, Thing } from '../world/Harbour'
import { angle, Boat, fits, RING, shape } from './Tow'
import { Traffic } from './Traffic'
import { apart, CAPACITY, clamp, TUNING, Vehicle } from './Vehicle'
import type { DriveInput, Wall } from './Vehicle'

export type JobKind = 'fish' | 'boat'
export type ShiftId = 'catch' | 'slip' | 'sunset' | 'night' | 'christmas'
export interface ShiftDef { id: ShiftId; name: string; jobs: JobKind[]; traffic: number; seed: number; par: number; melt: number }
/** par: the bot's time (s), checked by tests/sim.test.mjs. Beat it for the second star. melt: how long the ice lasts (s). */
export const SHIFTS: ShiftDef[] = [
  { id: 'catch', name: 'Fresh Catch', jobs: ['fish', 'fish'], traffic: 2, seed: 0, par: 130, melt: 75 },
  { id: 'slip', name: 'Slip Away', jobs: ['boat', 'fish', 'boat'], traffic: 3, seed: 3, par: 195, melt: 60 },
  { id: 'sunset', name: 'Red Sky', jobs: ['fish', 'boat', 'fish'], traffic: 4, seed: 1, par: 185, melt: 60 },
  { id: 'night', name: 'Night Tide', jobs: ['boat', 'fish', 'boat'], traffic: 5, seed: 5, par: 225, melt: 60 },
  { id: 'christmas', name: 'Christmas', jobs: ['fish', 'boat', 'fish', 'boat'], traffic: 6, seed: 2, par: 305, melt: 70 },
]
export const KNOCK_SPEED = 4 // a hit harder than this (m/s) loses what you are carrying
const GRACE = 1 // seconds before anything else can be lost
export const LAND = 0.9 // seconds a dropped crate spends in the air
const SPOIL = 9 // once the ice has gone, seconds between one crate spoiling and the next
const DIP = 0.75, SOAK = 2.3 // seconds until the truck hits the water, and until it is back on the quay
export const starsFor = (def: ShiftDef, time: number, lost: number) => [true, time <= def.par, lost === 0]

/** What you pay for hitting, how much (£), and why. */
export const BILLS: Record<Bill, { cost: number; why: string }> = {
  cone: { cost: 5, why: 'That was a cone' },
  pots: { cost: 20, why: 'Lobsters on the loose' },
  splash: { cost: 50, why: 'Fished out of the harbour' },
  lamp: { cost: 250, why: 'Bill from the harbour master' },
  boat: { cost: 400, why: 'That boat had a bow' },
}

/** A crate of fish. look: which fish (0 to 4). off: its ice melted, and it shows. */
export interface Item { look: number; off?: boolean }
/** A crate lying about. from: where it was thrown from. */
export interface Loose extends Point { id: number; age: number; item: Item; from: Point }
export type TargetKind = 'item' | 'trawler' | 'market' | 'boat' | 'slip'
export interface ShiftEvent {
  type: 'job' | 'pickup' | 'load' | 'loaded' | 'drop' | 'melting' | 'spoil' | 'knock' | 'bill' | 'bump' | 'honk' | 'bell' | 'nose' | 'hitch' | 'adrift' | 'leave' | 'afloat' | 'over' | 'splash' | 'fished' | 'done'
  at: Point; power?: number; loose?: Loose; item?: Item; bill?: Bill; boat?: Boat
}
/** Over the edge. from: the pose it left the quay in, to: where it comes down. */
interface Dunk { age: number; from: Pose; to: Point; wet: boolean }

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** One shift: the whole game without any drawing. */
export class Shift {
  readonly def: ShiftDef
  readonly harbour: Harbour
  readonly vehicle = new Vehicle()
  readonly traffic: Traffic
  readonly boats = HOMES.map(h => new Boat(h))
  events: ShiftEvent[] = []
  time = 0
  running = false
  done = false
  /** Index of the job being done. */
  job = 0
  /** Standing in a bay while crates are loaded or unloaded: the truck can't be driven. */
  busy = false
  /** On the truck, from the bottom up. The last is the first to come off, or to be lost. */
  stack: Item[] = []
  dropped: Loose[] = []
  /** Seconds until the next crate spoils, while there is fish about. */
  ice = 0
  /** The boat for this job. */
  boat?: Boat
  dunk?: Dunk
  /** Crates thrown off or spoiled, and boats that broke loose. */
  lost = 0
  /** How many of each thing you have hit and have to pay for. */
  readonly hits: Record<Bill, number> = { cone: 0, pots: 0, splash: 0, lamp: 0, boat: 0 }
  private crates = 0 // still on the trawler
  private catches = 0 // fish jobs and boats finished so far
  private left = 0
  private grace = 0
  private wait = 0
  private toppled = 0
  private told = false
  private ids = 0
  private body: Wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: TUNING.halfWidth }

  constructor(def: ShiftDef) {
    this.def = def
    this.harbour = new Harbour(def.id === 'christmas', def.seed)
    this.traffic = new Traffic(def.traffic)
    this.vehicle.reset(START.x, START.z, START.yaw)
    this.begin()
  }
  get kind(): JobKind { return this.def.jobs[Math.min(this.job, this.def.jobs.length - 1)] }
  get onboard() { return this.stack.length }
  get towing() { return this.boat?.state === 'towed' }
  /** Everything you have to pay (£). */
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  get trawler() { return TRAWLERS[(this.def.seed + this.catches) % TRAWLERS.length] }
  /** Crates picked up and not yet sold, wherever they are. */
  private get fish() { return [...this.dropped.map(d => d.item), ...this.stack] }
  /** How much ice is left, 0 to 1, or undefined with nothing to keep cold. */
  get cold() { return this.kind !== 'fish' || this.crates || this.done || !this.fish.length ? undefined : this.fish.some(f => f.off) ? 0 : clamp(this.ice / this.def.melt, 0, 1) }
  /** Where the arrow points: something dropped first, then whatever the job needs next. */
  get target(): Point & { kind: TargetKind } {
    const [p] = this.dropped
    if (p) return { x: p.x, z: p.z, kind: 'item' }
    if (this.kind === 'fish') return this.crates ? { ...this.trawler.bay, kind: 'trawler' } : { ...MARKET.bay, kind: 'market' }
    return this.boat && !this.towing ? { ...this.boat.ring, kind: 'boat' } : { ...SLIP.bay, kind: 'slip' }
  }
  private emit(type: ShiftEvent['type'], more: Partial<ShiftEvent> = {}) { this.events.push({ type, at: { x: this.vehicle.position.x, z: this.vehicle.position.z }, ...more }) }
  private carry() { this.vehicle.setBoxes(this.stack.length) }

  /** Sets up the current job. */
  private begin() {
    this.boat = undefined; this.told = false; this.wait = 0
    if (this.kind === 'fish') this.crates = CAPACITY
    else this.boat = this.boats[(this.def.seed + this.left) % this.boats.length]
  }
  private finish() {
    this.job++
    this.done = this.job === this.def.jobs.length
    if (!this.done) this.begin()
    this.emit(this.done ? 'done' : 'job')
  }
  /** Standing within `r` of a place. */
  private at(p: Point, r: number, slow = 1.3) { return !this.dunk && far(this.vehicle.position, p) < r && this.vehicle.speed < slow }

  step(dt: number, input: DriveInput) {
    const v = this.vehicle, { harbour, traffic } = this, { bridge } = harbour
    if (this.busy || this.done) input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    harbour.movers = [...traffic.movers.map(m => m.wall), ...this.boats.flatMap(b => b.solid ? [b.wall] : [])]
    const dipping = !!this.dunk
    if (dipping) this.dip(dt)
    else v.step(dt, input, harbour)
    const towed = this.towing && !dipping ? this.boat!.tow(v, dt, harbour) : undefined
    if (towed) v.velocity.multiplyScalar(1 - 0.2 * dt) // the weight of the boat
    const s = Math.sin(v.yaw) * 2.25, c = Math.cos(v.yaw) * 2.25, { x, z } = v.position
    Object.assign(this.body, { x0: x - s, z0: z - c, x1: x + s, z1: z + c })
    const boats = this.boats.flatMap(b => b.state === 'gone' || b.afloat ? [] : [b.wall])
    traffic.step(dt, v, boats, bridge.ringing ? bridge.gates : [])
    if (bridge.step(dt, [this.body, ...boats, ...traffic.movers.map(m => m.wall)])) this.emit('bell', { at: bridge.gates[0] && { x: 120, z: 120 } })
    for (const b of this.boats) if (b.step(dt, v.position) === 'afloat') this.emit('afloat', { at: { x: b.x, z: b.z }, boat: b })
    for (const m of traffic.honks) this.emit('honk', { at: { x: m.x, z: m.z } })
    this.toppled = !this.dunk && v.up.y < 0.4 ? this.toppled + dt : 0
    if (this.toppled > 1.5 || !Number.isFinite(v.position.x)) this.recover()
    this.grace -= dt
    for (const b of this.dropped) b.age += dt
    if (this.done) return
    this.melt(dt)
    if (dipping) return
    // Two wheels over the edge and there's no going back.
    if (v.wheels.filter(w => harbour.wet(w.point.x, w.point.z)).length > 1) { this.fall(); return }

    const { wall, bump, post } = v.events, felled = [...v.events.felled, ...towed?.felled ?? []] as Thing[]
    for (const p of felled) this.charge(p.kind, p)
    if (wall > 1) {
      this.emit('bump', { power: wall })
      for (const m of traffic.movers) if (far(m, v.position) < 8) m.leanSpeed += wall * 0.12
    } else if (post > 1 && !felled.length) this.emit('bump', { power: post })
    else if (bump > 0.8) this.emit('bump', { power: bump * 0.5 })
    if (towed) {
      const b = this.boat!
      if (towed.hit > 1) this.emit('bump', { power: towed.hit })
      if (towed.hit > KNOCK_SPEED || wall > KNOCK_SPEED) this.adrift(towed.hit > KNOCK_SPEED ? 'boat' : undefined)
      else if (harbour.wet(b.x, b.z)) { this.emit('splash', { at: { x: b.x, z: b.z }, boat: b }); this.grace = 0; this.adrift('splash') }
    } else if (wall > KNOCK_SPEED || felled.some(p => p.kind === 'lamp')) this.knock()

    this.collect()
    if (this.kind === 'fish') this.trade(dt)
    else this.pull(dt)
  }

  /** The truck is filled beside the trawler; at the market the crates come off one at a time. */
  private trade(dt: number) {
    const bay = this.crates ? this.trawler.bay : MARKET.bay
    if (!this.busy && !this.dropped.length && this.at(bay, BAY)) { this.busy = true; this.wait = 0.5 }
    if (!this.busy || (this.wait -= dt) > 0) return
    this.wait = 0.55
    if (this.crates) {
      const item: Item = { look: CAPACITY - this.crates-- }
      this.stack.push(item); this.carry(); this.emit('load', { item })
      if (!this.crates) { this.busy = false; this.ice = this.def.melt; this.emit('loaded') }
      return
    }
    const item = this.stack.pop()!
    this.carry(); this.emit('drop', { item })
    if (!this.onboard) { this.busy = false; this.catches++; this.finish() }
  }
  /** The ice melts from the moment the last crate is on, and then they go off one by one. */
  private melt(dt: number) {
    if (this.kind !== 'fish' || this.crates || this.busy) return
    const was = this.ice, item = this.fish.findLast(f => !f.off) // from the top, where it's warmest
    if (!item) return
    this.ice -= dt
    if (was > 15 && this.ice <= 15 && !this.fish.some(f => f.off)) this.emit('melting')
    if (this.ice > 0) return
    this.ice = SPOIL; item.off = true; this.lost++
    this.emit('spoil', { item })
  }
  /** Hitching up, and letting go by the slipway. */
  private pull(dt: number) {
    const b = this.boat!, v = this.vehicle
    if (b.state === 'parked') {
      const here = this.at(b.ring, RING), faces = b.faces(v)
      if (here && !faces) { if (!this.told) this.emit('nose'); this.told = true } else if (far(v.position, b.ring) > RING * 2) this.told = false
      this.wait = here && faces ? this.wait + dt : 0
      if (this.wait > 0.35) { this.wait = 0; b.hitch(v); this.emit('hitch', { boat: b }) }
    } else if (b.state === 'towed') {
      this.wait = this.at(SLIP.bay, BAY) ? this.wait + dt : 0
      if (this.wait < 0.4) return
      b.leave(); this.left++
      this.emit('leave', { boat: b }); this.finish()
    }
  }
  private collect() {
    const v = this.vehicle, f = v.forward
    for (const b of [...this.dropped]) {
      if (b.age < LAND || this.onboard === CAPACITY || this.busy) continue
      const dx = b.x - v.position.x, dz = b.z - v.position.z
      if (Math.abs(dx * f.x + dz * f.z) > TUNING.halfLength + 0.9 || Math.abs(dx * f.z - dz * f.x) > TUNING.halfWidth + 0.9) continue
      this.dropped.splice(this.dropped.indexOf(b), 1)
      this.stack.push(b.item); this.carry(); this.emit('pickup', { loose: b, item: b.item })
    }
  }
  private charge(bill: Bill, { x, z }: Point) { this.hits[bill]++; this.emit('bill', { bill, at: { x, z } }) }
  /** Throws the top crate on to a clear spot near by, away from the truck and from anything else lying about. */
  private knock() {
    if (this.grace > 0 || !this.onboard || this.busy) return
    const { x, z } = this.vehicle.position
    const spot = this.harbour.clearNear(x, z, 7, p => !this.dropped.some(b => far(b, p) < 3) && this.clear(p))
    const loose: Loose = { ...spot, id: ++this.ids, age: 0, from: { x, z }, item: this.stack.pop()! }
    this.dropped.push(loose); this.carry()
    this.grace = GRACE; this.lost++
    this.emit('knock', { loose, item: loose.item })
  }
  /** The tow bar breaks. bill: what the boat did to deserve it, if it wasn't the truck. */
  private adrift(bill?: 'boat' | 'splash') {
    if (this.grace > 0) return
    const b = this.boat!
    this.grace = GRACE; this.lost++
    if (bill) this.charge(bill, b)
    b.breakLoose(this.vehicle, this.harbour); this.emit('adrift', { boat: b, bill })
  }
  /** Nowhere near a boat. */
  private clear(p: Point) { return this.boats.every(b => !b.solid || (w => apart(p.x, p.z, p.x, p.z, w) > 4.2)(shape(b))) }

  /** Over the edge: a hop, a splash and a wait to be fished out. It costs the top crate, or the boat behind. */
  private fall() {
    const v = this.vehicle, from: Pose = { x: v.position.x, z: v.position.z, yaw: v.yaw }
    this.dunk = { age: 0, from, to: this.harbour.splashdown(from), wet: false }
    this.emit('over'); this.grace = 0
    if (this.towing) this.adrift(); else this.knock()
  }
  private dip(dt: number) {
    const d = this.dunk!, v = this.vehicle, t = (d.age += dt) / DIP, k = Math.min(1, t)
    v.previousPosition.copy(v.position); v.previousRotation.copy(v.rotation)
    v.velocity.setScalar(0); v.angularVelocity.setScalar(0)
    v.position.set(d.from.x + (d.to.x - d.from.x) * k, 0.92 + 5.2 * t - 7.4 * t * t, d.from.z + (d.to.z - d.from.z) * k)
    if (t > 1) v.position.y = Math.max(-5.5, v.position.y)
    const nose = Math.min(0.75, t * 0.7)
    v.rotation.set(Math.sin(nose / 2) * Math.cos(d.from.yaw / 2), Math.cos(nose / 2) * Math.sin(d.from.yaw / 2), -Math.sin(nose / 2) * Math.sin(d.from.yaw / 2), Math.cos(nose / 2) * Math.cos(d.from.yaw / 2))
    if (t > 1 && !d.wet) { d.wet = true; this.emit('splash', { at: d.to }); this.charge('splash', d.to) }
    if (d.age < SOAK) return
    this.dunk = undefined; v.position.set(d.from.x, 0.92, d.from.z); this.recover(d.from.yaw); this.emit('fished')
  }
  /** Puts the truck back in the middle of the nearest clear spot, facing a way it can go, with its boat straight behind it. */
  recover(yaw = this.vehicle.yaw || 0) {
    if (this.dunk) return
    const v = this.vehicle, x = Number.isFinite(v.position.x) ? v.position.x : START.x, z = Number.isFinite(v.position.z) ? v.position.z : START.z
    let ways: number[] = []
    const turn = (a: number) => Math.abs(angle(a - yaw)), p = this.harbour.clearNear(x, z, 0, q => {
      const list = exits(tileAt(q.x, q.z)).map(headingOf).filter(a => !this.towing || fits({ x: q.x - Math.sin(a) * 9.1, z: q.z - Math.cos(a) * 9.1, yaw: a }))
      if (list.length) ways = list
      return list.length > 0 && this.clear(q) && !this.dropped.some(d => far(d, q) < 6)
    }, true)
    v.reset(p.x, p.z, ways.reduce((a, b) => turn(b) < turn(a) ? b : a, ways[0] ?? START.yaw))
    if (this.towing) this.boat!.line(v)
    this.toppled = 0
  }
}
