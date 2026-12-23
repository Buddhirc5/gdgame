// Headless playtest: a simple driver runs the whole route at different speeds.
import { ready, Sim, len } from '../src/sim.js'
import { centre, heading, LENGTH } from '../src/level.js'
await ready()
const run = (kmh, brakeForBumps = false) => {
  const t0 = performance.now(), s = new Sim(); const x0 = s.toCar(s.parts.pelvis.body.translation())
  let maxErr = 0, log = [], n = 0
  while (s.state !== 'fail' && s.state !== 'win' && s.time < 240 && n++ < 120 * 260) {
    const p = s.car.translation(), sp = s.speed, look = 5 + sp * .55, S = -p.z + look, f = { x: centre(S) - p.x, z: -S - p.z }, l = s.toCar({ x: p.x + f.x, y: p.y, z: p.z + f.z }), st = Math.max(-1, Math.min(1, -Math.atan2(l.z, l.x) * 3))
    const tgt = kmh / 3.6; s.step({ gas: sp < tgt ? .8 : 0, brake: sp > tgt + 1.5 ? .5 : 0, steer: st }); for (const e of s.events.splice(0)) log.push(e.type + '@' + s.travel.toFixed(0))
    maxErr = Math.max(maxErr, Math.abs(centre(-p.z) - p.x)); if (Number.isNaN(p.x)) { log.push('NaN'); break }
  }
  const c = s.toCar(s.couch.translation())
  console.log(`${String(kmh).padStart(3)} km/h ${s.state.padEnd(5)} at ${s.travel.toFixed(0).padStart(4)}m ${s.time.toFixed(0)}s tea ${(s.tea * 100).toFixed(0)}% offline ${maxErr.toFixed(1)}m sofa(${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)}) seat0(${x0.x.toFixed(2)},${x0.y.toFixed(2)}) ${log.join(' ')} [${((performance.now() - t0) / 1000).toFixed(1)}s cpu]`)
  return s
}
for (const k of (process.argv[2] || '20,30,40,55,75').split(',')) run(+k)
