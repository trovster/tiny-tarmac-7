import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ Vehicle, apart }, A, S, T, { Bridge, BRIDGE }, { Traffic }, { Bot }, { stickDrive }, Storage, { unlocked }, { Truck }] } =
  await modules(['game/Vehicle', 'world/Harbour', 'game/Shift', 'game/Tow', 'game/Bridge', 'game/Traffic', 'game/Bot', 'game/Input', 'game/Storage', 'ui/UI', 'models'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
const open = { surfaceAt: () => ({ grip: 1, drag: 1 }), heightAt: () => 0, postsNear: () => [], wallsNear: () => [] }
function truck(boxes = 0, speed = 0) {
  const v = new Vehicle(); v.setBoxes(boxes); v.reset(0, 0, 0); drive(v, 1)
  while (v.speed < speed) v.step(DT, { ...idle, throttle: 1 }, open)
  return v
}
function drive(v, seconds, input = idle, world = open, each) {
  for (let t = 0; t < seconds; t += DT) { v.step(DT, { ...idle, ...(typeof input === 'function' ? input(t) : input) }, world); each?.(v) }
}
/** A swerve: hard one way, then hard the other. */
const flick = t => ({ steer: t < 0.7 ? 1 : t < 1.4 ? -1 : 0, throttle: 1 })
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), name = p => `${p.x.toFixed(0)},${p.z.toFixed(0)}`
const BAYS = [A.MARKET.bay, A.SLIP.bay, ...A.TRAWLERS.map(t => t.bay), ...A.HOMES.map(h => new T.Boat(h).ring)]
/** A shift of these jobs and nothing else, with no traffic. */
const shift = (jobs, more = {}) => new S.Shift({ id: 'catch', name: '', jobs, traffic: 0, seed: 0, par: 99, melt: 60, ...more })
const place = (s, p, yaw = 0) => { s.vehicle.reset(p.x, p.z, yaw); s.step(DT, idle) }
const wait = (s, seconds, input = idle, each) => { for (let t = 0; t < seconds; t += DT) { s.step(DT, { ...idle, ...input }); each?.(s) } }
const kinds = s => s.events.splice(0).map(e => e.type)
const water = p => '~Bp'.includes(A.at(...A.tileAt(p.x, p.z)))
/** With five crates on board, fresh from the trawler. */
function loaded(more) { const s = shift(['fish'], more); place(s, s.trawler.bay); wait(s, 4); assert.equal(s.onboard, 5); return s }
/** Hitched up to a boat, on the long road along the top, heading east. */
function towing(more) {
  const s = shift(['boat'], more), b = s.boat
  place(s, b.ring, b.yaw); wait(s, 0.6); assert(s.towing, 'hitched up')
  s.vehicle.reset(120, 40, Math.PI / 2); b.line(s.vehicle)
  return s
}
/** Straight off the quay by the market. */
const dive = s => { s.vehicle.reset(75, 140, 0); s.vehicle.velocity.z = 9; for (let t = 0; t < 2 && !s.dunk; t += DT) s.step(DT, { ...idle, throttle: 1 }); assert(s.dunk, 'over the edge') }

test('harbour: the map is closed in, has no dead ends, and nothing is out of reach, even with the bridge open', () => {
  assert(A.MAP.every(r => r.length === A.COLS))
  for (const [c, r] of A.tiles) assert(c > 0 && r > 0 && c < A.COLS - 1 && r < A.ROWS, 'open at the edge')
  const free = A.tiles.filter(t => A.exits(t).length && A.at(...t) !== 'B')
  for (const shut of ['', 'B']) {
    const seen = new Set([A.tileAt(A.START.x, A.START.z).join()]), queue = [A.tileAt(A.START.x, A.START.z)]
    while (queue.length) { const t = queue.pop(); for (const d of A.exits(t)) { const n = [t[0] + A.DIRS[d][0], t[1] + A.DIRS[d][1]]; if (!seen.has(n.join()) && A.at(...n) !== shut) { seen.add(n.join()); queue.push(n) } } }
    for (const t of free) assert(seen.has(t.join()), `can't get to ${t}${shut && ' with the bridge open'}`)
  }
  for (const t of free.filter(t => A.at(...t) === '.')) assert(A.exits(t).length > 1, `dead end at ${t}`)
})
test('harbour: every bay has room for the truck, and there is a way between any two of them', () => {
  for (const a of BAYS) {
    assert(A.room(a, a) > 3, `too tight at ${name(a)}`); assert(!water(a))
    for (const b of BAYS) for (const d of A.exits(A.tileAt(a.x, a.z))) assert(A.route(A.tileAt(a.x, a.z), A.tileAt(b.x, b.z), d), `${name(a)} to ${name(b)}`)
  }
})
test('harbour: lampposts, lobster pots and cones stand clear of walls, water, bays and each other', () => {
  const { things } = new A.Harbour()
  assert(things.filter(t => t.kind === 'lamp').length > 25)
  for (const [i, t] of things.entries()) {
    assert(A.room(t, t) > 0, `a ${t.kind} in a wall at ${name(t)}`)
    for (const b of BAYS) assert(far(t, b) > 4, `a ${t.kind} in the bay at ${name(b)}`)
    for (const o of things.slice(i + 1)) assert(far(t, o) > 1, `two things at ${name(t)}`)
  }
})
test('surfaces: a wet quay is as fast as a dry one but slippery, sand is slow, and snow takes grip from everything', () => {
  const dry = new A.Harbour(), snow = new A.Harbour(true), find = c => A.centre(A.tiles.find(t => A.at(...t) === c)), [hard, wet, sand] = ['.', 'w', 's'].map(find)
  const on = (p, w = dry) => w.surfaceAt(p.x, p.z)
  assert(on(wet).grip < on(hard).grip * 0.7); assert.equal(on(wet).drag, on(hard).drag); assert(on(sand).drag > on(hard).drag * 4)
  for (const p of [hard, wet, sand]) assert(on(p, snow).grip < on(p).grip * 0.8)
})
test('wet quays: the truck runs wide in a corner, and takes longer to stop', () => {
  const on = grip => {
    const world = { ...open, surfaceAt: () => ({ grip, drag: 1 }) }, a = truck(0, 10), b = truck(0, 10), { z } = b.position
    drive(a, 1.5, { steer: 1 }, world); for (let t = 0; t < 9 && b.speed > 0.3; t += DT) b.step(DT, { ...idle, brake: 1 }, world)
    return [Math.abs(T.angle(Math.atan2(a.velocity.x, a.velocity.z))), b.position.z - z]
  }
  const [turn, stop] = on(1), [wide, long] = on(new A.Harbour().surfaceAt(75, 140).grip)
  assert(wide < turn * 0.75, `turned ${wide.toFixed(2)} against ${turn.toFixed(2)}`); assert(long > stop * 1.4, `stopped in ${long.toFixed(1)} m against ${stop.toFixed(1)}`)
})

test('truck: settles level and still', () => {
  for (const n of [0, 5]) { const v = truck(n); drive(v, 3); assert(v.up.y > 0.999); assert(v.speed < 0.02); assert.equal(v.grounded, 4) }
})
test('truck: steering right turns to the driver\'s right', () => {
  const v = truck(0, 5); drive(v, 1, { steer: 1 }) // heading south, so right is west
  assert(v.position.x < -0.5, String(v.position.x))
})
test('truck: bumps into round things with its nose, not only with its tail', () => {
  const v = truck(), wall = { x0: 0, z0: 14, x1: 0, z1: 14, r: 3 }; let hit = 0
  for (let t = 0; t < 4; t += DT) { v.step(DT, { ...idle, throttle: 1 }, { ...open, wallsNear: () => [wall] }); hit = Math.max(hit, v.events.wall) }
  assert(hit > 2); assert(v.position.z < 14 - 3 - 3.4, `the nose is ${(v.position.z + 3.75 - 11).toFixed(1)} m inside it`)
})
test('truck: a full load leans further, and neither ever topples', () => {
  const peak = n => { const v = truck(n, 10); let most = 0; drive(v, 4, flick, open, v => { most = Math.max(most, Math.abs(v.lean)); assert(v.up.y > 0.9) }); return most }
  const empty = peak(0), full = peak(5)
  assert(empty > 0.1 && full > empty * 1.2, `${empty} / ${full}`)
})
test('wheels: nothing shows through the bed, however hard the truck rocks', () => {
  const model = new Truck(), ray = new Raycaster(), down = new Vector3(), at = new Vector3()
  /** Looks straight down on an empty bed: the first thing to be seen has to be the planks. */
  const check = (v, what) => {
    model.update(v, 1, DT, [], 0); model.root.updateMatrixWorld(true)
    const bed = model.root.children[1]
    for (let x = -1.3; x <= 1.31; x += 0.2) for (const z of [-3.4, -2.7, -2.45, -2.2, -1.95, -1.7, -0.6, 0.6, 1.3]) {
      bed.localToWorld(at.set(x, 2.5, z)); down.set(0, -1, 0).transformDirection(bed.matrixWorld)
      ray.set(at, down)
      const [hit] = ray.intersectObject(model.root).filter(h => h.object.visible)
      assert(hit.object.parent === bed && Math.abs(bed.worldToLocal(hit.point).y - 1.12) < 0.02, `${what}: something shows through the bed at ${x.toFixed(2)}, ${z}`)
    }
  }
  for (const n of [0, 5]) {
    const v = truck(n, 12); let k = 0
    check(v, 'level')
    drive(v, 4, flick, open, v => { if (k++ % 6 === 0) check(v, `${n} boxes, lean ${v.lean.toFixed(2)}`) })
  }
})

test('fish: the trawler fills the truck, and the market takes the lot, top crate first', () => {
  const s = shift(['fish'])
  assert.equal(s.target.kind, 'trawler'); assert.equal(s.cold, undefined)
  place(s, s.trawler.bay); wait(s, 1); assert(s.busy); wait(s, 3); assert.equal(s.onboard, 5); assert(!s.busy)
  assert.equal(s.target.kind, 'market'); assert(s.cold > 0.9); assert(kinds(s).includes('loaded'))
  place(s, A.MARKET.bay); wait(s, 4)
  assert.equal(s.onboard, 0); assert(s.done); assert.equal(s.lost, 0)
  assert.deepEqual(s.events.filter(e => e.type === 'drop').map(e => e.item.look), [4, 3, 2, 1, 0])
})
test('fish: the trawlers take turns', () => {
  const s = shift(['fish', 'fish']), first = s.trawler
  place(s, first.bay); wait(s, 4); place(s, A.MARKET.bay); wait(s, 4); assert.equal(s.job, 1); assert.notEqual(s.trawler, first)
})
test('ice: it melts on the way, warns you, then the crates go off one at a time, and each counts as lost', () => {
  const s = loaded({ melt: 20 }); s.events = []
  const { cold } = s; wait(s, 10); assert(Math.abs(cold - s.cold - 0.5) < 0.01, s.cold); assert.equal(kinds(s).filter(k => k === 'melting').length, 1); assert.equal(s.lost, 0)
  wait(s, 11); assert.equal(s.lost, 1); assert.equal(s.cold, 0); assert(s.stack[4].off, 'the top one first')
  wait(s, 60); assert.equal(s.lost, 5); assert(s.stack.every(i => i.off))
  place(s, A.MARKET.bay); wait(s, 4); assert(s.done, 'and the shift can still be finished')
})
test('ice: a crate left on the quay melts too', () => {
  const s = loaded({ melt: 12 }); place(s, A.START, Math.PI / 2); s.knock()
  assert.equal(s.dropped.length, 1); wait(s, 70); assert(s.dropped.every(d => d.item.off) && s.stack.every(i => i.off)); assert.equal(s.lost, 6, 'once for falling off, and once each for going off')
})
test('fish: a hard hit loses the top crate on to a clear, dry spot, and the arrow points to it', () => {
  const s = loaded(), top = s.stack.at(-1); s.vehicle.reset(25, 112, Math.PI); s.vehicle.velocity.z = -11; wait(s, 0.8, { throttle: 1 })
  assert.equal(s.lost, 1); assert.equal(s.onboard, 4); assert.equal(s.dropped[0].item, top)
  const [d] = s.dropped; assert.deepEqual([s.target.kind, s.target.x, s.target.z], ['item', d.x, d.z]); assert(A.room(d, d) > 3.4)
  wait(s, 1.2); place(s, d); assert.equal(s.stack.at(-1), top); assert.equal(s.target.kind, 'market')
})

test('splash: over the edge you lose the top crate, pay £50, and are back on the quay close by in under three seconds', () => {
  const s = loaded(); dive(s); const { x, z } = s.vehicle.position
  assert.equal(s.lost, 1); assert.equal(s.onboard, 4); assert.equal(s.dropped.length, 1)
  wait(s, 3); assert(!s.dunk); const v = s.vehicle, k = kinds(s)
  assert(k.includes('over') && k.includes('splash') && k.includes('fished')); assert.equal(s.hits.splash, 1); assert.equal(s.owed, 50)
  assert(far(v.position, { x, z }) < 14, `put back ${far(v.position, { x, z }).toFixed(0)} m away`); assert(v.up.y > 0.99); assert(A.room(v.position, v.position) > 3)
  const [d] = s.dropped; assert(far(d, v.position) > 5, 'not on top of the crate'); place(s, d); assert.equal(s.onboard, 5)
})
test('splash: with an empty truck it costs only the £50, and driving straight back in is allowed', () => {
  const s = shift(['fish'])
  for (let i = 1; i < 4; i++) { dive(s); wait(s, 3); assert(!s.dunk); assert.equal(s.hits.splash, i); assert.equal(s.lost, 0) }
})
test('splash: wherever you go over, there is a way back to the job', () => {
  for (const [c, r] of A.tiles) for (const [d, [dx, dz]] of A.DIRS.entries()) {
    if (A.at(c + dx, r + dz) !== '~' || A.at(c, r) === 'B') continue
    const s = shift(['fish']), p = A.centre([c, r]); s.harbour.things.length = 0
    s.vehicle.reset(p.x + dx * 2, p.z + dz * 2, A.headingOf(d)); s.vehicle.velocity.set(dx * 8, 0, dz * 8)
    for (let t = 0; t < 3 && !s.dunk; t += DT) s.step(DT, { ...idle, throttle: 1 })
    if (!s.dunk) continue // a bollard was in the way
    assert(water(s.dunk.to), `lands on the quay from ${c},${r}`); wait(s, 2.6); assert(!s.dunk)
    const t = A.tileAt(s.vehicle.position.x, s.vehicle.position.z), b = s.target
    assert(A.exits(t).some(e => A.route(t, A.tileAt(b.x, b.z), e)), `stuck at ${t} after ${c},${r}`)
  }
})
test('splash: the boat behind breaks loose first, and waits on dry land', () => {
  const s = towing(), b = s.boat; s.vehicle.reset(95, 60, 0); b.line(s.vehicle); s.vehicle.velocity.z = 9
  for (let t = 0; t < 3 && !s.dunk; t += DT) s.step(DT, { ...idle, throttle: 1 })
  assert(s.dunk); assert(!s.towing); assert.equal(s.lost, 1); wait(s, 3)
  assert(!water(b))
  if (!s.towing) { assert.equal(b.state, 'parked'); assert(T.fits(b)); place(s, b.ring, b.yaw); wait(s, 0.6) } // it may be fished out just in front of it
  assert(s.towing)
})

test('boat: the truck has to have its back to it', () => {
  const s = shift(['boat']), b = s.boat
  place(s, b.ring, b.yaw + Math.PI); wait(s, 1); assert.equal(b.state, 'parked'); assert.equal(kinds(s).filter(k => k === 'nose').length, 1, 'and it is told so once')
  place(s, b.ring, b.yaw); wait(s, 1); assert(s.towing); assert(kinds(s).includes('hitch')); assert.equal(s.target.kind, 'slip')
})
test('boat: every one comes out of its berth without a scratch, straight or to either side', () => {
  for (const seed of [0, 1, 2, 3]) for (const steer of [-1, 0, 1]) {
    const s = shift(['boat'], { seed }), v = s.vehicle; place(s, s.boat.ring, s.boat.yaw); wait(s, 0.6)
    for (let t = 0; t < 1.6; t += DT) s.step(DT, { ...idle, throttle: v.speed < 4 ? 1 : 0, steer })
    assert(s.towing, `${s.boat.home.name} ${steer}`); assert.equal(s.hits.boat, 0)
  }
})
test('boat: it follows like a trailer, on a bar that never stretches, and never folds past the truck', () => {
  const s = towing(), v = s.vehicle, b = s.boat
  for (let t = 0; t < 14; t += DT) {
    s.step(DT, { ...idle, throttle: v.speed < 6 ? 1 : 0, steer: Math.sin(t * 0.9) })
    if (!s.towing) break
    const h = T.hitchOf(v); assert(Math.abs(far(h, b) - T.BAR) < 0.05, far(h, b)); assert(Math.abs(T.angle(b.yaw - v.yaw)) < 1.5)
  }
})
test('boat: at the slipway it lets go, slides down into the water and motors off, without touching the truck', () => {
  for (const yaw of [0, 1, 2, 3].map(k => k * Math.PI / 2)) {
    const s = shift(['boat', 'fish']), b = s.boat; place(s, b.ring, b.yaw); wait(s, 0.6)
    s.vehicle.reset(A.SLIP.bay.x, A.SLIP.bay.z, yaw); b.line(s.vehicle); s.step(DT, idle); wait(s, 0.6)
    assert.equal(b.state, 'leaving', `facing ${yaw.toFixed(1)}`); assert.equal(s.job, 1)
    let near = Infinity
    for (let t = 0; t < 60 && b.state !== 'gone'; t += DT) { s.step(DT, idle); if (t > 2 && !b.afloat) { const { x, z } = s.vehicle.position; near = Math.min(near, apart(x, z, x, z, b.wall)) } }
    assert.equal(b.state, 'gone', `stopped at ${name(b)}`); assert(near > 1.5, `came within ${near.toFixed(1)} m, facing ${yaw.toFixed(1)}`); assert(kinds(s).includes('afloat'))
  }
})
test('boat: hitting something hard breaks the bar, and it can be hitched up again', () => {
  const s = towing(), b = s.boat
  s.vehicle.reset(120, 40, Math.PI); s.vehicle.velocity.z = -11; b.line(s.vehicle) // into the houses
  for (let t = 0; t < 4 && s.towing; t += DT) s.step(DT, { ...idle, throttle: 1 })
  assert(!s.towing, 'the bar holds'); assert.equal(s.lost, 1); assert(s.owed === 0 || s.owed >= 400)
  wait(s, 1.5); assert.equal(b.state, 'parked'); assert(T.fits(b)); assert.equal(s.target.kind, 'boat')
  place(s, b.ring, b.yaw); wait(s, 0.6); assert(s.towing)
})
test('throwing the truck about, with a boat or without, never leaves anything stuck or through a wall', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = seed % 2 ? towing({ seed }) : loaded({ seed }), v = s.vehicle; let k = seed * 7.3, out = 0
    for (let t = 0; t < 60; t += DT) {
      if (Math.floor(t) !== Math.floor(t - DT)) k = Math.sin(k * 91.7) * 43.1
      s.step(DT, { ...idle, steer: Math.sin(k), throttle: k % 1 > -0.6 ? 1 : 0, brake: k % 1 > -0.6 ? 0 : 1 })
      assert(Number.isFinite(v.position.x), 'lost')
      if (s.dunk) { out = 0; continue }
      const { x, z } = v.position; out = A.open(...A.tileAt(x, z)) || A.at(...A.tileAt(x, z)) === 'y' || A.at(...A.tileAt(x, z)) === 'B' ? 0 : out + DT
      assert(out < 0.5, `the truck is out at ${name(v.position)}`)
      if (s.boat?.state === 'parked' && t % 4 < DT) { place(s, s.boat.ring, s.boat.yaw); wait(s, 0.5) }
    }
  }
})

test('bridge: it gives fair warning, opens for the boat, and is back for the road within a minute', () => {
  const b = new Bridge(), log = []; let was, t = 0, closed = 0, bell = 0
  for (; t < 150; t += DT) {
    if (b.step(DT, [])) bell++
    if (b.phase !== was) log.push([was = b.phase, t])
    if (b.ringing && b.gate) closed += DT; else { assert(closed < 45, `shut to the road for ${closed.toFixed(0)} s`); closed = 0 }
    const { x, z } = b.boat, under = Math.abs(z - BRIDGE.z) < 5 + 5.5
    if (under) assert.equal(b.swing, 1, 'the boat goes through a closed bridge')
    if (b.phase === 'shut' || b.phase === 'warn') assert.equal(b.swing, 0)
    assert(water({ x, z }), `the boat is aground at ${x.toFixed(0)},${z.toFixed(0)}`)
  }
  const [warn, gates] = ['warn', 'gates'].map(p => log.find(l => l[0] === p)[1])
  assert(gates - warn >= 4.9, 'time to get across'); assert(bell >= 2)
})
test('bridge: the gates stay up while anyone is on it, and hold a truck back once they are down', () => {
  const s = shift(['fish']), { bridge } = s.harbour; s.vehicle.reset(120, 120, Math.PI / 2)
  wait(s, 50); assert.equal(bridge.phase, 'warn'); assert.equal(bridge.gate, 0)
  s.vehicle.reset(92, 120, Math.PI / 2); wait(s, 3); assert(bridge.gate > 0)
  wait(s, 2, { throttle: 1 }); assert(s.vehicle.position.x < BRIDGE.x - BRIDGE.gate, 'through the gate'); assert(!s.dunk)
})
test('bridge: across it the truck stays on the deck, and stays dry', () => {
  const s = shift(['fish']), v = s.vehicle; v.reset(95, 120, Math.PI / 2)
  for (let t = 0; t < 8 && v.position.x < 142; t += DT) s.step(DT, { ...idle, throttle: 1, steer: Math.sin(t * 3) * 0.4 })
  assert(v.position.x >= 142, name(v.position)); assert.equal(s.hits.splash, 0)
})

test('bills: a cone is £5 and lobster pots £20, and neither costs you what you carry; a lamppost is £250 and does', () => {
  for (const [kind, cost, lost] of [['cone', 5, 0], ['pots', 20, 0], ['lamp', 250, 1]]) {
    const s = loaded(), free = (t, [x, z]) => A.room({ x: t.x - x * 7, z: t.z - z * 7 }, t) > 0.8
    const t = s.harbour.things.find(t => t.kind === kind && A.DIRS.some(d => free(t, d))), [x, z] = A.DIRS.find(d => free(t, d))
    s.harbour.things.splice(0, Infinity, t) // on its own
    s.vehicle.reset(t.x - x * 7, t.z - z * 7, Math.atan2(x, z)); s.vehicle.velocity.set(x * 9, 0, z * 9)
    for (let k = 0; k < 1 && !t.down; k += DT) s.step(DT, idle)
    assert(t.down, kind); assert.equal(s.hits[kind], 1); assert.equal(s.owed, cost); assert.equal(s.lost, lost, kind)
  }
})
test('recovering puts the truck on clear ground, upright, with its boat straight behind it', () => {
  const s = towing(); s.vehicle.rotation.setFromAxisAngle({ x: 0, y: 0, z: 1 }, 3); wait(s, 2.2)
  assert(s.vehicle.up.y > 0.9); assert(s.towing); assert(T.fits(s.boat))
})
test('stars', () => {
  const [d] = S.SHIFTS
  assert.deepEqual(S.starsFor(d, d.par, 0), [true, true, true]); assert.deepEqual(S.starsFor(d, d.par + 1, 2), [true, false, false])
})

test('traffic: ten minutes at the busiest, bridge and all, never jams or crashes', () => {
  const traffic = new Traffic(6), truck = new Vehicle(), bridge = new Bridge(); truck.reset(120, 90, 0)
  let worst = 0, laps = traffic.movers.map(() => 0)
  for (let t = 0; t < 600; t += DT) {
    traffic.step(DT, truck, [], bridge.ringing ? bridge.gates : []); bridge.step(DT, traffic.movers.map(m => m.wall))
    traffic.movers.forEach((m, i) => { laps[i] += m.v * DT / m.path.length; worst = Math.max(worst, m.blocked) })
    if (bridge.swing) for (const m of traffic.movers) assert(bridge.gate === 1 && Math.abs(m.x - BRIDGE.x) > BRIDGE.gate - 1 || Math.abs(m.z - BRIDGE.z) > 7, `the ${m.kind} is on the bridge while it turns`)
    if (Math.floor(t * 4) !== Math.floor((t - DT) * 4)) for (const [i, a] of traffic.movers.entries()) for (const b of traffic.movers.slice(i + 1)) assert(apart(a.wall.x0, a.wall.z0, a.wall.x1, a.wall.z1, b.wall) - a.wall.r > -0.3, `${a.kind} and ${b.kind} touch at ${name(a)}`)
  }
  assert(worst < 45, `something waited ${worst.toFixed(0)} s`); assert(laps.every(n => n > 4), laps.map(n => n.toFixed(1)).join())
})
for (const quiet of [false, true]) for (const base of S.SHIFTS) test(`the bot works ${base.name}${quiet ? ' on empty roads' : ''} in the par time, without losing anything`, () => {
  const def = quiet ? { ...base, traffic: 0 } : base, s = new S.Shift(def), bot = new Bot(s)
  while (!s.done && s.time < def.par * 2) s.step(DT, bot.input(DT))
  assert(s.done, 'not finished'); assert.equal(s.lost, 0); assert.equal(s.owed, 0); assert(s.time <= def.par, `par ${def.par} but the bot took ${s.time.toFixed(1)}`)
  if (!quiet) assert(s.time > def.par * 0.9, `par ${def.par} is too easy: the bot took ${s.time.toFixed(1)}`)
})

test('thumbstick: turns the short way round to the heading, and backs up when pulled behind', () => {
  assert.equal(stickDrive(0.1, 0, 0).throttle, 0)
  assert(stickDrive(1, 0, 0).steer < 0); assert(stickDrive(1, 0, Math.PI).steer > 0)
  const ahead = stickDrive(0, 1, 0); assert.equal(ahead.throttle, 1); assert(Math.abs(ahead.steer) < 1e-6)
  const back = stickDrive(0, -1, 0); assert.equal(back.throttle, 0); assert.equal(back.brake, 1)
})

test('progress: finishing a shift opens the next, stars are kept, and unreadable data starts fresh', () => {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) } })
  assert.deepEqual([0, 1, 2].map(unlocked), [true, false, false])
  Storage.saveBest('catch', 100, [true, true, false])
  assert.deepEqual([0, 1, 2].map(unlocked), [true, true, false])
  assert.deepEqual(Storage.saveBest('catch', 120, [true, false, true]), { best: { time: 100, stars: [true, true, true] }, record: false })
  for (const bad of ['{oops', '7', '{"time":"x"}', '[]']) { data.set('tt-harbour:best:catch', bad); assert.equal(Storage.loadBest('catch'), null, bad); assert(!unlocked(1)) }
  globalThis.location = { search: '?unlock' }
  try { assert(S.SHIFTS.every((_, i) => unlocked(i))) } finally { delete globalThis.location }
  assert(!unlocked(1))
})
