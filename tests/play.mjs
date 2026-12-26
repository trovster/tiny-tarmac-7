// Lets the bot play whole shifts and prints how it got on: node tests/play.mjs [shift number]
import { modules } from './harness.mjs'
const { server, result: [{ Shift, SHIFTS }, { Bot }] } = await modules(['game/Shift', 'game/Bot'])
const DT = 1 / 120, only = process.argv[2]
for (const base of only ? [SHIFTS[only - 1]] : SHIFTS) for (const def of [base, { ...base, traffic: 0 }]) {
  const shift = new Shift(def), bot = new Bot(shift)
  let roll = 0, bumps = 0, honks = 0, wait = 0, ice = 1, splashes = 0
  const jobs = []
  while (!shift.done && shift.time < 900) {
    shift.step(DT, bot.input(DT)); roll = Math.max(roll, Math.abs(shift.vehicle.lean)); ice = Math.min(ice, shift.cold ?? 1)
    for (const e of shift.events.splice(0)) {
      if (e.type === 'bump' && e.power > 1.5) bumps++; if (e.type === 'honk') honks++; if (e.type === 'over') splashes++
      if (process.env.V && !['bump', 'honk', 'load', 'drop'].includes(e.type)) console.log(shift.time.toFixed(1), e.type, e.bill ?? '', e.at.x.toFixed(0), e.at.z.toFixed(0))
      if (e.type === 'job' || e.type === 'done') jobs.push(`${def.jobs[jobs.length]} @${shift.time.toFixed(0)}`)
    }
    wait = Math.max(wait, ...shift.traffic.movers.map(m => m.blocked))
  }
  const { x, z } = shift.vehicle.position
  console.log(def.name.padEnd(12), `traffic ${def.traffic}`, shift.done ? 'done' : `STUCK at ${x.toFixed(0)},${z.toFixed(0)}`, `${shift.time.toFixed(1)}s`, `(${jobs.join(', ')})`, `ice ${(ice * def.melt).toFixed(0)}s`, `lost ${shift.lost}`, `owed £${shift.owed}`, `splashes ${splashes}`, `bumps ${bumps}`, `honks ${honks}`, `lean ${(roll * 57.3).toFixed(1)}°`, `longest traffic wait ${wait.toFixed(0)}s`)
}
await server.close()
