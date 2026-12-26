import type { Point, Pose } from '../world/Harbour'
import type { Wall } from './Vehicle'

export const BRIDGE = { x: 120, z: 120, half: 15, width: 4.2, gate: 17.6 }
const SHUT = 27, WARN = 5, GATE = 1.2, SWING = 3.4 // seconds
const SAIL = 6.5, LONG = 5.5 // the passing boat's speed (m/s) and half its length (m)
const OUT = 129.5, IN = 110.5, HEAD = 86, SEA = 205 // the lanes it keeps to (x), and where it turns round (z)
const HOLDS = [92, 150] // where it waits for the bridge (z), going out and coming in

/** shut: open to the road. warn: lights and a bell, but still time to cross. gates: they come down. The rest is for the boat. */
export type Phase = 'shut' | 'warn' | 'gates' | 'opening' | 'open' | 'closing' | 'lifting'

/** The swing bridge, turning on a pier in the middle of the channel, and the boat it opens for. It never moves with anyone on it. */
export class Bridge {
  phase: Phase = 'shut'
  age = 0
  /** How far it has swung (0 across the channel, 1 along it) and how far down the gates are. */
  swing = 0
  gate = 0
  /** Distance the boat has gone round its loop: out to sea and back again. */
  private s = 0
  private speed = 0
  readonly boat: Pose = { x: OUT, z: HOLDS[0], yaw: 0 }
  constructor(seed = 0) { this.age = seed % 9 }

  /** Is there a deck to drive on, `z` north or south? */
  carries(z: number) { return this.swing === 0 && Math.abs(z - BRIDGE.z) < BRIDGE.width + 0.8 }
  /** Seconds until the gates come down. */
  get left() { return this.phase === 'shut' ? SHUT - this.age + WARN : this.phase === 'warn' ? WARN - this.age : 0 }
  get ringing() { return this.phase !== 'shut' }
  /** The gates, where they are when they are down. */
  readonly gates: Wall[] = [-1, 1].map(s => ({ x0: BRIDGE.x + s * BRIDGE.gate, z0: BRIDGE.z - 5, x1: BRIDGE.x + s * BRIDGE.gate, z1: BRIDGE.z + 5, r: 0.15 }))
  private sides: Wall[] = [-1, 1].map(s => ({ x0: BRIDGE.x - BRIDGE.half + 0.4, z0: BRIDGE.z + s * BRIDGE.width, x1: BRIDGE.x + BRIDGE.half - 0.4, z1: BRIDGE.z + s * BRIDGE.width, r: 0.15 }))
  /** What is solid: the parapets while it is across, and the gates once they are down. */
  get rails(): Wall[] { return this.gate > 0.4 ? this.gates : this.sides }

  /** traffic: the truck and everything else on the road. Returns true as the bell starts. */
  step(dt: number, traffic: Wall[]) {
    this.age += dt
    const next = (phase: Phase) => { this.phase = phase; this.age = 0 }
    let bell = false
    switch (this.phase) {
      case 'shut': if (this.age > SHUT) { next('warn'); bell = true } break
      case 'warn': if (this.age > WARN && !traffic.some(on)) next('gates'); break
      case 'gates': this.gate = Math.min(1, this.age / GATE); if (this.age > GATE) next('opening'); break
      case 'opening': this.swing = Math.min(1, this.age / SWING); if (this.age > SWING) { this.passed = false; next('open') } break
      case 'open': if (this.passed) next('closing'); break
      case 'closing': this.swing = Math.max(0, 1 - this.age / SWING); if (this.age > SWING) { this.swing = 0; next('lifting') } break
      case 'lifting': this.gate = Math.max(0, 1 - this.age / GATE); if (this.age > GATE) { this.gate = 0; next('shut') }
    }
    this.sail(dt)
    return bell
  }
  /** The boat is through, and out from under. */
  private passed = false
  private sail(dt: number) {
    const { boat } = this, was = boat.z, out = boat.x > BRIDGE.x, hold = out ? HOLDS[0] : HOLDS[1]
    const before = out ? hold - boat.z : boat.z - hold, held = before >= -0.01 && !(this.phase === 'open' || this.phase === 'opening' && this.age > SWING - 1)
    const want = held ? Math.min(SAIL, Math.sqrt(3 * Math.max(0, before - 0.05))) : SAIL
    this.speed += Math.max(-4 * dt, Math.min(2.5 * dt, want - this.speed))
    if (held && before < 0.1) this.speed = 0
    this.s += this.speed * dt
    Object.assign(boat, along(this.s))
    const line = BRIDGE.z + (out ? 1 : -1) * (BRIDGE.half + LONG + 1)
    if (this.phase === 'open' && (was - line) * (boat.z - line) <= 0 && was !== boat.z) this.passed = true
  }
}
/** Anything touching the deck or the road between the gates. */
const on = (w: Wall) => Math.max(w.x0, w.x1) + w.r > BRIDGE.x - BRIDGE.gate - 0.6 && Math.min(w.x0, w.x1) - w.r < BRIDGE.x + BRIDGE.gate + 0.6 && Math.abs((w.z0 + w.z1) / 2 - BRIDGE.z) < 7
const R = (OUT - IN) / 2, LEG = SEA - HEAD, TURN = Math.PI * R, LOOP = 2 * (LEG + TURN)
/** Out along one lane, round at sea, back along the other and round in the basin. */
function along(s: number): Pose {
  s = (s + HOLDS[0] - HEAD) % LOOP
  if (s < LEG) return { x: OUT, z: HEAD + s, yaw: 0 }
  const turn = (a: number, z: number, way: number): Point => ({ x: BRIDGE.x + Math.cos(a) * R * way, z: z + Math.sin(a) * R * way })
  if ((s -= LEG) < TURN) { const a = s / R; return { ...turn(a, SEA, 1), yaw: -a } }
  if ((s -= TURN) < LEG) return { x: IN, z: SEA - s, yaw: Math.PI }
  const a = (s - LEG) / R
  return { ...turn(a, HEAD, -1), yaw: Math.PI - a }
}
