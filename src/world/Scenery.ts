import { AdditiveBlending, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three'
import type { Material, Object3D } from 'three'
import type { Bridge } from '../game/Bridge'
import { BRIDGE } from '../game/Bridge'
import { glow, pool, Things } from '../game/Effects'
import { DARK, STEEL } from '../models'
import { Fleet } from './Boats'
import { buildings, tree } from './Buildings'
import type { Kit } from './Buildings'
import { at, centre, COLS, DIRS, KERB, KERB_HEIGHT, LIGHTHOUSE, MARKET, ROWS, SLIP, solid, TILE, TRAWLERS, TREE, WATER } from './Harbour'
import type { Harbour, Tile } from './Harbour'
import { Batch, flat, Grid, seeded, shade, snowy } from './Shapes'
import type { Colour } from './Shapes'

type XZ = [number, number]
const TARMAC = 0x565560, PAVING = 0xa39a90, KERBSTONE = 0xc4bbae, PAINT = 0xd8d2c4, GRASS = 0x87964f, QUAY = 0xb3aa9b, WET = 0x5c6a73, STONE = 0x8d8478, SAND = 0xd9bf8c
const OUT = 5 // tiles of town, hills and sea drawn round the edge

/** Everything that isn't a vehicle. Colours are neutral: the shift's light sets the mood. */
export class Scenery {
  readonly root = new Group()
  private leaves = snowy()
  private clean = flat()
  private names: MeshLambertMaterial[] = []
  private glow = 0
  private glass = new MeshLambertMaterial({ vertexColors: true })
  private pools: InstancedMesh
  private things: Things
  private fleet = new Fleet()
  private sea = water()
  private span: Span
  private gulls = new Gulls()
  private beam = beam()
  private time = 0
  private bridge: Bridge

  constructor(harbour: Harbour, christmas: boolean) {
    const rand = seeded(4711), kit: Kit = { ground: new Grid(), solid: new Grid(), clean: new Grid(), leaves: new Grid(), glass: new Grid(), rand, pick: list => list[Math.floor(rand() * list.length)] }, { ground } = kit
    this.bridge = harbour.bridge; this.span = new Span(this.bridge)
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) (({ '.': road, ',': grass, q: quay, y: quay, w: wet, s: sand, '#': yard }) as Record<string, typeof road>)[at(c, r)]?.(ground, [c, r], rand)
    edging(kit); slipway(kit); markings(ground)
    const labels = buildings(kit)
    surroundings(kit)
    this.pools = lights(); this.things = new Things(harbour.things)
    this.root.add(...ground.meshes(snowy(), false), ...kit.solid.meshes(snowy()), ...kit.clean.meshes(this.clean), ...kit.leaves.meshes(this.leaves), ...kit.glass.meshes(this.glass, false), this.pools, this.things.root, this.fleet.root, this.sea, this.span.root, this.gulls.mesh, this.gulls.shadows, this.beam)
    if (christmas) this.root.add(christmasTree())
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      const paint = '#e4ddcc', quarter = Math.PI / 2
      const names = labels.map(l => words(...l, l[6] > 1 ? 1 : 0))
      this.names = names.map(m => m.material); this.shine()
      this.root.add(...names,
        words('SLOW', paint, 2.6, 88.6, 118.3, quarter * 3), words('SLOW', paint, 2.6, 151.4, 121.7, quarter),
        words('WET QUAY', '#cfd8da', 8, 115, 59.4, 0), words('WET QUAY', '#cfd8da', 8, 168, 144.2, 0),
        words('SLIPWAY', paint, 6, 38.4, 150, quarter * 3), words('MIND THE EDGE', '#d8b04a', 9, 160, 114, 0), words('MIND THE EDGE', '#d8b04a', 9, 70, 111, 0), words('NO SWIMMING', '#d8b04a', 9, 142, 52, 0), words('NO PARKING', '#d8b04a', 6.4, 225, 160, 0),
        ...TRAWLERS.map((t, i) => words(t.name.toUpperCase(), paint, 6.6, i ? t.bay.x : t.bay.x + 6.6, i ? t.bay.z - 5.4 : t.bay.z, i ? 0 : quarter * 3)), words('LANDINGS', paint, 5, MARKET.bay.x - 9, MARKET.bay.z - 1.5, 0))
    })
  }
  /** leaves: tint for every tree. glow: how brightly everything is lit, 0 to 1. deep, shallow: the colours of the water. */
  mood(leaves: number, glow: number, deep: number, shallow: number, glint: number) {
    this.leaves.color.set(leaves).multiplyScalar(1 + glow * 1.2)
    this.glass.color.set(glow ? 0x6b5a48 : 0xffffff); this.glass.emissive.set(0xffb04a).multiplyScalar(glow)
    this.pools.visible = glow > 0; (this.pools.material as MeshBasicMaterial).opacity = glow ** 2
    this.beam.visible = glow > 0.8; this.span.mood(glow)
    const u = this.sea.material.uniforms; u.deep.value.set(deep); u.shallow.value.set(shallow); u.glint.value.set(glint)
    this.things.mood(glow); this.glow = glow; this.shine()
  }
  /** Names and the things they are on stand out after dark. */
  private shine() { this.clean.color.setRGB(1 + this.glow * 1.5, 1 + this.glow, 1 + this.glow * 0.5); for (const m of this.names) m.emissive.setScalar(this.glow * 0.75) }
  /** bad: where something smells, for the gulls. */
  update(dt: number, bad?: { x: number; z: number }) {
    this.time += dt
    this.things.update(dt); this.fleet.update(this.time, this.bridge.boat); this.span.update(this.bridge, this.time); this.gulls.update(this.time, dt, bad)
    this.sea.material.uniforms.time.value = this.time; this.beam.rotation.y = this.time * 0.62
  }
}

/** The sea: one flat sheet under everything, with ripples and glints that wander across it. Cheap, and it never repeats. */
function water() {
  const m = new ShaderMaterial({
    uniforms: { time: { value: 0 }, deep: { value: new Color(0x2f7f96) }, shallow: { value: new Color(0x4fa3b0) }, glint: { value: new Color(0xffffff) } },
    vertexShader: 'varying vec2 p; void main() { vec4 w = modelMatrix * vec4(position, 1.0); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float time; uniform vec3 deep, shallow, glint; varying vec2 p;
      float wave(vec2 q, float t) { return sin(q.x + sin(q.y * 0.7 + t) * 1.3) * sin(q.y * 1.1 - t * 0.8 + sin(q.x * 0.6 - t * 0.6) * 1.4); }
      void main() {
        float swell = wave(p * 0.09 + 3.0, time * 0.22) * 0.5 + wave(p * 0.23, time * 0.4) * 0.35;
        vec2 q = p * vec2(0.62, 1.5) + vec2(swell * 1.6, time * 0.16);
        float a = wave(q, time * 0.75), b = wave(q * 1.7 + 9.0, -time * 0.6);
        float line = smoothstep(0.07, 0.0, abs(a - b * 0.5 - 0.34)) * smoothstep(-0.25, 0.5, wave(p * 0.13 + 20.0, time * 0.3));
        float spark = smoothstep(0.86, 0.98, wave(p * vec2(1.3, 2.7) + swell * 3.0, time * 1.1)) * smoothstep(0.0, 0.6, swell + 0.25);
        vec3 c = mix(deep, shallow, 0.42 + swell * 0.55) + glint * (line * 0.17 + spark * 0.34);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new PlaneGeometry((COLS + OUT * 4) * TILE, (ROWS + OUT * 4) * TILE).rotateX(-Math.PI / 2), m)
  mesh.position.set(COLS * TILE / 2, WATER, ROWS * TILE / 2)
  return mesh
}

/** The bridge itself: a pier, a deck that turns on it, gates and lamps. */
class Span {
  readonly root = new Group()
  private deck = new Group()
  private arms: Group[] = []
  private lamps: Mesh[]
  private paint = snowy()
  constructor(bridge: Bridge) {
    const { x, z, half, width } = BRIDGE, L = half * 2 - 0.3, b = new Batch(), pier = new Batch(), red = 0xc4452f, w = width + 0.25
    pier.cylinder(shade(STONE, 0.86), 5.4, 1.5, { y: WATER - 0.7 }, 20).cylinder(shade(STONE, 1.05), 4.9, 0.5, { y: WATER + 0.8 }, 20)
    for (const s of [-1, 1]) for (const v of [-1, 1]) pier.cylinder(0x6b5140, 0.34, 3, { x: s * 4.6, y: WATER - 1, z: v * 7.4 }, 8).cylinder(0xe9dfc6, 0.36, 0.2, { x: s * 4.6, y: WATER + 1.7, z: v * 7.4 }, 8) // fenders for the boats
    b.box(0x5c5b66, L, 0.5, w * 2, { y: -0.48 })
    for (let i = 0; i < 38; i++) b.box(shade(0x8a6f54, 0.88 + (i * 7 % 5) * 0.05), L / 38 - 0.06, 0.04, w * 2 - 0.7, { x: -L / 2 + (i + 0.5) * L / 38, y: 0 })
    for (let i = 0; i < 7; i++) b.box(PAINT, 2.2, 0.02, 0.16, { x: -L / 2 + 2.4 + i * 4.15, y: 0.045 })
    for (const s of [-1, 1]) { // a girder each side, humped over the pier, with lattice
      b.box(red, L, 0.34, 0.34, { y: 0.02, z: s * w })
      const high = (u: number) => 0.75 + 1.7 * (1 - (u / (L / 2)) ** 2), n = 12
      for (let i = 0; i < n; i++) {
        const u0 = -L / 2 + i * L / n, u1 = u0 + L / n, h0 = high(u0), h1 = high(u1), l = Math.hypot(u1 - u0, h1 - h0)
        b.box(red, l + 0.08, 0.26, 0.4, { x: (u0 + u1) / 2, y: (h0 + h1) / 2, z: s * w, rz: Math.atan2(h1 - h0, u1 - u0) }).box(shade(red, 0.82), 0.16, h0, 0.2, { x: u0 + 0.08, y: 0.1, z: s * w })
        const d = Math.hypot(u1 - u0, h1); b.box(shade(red, 0.9), 0.12, d, 0.14, { x: i % 2 ? u0 : u1, y: 0.1, z: s * w, rz: (i % 2 ? -1 : 1) * Math.atan2(u1 - u0, h1) })
      }
      b.box(shade(red, 0.82), 0.16, 0.9, 0.2, { x: L / 2 - 0.08, y: 0.1, z: s * w })
    }
    this.deck.position.set(x, 0, z); this.deck.add(b.mesh(this.paint))
    // Gates: a post with a lamp on the driver's side, and an arm that swings down over the whole road.
    const g = new Batch(), lamp = () => { const l = new Batch(); return l }
    const reds = [lamp(), lamp()]
    for (const s of [-1, 1]) {
      const gx = x + s * BRIDGE.gate
      for (const v of [-1, 1]) g.box(0x3b4048, 0.7, 0.4, 0.7, { x: gx, z: z + v * 5.3 }).cylinder(0xe9e4d8, 0.16, 2.4, { x: gx, z: z + v * 5.3 }, 8)
      for (const v of [-1, 1]) { g.box(DARK, 0.5, 0.7, 1.5, { x: gx, y: 2.3, z: z + v * 5.3 }); reds.forEach((l, k) => l.cylinder(0xffffff, 0.32, 0.12, { x: gx, y: 3, z: z + v * 5.3 + (k ? 0.38 : -0.38) }, 10).cylinder(0xffffff, 0.27, 0.06, { x: gx + s * 0.26, y: 2.65, z: z + v * 5.3 + (k ? 0.38 : -0.38), rz: -s * Math.PI / 2 }, 10)) }
      const a = new Batch(), arm = new Group()
      for (let i = 0; i < 8; i++) a.box(i % 2 ? 0xf6f1e4 : 0xd8332a, 0.22, 0.24, 1.32, { z: 0.66 + i * 1.32 })
      a.box(DARK, 0.5, 0.6, 0.9, { z: -0.6, y: -0.2 })
      arm.position.set(gx, 1.15, z - 5.3); arm.add(a.mesh()); this.arms.push(arm)
    }
    this.lamps = reds.map(l => l.mesh(new MeshBasicMaterial({ color: 0x4a1614 }), false))
    this.root.add(pier.mesh(this.paint), this.deck, g.mesh(this.paint), ...this.arms, ...this.lamps)
    this.update(bridge, 0)
  }
  mood(glow: number) { this.paint.color.setRGB(1 + glow * 0.9, 1 + glow * 0.7, 1 + glow * 0.5) }
  update(b: Bridge, time: number) {
    const ease = b.swing * b.swing * (3 - 2 * b.swing)
    this.deck.rotation.y = ease * Math.PI / 2
    for (const a of this.arms) a.rotation.x = -(1 - b.gate) * 1.36
    this.lamps.forEach((l, k) => (l.material as MeshBasicMaterial).color.set(b.ringing && (time * 2.4 + k * 0.5) % 1 < 0.5 ? 0xff3b2a : 0x4a1614))
  }
}

/** Gulls: a bent pair of wings each, flapping by being squashed. They circle the fish dock, and anything that has gone off. */
const FLOCK = 16
class Gulls {
  readonly mesh: InstancedMesh
  readonly shadows: InstancedMesh
  private list = Array.from({ length: FLOCK }, (_, i) => ({ x: [186, 160, 76, 120][i % 4], z: [165, 150, 146, 85][i % 4], r: 7 + (i * 37 % 13), a: i * 2.4, v: (i % 2 ? 1 : -1) * (0.32 + (i * 7 % 5) * 0.06), y: 7 + (i * 13 % 6) }))
  constructor() {
    const b = new Batch(), s = new Batch()
    b.blob(0xffffff, 0.2, { sz: 2.2 }).cone(0xe9a02a, 0.07, 0.3, { z: 0.42, rx: Math.PI / 2 }, 5).box(0xe4e7ea, 0.24, 0.05, 0.4, { z: -0.55 })
    for (const k of [-1, 1]) b.prism(0xf4f6f7, k > 0 ? [[0.05, -0.2], [0.75, 0], [0.75, 0.28], [0.05, 0.26]] : [[-0.05, 0.26], [-0.75, 0.28], [-0.75, 0], [-0.05, -0.2]], 0.05, { rz: k * 0.45 }).prism(0xa9b2ba, k > 0 ? [[0, 0], [0.95, -0.42], [0.55, 0.12], [0, 0.28]] : [[0, 0.28], [-0.55, 0.12], [-0.95, -0.42], [0, 0]], 0.05, { x: k * 0.68, y: 0.31, rz: k * -0.12 })
    s.poly(0x000000, [[-1.4, -0.4], [0, -0.2], [1.4, -0.4], [0.7, 0.2], [0, 0.4], [-0.7, 0.2]])
    this.mesh = new InstancedMesh(b.geometry(), flat(), FLOCK)
    this.shadows = new InstancedMesh(s.geometry(), new MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: 0.22, depthWrite: false }), FLOCK)
    this.mesh.frustumCulled = this.shadows.frustumCulled = false
  }
  private m = new Matrix4()
  private q = new Quaternion()
  private near = new Vector3()
  private keen = 0
  update(time: number, dt: number, bad?: { x: number; z: number }) {
    this.keen += ((bad ? 1 : 0) - this.keen) * Math.min(1, dt * 0.8)
    if (bad) this.near.set(bad.x, 0, bad.z)
    this.list.forEach((g, i) => {
      g.a += g.v * dt * (1 + this.keen)
      const k = i % 2 ? this.keen : 0, r = g.r + (3 + i % 4 - g.r) * k, cx = g.x + (this.near.x - g.x) * k, cz = g.z + (this.near.z - g.z) * k
      const x = cx + Math.cos(g.a) * r, z = cz + Math.sin(g.a) * r * 0.8, y = g.y + (5.6 + i % 3 - g.y) * k + Math.sin(time * 0.7 + i) * 0.6
      const flap = Math.sin(time * 9 + i * 2) * (Math.sin(time * 0.5 + i) > 0 || k > 0.5 ? 1 : 0.15)
      this.q.setFromAxisAngle(UP, Math.atan2(-Math.sin(g.a) * g.v, Math.cos(g.a) * g.v))
      this.mesh.setMatrixAt(i, this.m.compose(new Vector3(x, y, z), this.q, new Vector3(1.05, 0.5 + flap * 0.95, 1.05)))
      this.shadows.setMatrixAt(i, this.m.compose(new Vector3(x + 1.5, 0.16, z + 1), this.q, new Vector3(1, 1, 1)))
    })
    this.mesh.instanceMatrix.needsUpdate = this.shadows.instanceMatrix.needsUpdate = true
  }
}
const UP = new Vector3(0, 1, 0)

/** The lighthouse's beam: a long fan of light that sweeps right across the harbour, and a shorter one behind it. */
function beam() {
  const L = 170, m = glow(128, 256, 0xffeebb, (u, v) => { const far = Math.abs(v - 0.5) * 2, back = v > 0.5, a = Math.abs(u - 0.5) / (0.015 + far * 0.32); return (back ? 0.5 : 1) * 0.32 * Math.exp(-a * a * 1.6) * (1 - far) ** 0.7 })
  m.blending = AdditiveBlending; m.depthTest = false
  const mesh = new Mesh(new PlaneGeometry(90, L * 2).rotateX(-Math.PI / 2), m)
  mesh.position.set(LIGHTHOUSE.x, 0.2, LIGHTHOUSE.z); mesh.renderOrder = 5
  return mesh
}

/** Painted lettering that lies flat, worn unless it is `fresh`. */
function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.03, fresh = 0) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  if (!fresh) for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, emissive: 0x000000, emissiveMap: map, transparent: true, depthWrite: false, opacity: fresh ? 1 : 0.85 }))
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
  return m
}
/** Repairs, laid one way or the other, on any hard ground. */
function patches(b: Batch, colour: number, rand: () => number, n: number, along: boolean, deep = 0.18) {
  for (let i = 0; i < n; i++) {
    const l = 1.2 + rand() * 5.5, w = 0.5 + rand() * 2, x = (rand() - 0.5) * (TILE - (along ? l : w)), z = (rand() - 0.5) * (TILE - (along ? w : l))
    b.quad(shade(colour, 1 - deep + rand() * deep * 2), along ? l : w, along ? w : l, x, z, 0.003 + i * 0.0008)
  }
}
const tileOf = (g: Grid, t: Tile) => { const c = centre(t); return g.at(c.x, c.z) }

function grass(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  b.quad(shade(GRASS, 0.95 + rand() * 0.06), TILE, TILE, 0, 0)
  for (let i = 0; i < 12; i++) b.quad(shade(GRASS, 0.8 + rand() * 0.4), 0.5 + rand() * 1.2, 0.15 + rand() * 0.2, (rand() - 0.5) * 8.5, (rand() - 0.5) * 9.4, 0.007, rand() * 0.5)
  for (let i = 0; i < 6; i++) b.disc([0xf0ead6, 0xe98a7a][i % 2], 0.13, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.01, 5)
}
function sand(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  b.quad(shade(SAND, 0.98 + rand() * 0.04), TILE, TILE, 0, 0)
  for (let i = 0; i < 9; i++) b.quad(shade(SAND, 0.88 + rand() * 0.2), 1 + rand() * 3, 0.16 + rand() * 0.2, (rand() - 0.5) * 7, (rand() - 0.5) * 9, 0.005 + i * 0.0006, rand() * 0.3)
  for (let i = 0; i < 4; i++) b.disc([0xf6efe0, 0xe9b9a4, 0xa99a86][i % 3], 0.1 + rand() * 0.12, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.02, 6)
  if (rand() < 0.6) { // a towel, with a pair of flip-flops
    const c = [0xdf5a4a, 0x2f8f96, 0xf0b43c][Math.floor(rand() * 3)], x = (rand() - 0.5) * 5, z = (rand() - 0.5) * 5
    for (let i = 0; i < 6; i++) b.quad(i % 2 ? 0xfff6e4 : c, 1.5, 0.5, x, z - 1.25 + i * 0.5, 0.02)
    for (const s of [0, 0.32]) b.quad(0x3b86d8, 0.18, 0.42, x + 1.1 + s, z + 0.6, 0.02, s)
  }
  if (rand() < 0.5) { const x = (rand() - 0.5) * 7, z = (rand() - 0.5) * 7; b.poly(0xe98a5a, Array.from({ length: 10 }, (_, i): XZ => { const a = i * Math.PI / 5, r = i % 2 ? 0.16 : 0.42; return [Math.cos(a) * r, Math.sin(a) * r] }), { x, y: 0.02, z }) } // starfish
}
/** Under the buildings. */
function yard(g: Grid, t: Tile) { tileOf(g, t).quad(shade(PAVING, 0.9), TILE, TILE, 0, 0, KERB_HEIGHT) }
/** Big worn slabs, with a stain here and there. */
function quay(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.quad(shade(QUAY, 0.94 + rand() * 0.11), 5, 2.5, -2.5 + j * 5, -3.75 + i * 2.5)
  for (let i = 0; i < 4; i++) b.quad(shade(QUAY, 0.78), TILE, 0.08, 0, -5 + i * 2.5, 0.004).quad(shade(QUAY, 0.78), 0.08, 2.5, i % 2 ? 2.4 : 0, -3.75 + i * 2.5, 0.004).quad(shade(QUAY, 0.78), 0.08, 2.5, i % 2 ? -2.6 : -5, -3.75 + i * 2.5, 0.004)
  if (rand() < 0.35) { const x = (rand() - 0.5) * 6, z = (rand() - 0.5) * 6, r = 0.4 + rand() * 0.8; b.disc(shade(QUAY, 0.84), r, x, z, 0.006, 9).disc(shade(QUAY, 0.74), r * 0.5, x + 0.2, z, 0.007, 8) }
}
/** The same, sluiced down and green at the edges: darker, with puddles that hold the sky. This is where the truck slides. */
function wet(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.quad(shade(WET, 0.92 + rand() * 0.14), 5, 2.5, -2.5 + j * 5, -3.75 + i * 2.5)
  for (let i = 0; i < 4; i++) b.quad(shade(WET, 0.74), TILE, 0.08, 0, -5 + i * 2.5, 0.004)
  const blot = (colour: Colour, r: number, x: number, z: number, y: number, a0: number) => { const n = 22; b.poly(colour, Array.from({ length: n }, (_, i): XZ => { const a = i / n * Math.PI * 2, k = r * (0.85 + 0.16 * Math.sin(a * 2 + a0) + 0.07 * Math.sin(a * 3 + a0)); return [Math.cos(a) * k * 1.7, Math.sin(a) * k] }), { x, y, z }) }
  for (let i = 0; i < 3; i++) {
    const x = (rand() - 0.5) * 5, z = -3 + i * 2.8 + rand() - 0.5, r = 0.6 + rand() * 0.6, y = 0.008 + i * 0.004, a = rand() * 6
    blot(0x4c5a64, r * 1.14, x, z, y, a); blot(0x6f929f, r, x, z, y + 0.001, a); b.quad(0xa9cbd6, r * 1.3, 0.1, x - r * 0.3, z - r * 0.3, y + 0.002).quad(0xd9eef4, r * 0.6, 0.08, x + r * 0.5, z - r * 0.02, y + 0.002)
  }
}
/** Along the water: a coping stone, a wall down to the tide line, tyres and ladders. Sand slopes in instead. */
function edging({ ground: g, solid: s, rand }: Kit) {
  for (let r = -OUT; r <= ROWS; r++) for (let c = -OUT; c < COLS + OUT; c++) {
    if ('~Bp'.includes(at(c, r))) continue
    DIRS.forEach(([x, z], d) => {
      const n = at(c + x, r + z)
      if (n !== '~' && n !== 'B' && !(n === 'p' && d % 2)) return
      const cx = c * TILE, cz = r * TILE, along = d % 2 === 1, b = s.at(cx, cz)
      if (at(c, r) === 's' || at(c, r) === 'x') { // the beach
        const len = 9; for (let i = 0; i < 3; i++) b.box(shade(SAND, [0.97, 0.9, 0.8][i]), along ? TILE : len / 3 + 0.1, 0.2, along ? len / 3 + 0.1 : TILE, { x: x * (5 + len / 6 + i * len / 3), y: -0.38 - i * 0.68, z: z * (5 + len / 6 + i * len / 3), rx: along ? z * 0.225 : 0, rz: along ? 0 : -x * 0.225 })
        return
      }
      b.box(STONE, along ? TILE : 0.8, 3.2, along ? 0.8 : TILE, { x: x * 4.58, y: -3.24, z: z * 4.58 })
      if (n === 'B') return
      for (const y of [-1.0, -1.9]) b.box(shade(STONE, 0.8), along ? TILE : 0.06, 0.08, along ? 0.06 : TILE, { x: x * 5, y, z: z * 5 })
      b.box(0x5f7a4a, along ? TILE : 0.08, 0.5, along ? 0.08 : TILE, { x: x * 5, y: WATER, z: z * 5 }) // weed
      for (let i = 0; i < 4; i++) { const u = -3.75 + i * 2.5; g.at(cx, cz).quad(shade(0xd9d0bd, 0.92 + rand() * 0.1), along ? 2.42 : 0.62, along ? 0.62 : 2.42, x * 4.69 + (along ? u : 0), z * 4.69 + (along ? 0 : u), 0.03) }
      for (let i = 0; i < 5; i++) g.at(cx, cz).quad(0xe0a92e, along ? 1 : 0.22, along ? 0.22 : 1, x * 4.2 + (along ? -4 + i * 2 : 0), z * 4.2 + (along ? 0 : -4 + i * 2), 0.032)
      if (rand() < 0.6) { const u = (rand() - 0.5) * 7; b.cylinder(DARK, 0.62, 0.34, { x: x * 5 + (along ? u : 0) - (along ? 0 : 0.17) * 1, y: -0.9, z: z * 5 + (along ? 0 : u) - (along ? 0.17 : 0), ...(along ? { rx: Math.PI / 2 } : { rz: -Math.PI / 2 }) }, 12) }
      else { const u = (rand() - 0.5) * 7; for (const o of [-0.3, 0.3]) b.box(STEEL, 0.08, 2.6, 0.08, { x: x * 5.08 + (along ? u + o : 0), y: -2, z: z * 5.08 + (along ? 0 : u + o) }); for (let k = 0; k < 6; k++) b.box(STEEL, along ? 0.6 : 0.08, 0.06, along ? 0.08 : 0.6, { x: x * 5.08 + (along ? u : 0), y: -1.7 + k * 0.36, z: z * 5.08 + (along ? 0 : u) }) }
    })
  }
}
/** Down into the water, ribbed so that the trailers don't slide. */
function slipway({ solid: s }: Kit) {
  const z = SLIP.way[0].z, x0 = SLIP.top, L = 19, a = Math.atan(SLIP.slope), b = s.at(x0, z), place = (d: number) => ({ x: d * Math.cos(a), y: -d * Math.sin(a), rz: -a })
  for (let i = 0; i < 10; i++) { const p = place((i + 0.5) * L / 10); b.box(shade(i > 3 ? 0x7a8478 : 0xa39c8e, 0.95 + (i % 2) * 0.08), L / 10, 0.3, 9.9, { ...p, y: p.y - 0.3 }) }
  for (let i = 0; i < 18; i++) b.box(0x6f695f, 0.14, 0.05, 9, place(0.7 + i * 0.95))
  for (const v of [-1.05, 1.05]) b.box(0x8a5a3c, L, 0.08, 0.24, { ...place(L / 2), z: v })
  for (const [d, w] of [[8.45, 0.3], [9, 0.14]]) b.box(0xf2fafc, w, 0.04, 9.9, { ...place(d), y: WATER + 0.02, rz: 0 }) // where it meets the water
}
/** Everything painted on the quays. */
function markings(g: Grid) {
  const bar = (x: number, z: number, w: number, d: number, colour: Colour = PAINT, y = 0.026) => g.at(x, z).quad(colour, w, d, 0, 0, y)
  const bay = (x: number, z: number, w: number, d: number, colour: Colour) => { for (const s of [-1, 1]) { bar(x, z + s * d / 2, w, 0.26, colour); for (const u of [-1, 1]) bar(x + u * (w / 2 - 0.13), z + s * d * 0.35, 0.26, d * 0.3, colour) } }
  bay(MARKET.bay.x, MARKET.bay.z - 0.4, 9.6, 7, PAINT)
  for (const t of TRAWLERS) { const across = Math.abs(Math.sin(t.yaw)) > 0.5; bay(t.bay.x, t.bay.z - (across ? 0.6 : 0), across ? 9.6 : 6.6, across ? 6.6 : 9.6, new Color(t.colour).lerp(new Color(0xffffff), 0.35)) }
  bay(SLIP.bay.x, 160, 6, 8.6, PAINT)
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) for (const u of [0, 1]) bar(BRIDGE.x + s * (BRIDGE.gate + 1.3 + u * 0.8), BRIDGE.z - 2.9 + k * 1.45 + u * 0.7, 0.5, 0.72, PAINT) // stop here
  // Hatching round the boatyard.
  for (let i = 0; i < 15; i++) g.at(206 + i * 2, 55.6).quad(0xd8b04a, 1.6, 0.24, 0, 0, 0.026, 0.8)
}

/** More town up the hill to the north, cottages and gardens to the east and west, and rocks where the land runs out. */
function surroundings(kit: Kit) {
  const { ground: g, solid: s, rand, pick } = kit
  for (let r = -OUT; r < ROWS; r++) for (let c = -OUT; c < COLS + OUT; c++) {
    if (at(c, r) !== 'x') continue
    const x = c * TILE, z = r * TILE, b = g.at(x, z), rim = c >= 0 && r >= 0 && c < COLS && r < ROWS, shore = r >= ROWS - 2
    b.quad(shade(shore ? SAND : GRASS, 0.92 + rand() * 0.1), TILE, TILE, 0, 0, 0.05)
    if (shore && c === 0) { // parasols
      const u = s.at(x - 1, z), col = [0xdf5a4a, 0x2f8f96][r % 2]
      u.cylinder(0xf6f1e4, 0.07, 2.2, {}, 6); for (let i = 0; i < 8; i++) u.poly(i % 2 ? 0xfff6e4 : col, [[0, 0], [Math.cos((i + 1) * Math.PI / 4) * 1.9, Math.sin((i + 1) * Math.PI / 4) * 1.9], [Math.cos(i * Math.PI / 4) * 1.9, Math.sin(i * Math.PI / 4) * 1.9]], { y: 2.25 }); u.cylinder(shade(col, 0.8), 1.86, 0.08, { y: 2.12 }, 8)
    } else if (shore) { for (let i = 0; i < 4; i++) s.at(x, z).blob(shade(0x8f8a82, 0.8 + rand() * 0.4), 0.6 + rand() * 1.1, { x: (rand() - 0.5) * 9, y: 0.1, z: 2 + rand() * 5, sy: 0.6, ry: rand() * 6 }, 0); continue }
    for (let i = 0; i < 6; i++) b.quad(shade(GRASS, 0.8 + rand() * 0.4), 0.5 + rand() * 1.2, 0.15 + rand() * 0.2, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.056, rand() * 0.5)
    if (rim) { s.at(x, z).box(0xb5a996, r === 0 ? TILE : 0.5, 0.9, r === 0 ? 0.5 : TILE, { x: c === 0 ? 4.4 : c === COLS - 1 ? -4.4 : 0, z: r === 0 ? 4.4 : 0 }).box(0xcfc4b0, r === 0 ? TILE : 0.7, 0.14, r === 0 ? 0.7 : TILE, { x: c === 0 ? 4.4 : c === COLS - 1 ? -4.4 : 0, y: 0.9, z: r === 0 ? 4.4 : 0 }); if (rand() < 0.4) tree(kit, x + (c === 0 ? -1.4 : c === COLS - 1 ? 1.4 : (rand() - 0.5) * 6), z + (r === 0 ? -1.4 : 0), 1.2 + rand() * 0.6); continue }
    const what = rand()
    if ((r + 20) % 2 === 0 && what < 0.62) { // a cottage, side on
      const w = 6 + rand() * 1.5, wall = pick([0xf2ead8, 0xf0c9b8, 0xbfd9dc, 0xf3dc9c, 0xd9e2c2]), roof = pick([0x6b7280, 0xb5614a, 0x5f6d7c, 0xa8583f]), h = s.at(x, z)
      h.box(wall, w, 3.2, 5.4, { y: 0.05 }).gable(roof, wall, w + 0.5, 2, 6.2, { y: 3.25 }).box(shade(roof, 0.75), w + 0.5, 0.14, 0.24, { y: 5.2 }).box(0xa8604a, 0.7, 1.3, 0.7, { x: w / 2 - 0.8, y: 4.6 }).box(pick([0x2f6f9f, 0xc4452f, 0x2f7d5b]), 0.9, 2, 0.1, { y: 0.05, z: 2.72 })
      for (const u of [-w * 0.28, w * 0.28]) kit.glass.at(x, z).box(0x5f8494, 1.1, 1, 0.1, { x: u, y: 1, z: 2.72 })
    } else if (what < 0.86) for (let i = 0; i < 2; i++) tree(kit, x + (rand() - 0.5) * 8, z + (rand() - 0.5) * 8, 1.3 + rand() * 1.1)
    if (rand() < 0.4) s.at(x, z).box(shade(0x5f7440, 0.9 + rand() * 0.3), TILE, 1, 0.9, { z: -4.6 })
  }
}

/** The pools of light that the lamps over the doors and out on the quays make after dark. */
function lights() {
  const spots: [number, number, number, number][] = [
    [75, 140, 13, 0xffc27a], [62, 139, 8, 0xffc27a], [88, 139, 8, 0xffc27a], ...TRAWLERS.map((t): [number, number, number, number] => [t.x, t.z, 9, 0xffe0a0]),
    [220, 55, 15, 0xd8dcff], [160, 134, 12, 0xd8dcff], [120, 52, 15, 0xd8dcff], [42, 154, 11, 0xffd9a0], [LIGHTHOUSE.x, LIGHTHOUSE.z, 12, 0xffeebb], [102, 120, 7, 0xff9a6a], [138, 120, 7, 0xff9a6a], [224, 160, 12, 0xd8dcff], [170, 110, 12, 0xd8dcff], [68, 110, 12, 0xd8dcff],
  ]
  const pools = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), pool(0xffffff), spots.length), m = new Matrix4()
  spots.forEach(([x, z, r, colour], i) => { pools.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(x, 0.13 + i * 0.0002, z)); pools.setColorAt(i, new Color(colour).multiplyScalar(r > 10 ? 0.3 : r === 9 ? 0.26 : 0.5)) })
  pools.frustumCulled = false
  return pools
}

/** Patched tarmac, kerbs, pavements and road markings for one tile of service road. */
function road(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t), h = TILE / 2, side = (TILE - 2 * KERB) / 2, y = KERB_HEIGHT
  const beside = (d: number) => at(t[0] + DIRS[d][0], t[1] + DIRS[d][1]), all = [0, 1, 2, 3], ways = all.filter(d => '.B'.includes(beside(d))), shut = all.filter(d => solid(t[0] + DIRS[d][0], t[1] + DIRS[d][1]))
  const straight = ways.length === 2 && (ways[0] + ways[1]) % 2 === 0, eastWest = ways.includes(0) && ways.includes(2)
  b.quad(shade(TARMAC, 0.97 + rand() * 0.06), TILE, TILE, 0, 0); patches(b, TARMAC, rand, 9, eastWest)
  if (straight) for (const lane of [-2.55, -1.0, 1.0, 2.55]) for (let i = 0; i < 2; i++) { // old tyre streaks
    const l = 2 + rand() * 6, a = (rand() - 0.5) * (TILE - l), o = lane + (rand() - 0.5) * 0.3
    b.quad(shade(TARMAC, 0.72), eastWest ? l : 0.14, eastWest ? 0.14 : l, eastWest ? a : o, eastWest ? o : a, 0.011)
  }
  if (rand() < 0.3) { const x = (rand() - 0.5) * 4, z = (rand() - 0.5) * 4; b.disc(shade(TARMAC, 0.6), 0.48, x, z, 0.012).disc(shade(TARMAC, 1.25), 0.38, x, z, 0.0125).disc(shade(TARMAC, 0.75), 0.3, x, z, 0.013) }

  // Pavement along each closed side, a line along each open one, then each corner.
  for (const d of all) {
    const [dx, dz] = DIRS[d], across = dx !== 0, o = KERB + side / 2
    if (!shut.includes(d)) { if (!'.Bp'.includes(beside(d))) b.quad(PAINT, across ? 0.2 : TILE, across ? TILE : 0.2, dx * 4.6, dz * 4.6, 0.014); continue }
    b.quad(shade(PAVING, 0.97 + rand() * 0.06), across ? side : 2 * KERB, across ? 2 * KERB : side, dx * o, dz * o, y)
    b.quad(KERBSTONE, across ? 0.22 : 2 * KERB, across ? 2 * KERB : 0.22, dx * (KERB + 0.11), dz * (KERB + 0.11), y + 0.004)
    for (let i = -3; i <= 3; i++) b.quad(shade(PAVING, 0.84), across ? side - 0.3 : 0.05, across ? 0.05 : side - 0.3, dx * (o + 0.13) + (across ? 0 : i), dz * (o + 0.13) + (across ? i : 0), y + 0.003)
    if (rand() < 0.4) b.quad(shade(TARMAC, 0.5), across ? 0.35 : 0.8, across ? 0.8 : 0.35, dx * (KERB - 0.22), dz * (KERB - 0.22), 0.014) // drain
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ex = !solid(t[0] + sx, t[1]), ez = !solid(t[0], t[1] + sz), o = KERB + side / 2
    const arc = (cx: number, cz: number, r: number, from: number, to: number, n = 7): XZ[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] })
    if (ex && ez) {
      if (!solid(t[0] + sx, t[1] + sz)) continue
      const a = Math.atan2(-sz, -sx), edge = arc(sx * h, sz * h, side, a - Math.PI / 4, a + Math.PI / 4), inner = arc(sx * h, sz * h, side - 0.22, a + Math.PI / 4, a - Math.PI / 4)
      b.poly(KERBSTONE, [...edge, [sx * h, sz * h]], { y }).poly(PAVING, [...inner, [sx * h, sz * h]], { y: y + 0.004 })
      continue
    }
    b.quad(PAVING, side, side, sx * o, sz * o, y)
    if (ex || ez) b.quad(KERBSTONE, ex ? side : 0.22, ex ? 0.22 : side, ex ? sx * o : sx * (KERB + 0.11), ex ? sz * (KERB + 0.11) : sz * o, y + 0.004)
    else { // outside of a bend: round it off
      const r = 2.6, k = KERB - r, a = Math.atan2(sz, sx), edge = arc(sx * k, sz * k, r, a - Math.PI / 4, a + Math.PI / 4), outer = arc(sx * k, sz * k, r + 0.22, a + Math.PI / 4, a - Math.PI / 4)
      const far = KERB + 0.24, ends: XZ[] = [[sx * k, sz * far], [sx * far, sz * far], [sx * far, sz * k]] // wide enough to cover the straight kerbs
      b.poly(PAVING, [...edge, ...(sx === sz ? ends : ends.reverse())], { y: y + 0.006 }).poly(KERBSTONE, [...edge, ...outer], { y: y + 0.008 })
    }
  }

  const dash = (x: number, z: number, l: number, w: number, ew: boolean) => b.quad(shade(PAINT, 0.88 + rand() * 0.16), ew ? l : w, ew ? w : l, x, z, 0.016)
  if (straight) for (const o of [-2.5, 2.5]) dash(eastWest ? o : 0, eastWest ? 0 : o, 2.4, 0.16, eastWest)
  else if (ways.length > 2) for (const d of ways) { // a junction: give way from the side road
    if (ways.length === 3 ? ways.includes((d + 2) % 4) : d % 2 === 0) continue
    const [dx, dz] = DIRS[d]
    if ([-1, 1].some(s => at(t[0] + dz * s, t[1] + dx * s) === '.' && at(t[0] + dx + dz * s, t[1] + dz + dx * s) === '.')) continue // two roads wide
    for (const row of [0, 0.32]) for (let i = 0; i < 4; i++) { const o = 0.55 + i * 0.85; dash(dx * (h - 0.5 + row) + dz * -o, dz * (h - 0.5 + row) + dx * o, 0.5, 0.14, dz !== 0) }
  }
}

/** The tree at the head of the basin, for Christmas. */
function christmasTree() {
  const b = new Batch(), lit = new Batch(), root = new Group(), ring = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return { x: Math.cos(a) * r, z: Math.sin(a) * r } })
  b.cylinder(0x7d5d43, 1.15, 0.8, {}, 10).cylinder(0x5b4636, 0.25, 1.2, {}, 6)
  for (let i = 0; i < 4; i++) { // green branches with snow on top of each layer
    const r = 2 - i * 0.45, h = 2.2, y = 0.9 + i * 1.4
    b.cone(shade(0x2f6b45, 0.85 + i * 0.09), r, h, { y, ry: i * 0.4 }, 11).cone(0xeaf0ff, r * 0.86, h * 0.86, { y: y + h * 0.14 + 0.05, ry: i * 0.4 }, 11)
    ring(10 - i * 2, r * 0.93, i * 0.5).forEach((p, k) => lit.blob([0xffd27a, 0x7fd4ff, 0xff9ec0, 0xfff6e4][k % 4], 0.14, { ...p, y: y + 0.18 }))
  }
  lit.poly(0xffe08a, ring(10, 1).map(({ x, z }, i): XZ => i % 2 ? [x * 0.38, z * 0.38] : [x * 0.85, z * 0.85]), { y: 7.45 })
  root.add(b.mesh(), lit.mesh(new MeshBasicMaterial({ vertexColors: true }), false)); root.position.set(TREE.x, 0, TREE.z); root.scale.setScalar(1.15)
  return root
}
export function dispose(o: Object3D) {
  o.traverse(c => { const m = c as Mesh; m.geometry?.dispose(); (m as InstancedMesh).isInstancedMesh && (m as InstancedMesh).dispose(); for (const x of [m.material ?? []].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
}
