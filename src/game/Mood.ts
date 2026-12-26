import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'
import type { ShiftId } from './Shift'

interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; back: number; leaves: number; glow: number; haze: string; deep: number; shallow: number; glint: number }
/** The light for each shift. `from` is where the sun is; `haze` tints the edges of the picture (style.css); deep, shallow and glint are the water. */
const MOODS: Record<ShiftId, Mood> = {
  catch: { sun: 0xffe6c4, power: 3.3, from: [-0.72, 0.9, -0.42], sky: 0xb9cfe6, earth: 0x8a8090, fill: 1.5, back: 0x4f9aa8, leaves: 0xa3b24c, glow: 0, haze: '#e8bd78', deep: 0x2b7f94, shallow: 0x57adb4, glint: 0xfff0cc },
  slip: { sun: 0xfff6e8, power: 3.1, from: [0.5, 1.15, -0.4], sky: 0xb9d8ee, earth: 0x7f8a8c, fill: 1.55, back: 0x3f9fc0, leaves: 0x7fae5a, glow: 0, haze: '#4f9fc4', deep: 0x1f7fa8, shallow: 0x45b0c4, glint: 0xffffff },
  sunset: { sun: 0xffa870, power: 3.1, from: [-0.95, 0.55, -0.32], sky: 0xb3a0d0, earth: 0x7a6480, fill: 1.55, back: 0x7a5f86, leaves: 0xb0904c, glow: 0, haze: '#a8587f', deep: 0x4a5a86, shallow: 0xb07a86, glint: 0xffc08a },
  night: { sun: 0x7f9fe0, power: 1.15, from: [-0.5, 1.1, -0.5], sky: 0x5a72a8, earth: 0x2f3458, fill: 1.35, back: 0x0c1a30, leaves: 0x5f7f6a, glow: 1, haze: '#0a1330', deep: 0x0c1c36, shallow: 0x1d3a5c, glint: 0x55749c },
  christmas: { sun: 0xffe4cc, power: 2, from: [0.66, 0.95, -0.42], sky: 0x9fb2ea, earth: 0x5a5f8c, fill: 1.6, back: 0x3a567c, leaves: 0x4f7a58, glow: 0.6, haze: '#3a4f8c', deep: 0x2a4468, shallow: 0x4a6f94, glint: 0xa9bcd8 },
}

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()
  private scene: Scene
  current: Mood = MOODS.catch
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 170
    scene.add(this.sun, this.sun.target, this.sky)
  }
  set(id: ShiftId) {
    const m = this.current = MOODS[id]
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    this.scene.background = new Color(m.back)
    document.documentElement.style.setProperty('--haze', m.haze); document.body.dataset.mood = id
    return m
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 85)
  }
}
