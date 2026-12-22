// Reproduce the numbers in docs/feel.md without a browser.
//   node tools/feel.mjs flight        swing speed -> launch speed
//   node tools/feel.mjs match 2 12    level (1-3), matches per row
// A third argument points at another checkout, for a before/after comparison.
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const [task = 'flight', ...rest] = process.argv.slice(2)
const root = pathToFileURL(resolve(rest[2] || (task === 'flight' && rest[0]) || '.') + '/')
const game = await import(new URL('tour/game.js', root))
const { Match, defaultSettings, base } = game
const settings = (more) => ({ ...structuredClone(defaultSettings), ...more })

if (task === 'flight') {
  const launch = game.hitShuttle
    ? game.hitShuttle
    : await import(new URL('src/flight.js', root)).then(
        ({ fly }) =>
          (from, o) =>
            fly(from, o.target, o.kind, o.power, o.edge * 0.28, 18 + o.power * 63)
      )
  for (const y of [2.1, 2.45])
    for (const speed of [5, 8, 12, 15, 20, 25]) {
      const from = { x: 0.2, y, z: 3.9 },
        o = game.shot(settings(), { speed, nx: 0, ny: -0.1, vx: 0, vy: -0.45 * speed, off: 0.3 }, from, () => 0.5)
      const f = launch(from, o)
      console.log(
        `contact ${y} m  swing ${speed} m/s  ${o.kind}  ${Math.round(f.speed * 3.6)} km/h  lands ${f.end.toFixed(2)} s, ${f.target.z.toFixed(1)} m`
      )
    }
} else {
  const level = Number(rest[0] || 2),
    matches = Number(rest[1] || 12)
  // A simulated player with fixed habits. Mistakes grow as time gets short.
  // Useful for comparing settings, not as a forecast for real people.
  for (const id of [0, 1, 2])
    for (const speed of [4.8, 10, 18]) {
      let seed = 11
      const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
      const points = [0, 0],
        rallies = [],
        faults = [0, 0]
      for (let m = 0; m < matches; m++) {
        const g = new Match(settings({ level, opponent: id + 1 }), () => {}, random)
        g.start()
        let seen = null
        for (let k = 0; k < 72 * 900 && g.phase !== 'over'; k++) {
          if (g.phase === 'ready' && !g.auto) g.serve({ speed: 4, nx: 0.1, ny: 0 })
          const f = g.flight
          if (g.phase === 'flight' && g.incoming && seen !== f && g.ball.z > base - 0.72) {
            seen = f
            const out = !f.guide || f.net,
              time = f.guide ? f.guide.t / g.rate : 9
            if (random() > (out ? 0.7 : 0.12 + (0.5 * Math.max(0, 0.55 - time)) / 0.55)) {
              const high = g.ball.y > 1.7
              g.swing({
                speed: speed * (0.8 + 0.4 * random()),
                nx: (random() - 0.5) * 1.3,
                ny: high ? -0.05 : random() < 0.5 ? 0.3 : 0.05,
                vx: 0,
                vy: high ? -3 : 1,
                off: random() * 0.85,
              })
            }
          }
          const before = g.phase
          g.tick(1 / 72)
          if (before !== 'flight' || (g.phase !== 'point' && g.phase !== 'over')) continue
          points[g.winner]++
          rallies.push(g.count)
          if (g.message !== 'in') faults[Number(g.incoming)]++
        }
      }
      rallies.sort((a, b) => a - b)
      const total = points[0] + points[1]
      console.log(
        `level ${level} rival ${id} swing ${speed} m/s  points won ${Math.round((points[0] / total) * 100)}%  rally median ${rallies[rallies.length >> 1]}  rival faults ${Math.round((faults[1] / total) * 100)}%`
      )
    }
}
