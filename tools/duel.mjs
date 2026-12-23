// How are points won against each level, and who plays the shots in doubles?
//   node tools/duel.mjs single 3 [matches] [folder of another version]
//   node tools/duel.mjs doubles 2 [matches] [folder]
// Virtual players with a plan. They always hit in and miss at a fixed rate, so
// the difference between the plans is the rival's doing. Not a forecast of how
// a person will score. Add `rig` as a last argument to make the rivals reach
// the shuttle with their real skeletons, as they must in the headset.
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const lcg = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

// What each player does with a ball at this height. x is a side, -1 to 1.
const lob = (x, speed = 11) => ({ speed, nx: x * 0.8, ny: 0.4, vx: 0, vy: 1 }),
  flat = (x) => ({ speed: 9, nx: x * 0.8, ny: 0.02, vx: 0, vy: 0 }),
  tap = (x) => ({ speed: 1.9, nx: x * 0.8, ny: 0.1, vx: 0, vy: 0 }),
  hit = (x, speed) => ({ speed, nx: x * 0.8, ny: -0.1, vx: 0, vy: -4 })
const any = (r) => r() * 2 - 1
export const plans = {
  // No idea at all: any shot, anywhere.
  random: (y, r) => (y > 1.7 && r() < 0.4 ? hit(any(r), 8 + 10 * r()) : [flat, lob, tap][Math.floor(r() * 3)](any(r))),
  // Smashes only the first high ball, to a line, then waits for the next rally.
  once: (y, r, m) => (y > 1.7 && !m.n ? hit(r() < 0.5 ? -1 : 1, 18) : lob(any(r))),
  // Smash after smash, medium speed, near the middle.
  medium: (y, r) => (y > 1.7 ? hit(any(r) * 0.35, 12) : lob(any(r) * 0.6)),
  // Smash after smash, hard, to the lines.
  attack: (y, r) => (y > 1.7 ? hit(r() < 0.5 ? -1 : 1, 18) : lob(any(r))),
  // Corner to corner, short and deep, and a smash every third ball.
  corners: (y, r, m) => {
    m.side = -(m.side || 1)
    m.turn = (m.turn || 0) + 1
    return y > 1.7 && m.turn % 3 === 0 ? hit(m.side, 17) : m.turn % 2 ? tap(m.side) : lob(m.side, 12)
  },
  // Keeps the ball up and waits.
  safe: (y, r) => lob(any(r) * 0.8, 11),
}
export function play({ Match, defaultSettings }, plan, { seed, level, mode = 0, opponent = 1, settings = {}, slip = 0.06, athletes, fake = 0 }) {
  const luck = lcg(seed + 7)
  const o = { points: 0, won: 0, strokes: [], nth: [], arrive: [], mine: 0, ally: 0, idle: 0, run: 0, time: 0, wait: 0, gas: [], fooled: 0, dropped: 0, reach: 0 }
  let g,
    memo = {},
    live = null,
    since = 0,
    helped = 0
  // Every smash is settled by what comes back: nothing, a fault, a short ball or a good one.
  const settle = (result) => {
    if (live) ((o.nth[live] ??= { won: 0, chance: 0, back: 0 })[result]++, (live = null))
  }
  g = new Match(
    { ...structuredClone(defaultSettings), level, mode, opponent, ...settings },
    (type, i, f) => {
      if (type !== 'impact') return
      if (i === 0 || i === 1) settle(f.net || !(f.guide || f.target.z < 6.7) ? 'won' : f.chance ? 'chance' : 'back')
      if (i === -1 && f.kind === 'smash') live = memo.n = (memo.n || 0) + 1
      if (i === -1) o.mine++
      if (i === 2) {
        o.ally++
        helped++
        o.wait = Math.max(o.wait, since)
        since = 0
      }
    },
    lcg(seed)
  )
  if (athletes) {
    const draw = (a, i) => athletes[a.id].draw(a, g, i, g.clock, 1 / 72, 0, false, true)
    g.pose = () => g.actors.forEach((a, i) => (a.solved ? (a.solved = false) : draw(a, i)))
    g.contactCheck = (a, i) => {
      draw(a, i)
      a.solved = true
      o.reach++
      const ok = athletes[a.id].onStrings()
      if (!ok) o.dropped++
      return ok
    }
  }
  g.start()
  let seen = null
  for (let k = 0; k < 72 * 1500 && g.phase !== 'over'; k++) {
    if (g.phase === 'ready' && !g.auto) g.serve({ speed: 4, nx: 0.1, ny: 0 })
    const f = g.flight,
      hot = g.phase === 'flight'
    if (hot && g.incoming && !g.partnerBall && f.guide && seen !== f && g.t >= f.guide.t) {
      seen = f
      const time = f.guide.t / g.rate
      if (f.kind === 'smash') o.arrive.push(time)
      if (luck() > slip + 0.5 * Math.max(0, 0.42 - time)) g.swing({ off: 0.3, ...plan(g.ball.y, luck, memo) })
    }
    if (hot && fake && !g.incoming && g.plan && g.plan.i !== 2 && !g.flight.judged && g.t < 0.02) {
      // A sold fake, forced, to see what one is worth.
      g.flight.judged = true
      if (luck() < fake) (o.fooled++, sell(g))
    }
    g.tick(1 / 72)
    g.pose?.()
    if (hot) {
      const a = g.actors[2]
      o.time += 1 / 72
      since += 1 / 72
      if (a) o.run += Math.hypot(a.vx, a.vz) / 72
    }
    if (!hot || (g.phase !== 'point' && g.phase !== 'over')) continue
    if (g.winner === 0) settle('won')
    live = null
    o.points++
    o.won += g.winner === 0
    o.strokes.push(g.count)
    o.idle += !helped
    if (g.actors[0].gas !== undefined) o.gas.push(g.actors[0].gas)
    helped = 0
    memo = {}
  }
  return o
}
const sell = (g) => {
  const p = g.plan,
    a = g.actors[p.i]
  a.slip = { at: g.clock, x: a.x + Math.sign(a.x - p.tx || 1) * 1.2, z: a.z }
  if (a.poise === undefined) return
  a.poise = Math.max(0, a.poise - 0.4)
  p.stretch += 0.25
}
const middle = (a, q = 0.5) => a.sort((x, y) => x - y)[Math.floor(a.length * q)] ?? 0
if (process.argv[1]?.endsWith('duel.mjs')) {
  const args = process.argv.slice(2),
    rig = args.at(-1) === 'rig' && args.pop()
  const [task = 'single', level = '3', matches = '6', folder = '.', only] = args
  const game = await import(new URL('tour/game.js', pathToFileURL(resolve(folder) + '/')))
  let athletes
  if (rig) {
    const { actor } = await import('../tour/actors.js'),
      { skeleton } = await import('./fixture.mjs')
    athletes = await Promise.all([0, 1, 2].map(async (i) => actor(await skeleton(i), i)))
  }
  for (const [name, plan] of Object.entries(plans)) {
    if (only && !only.split(',').includes(name)) continue
    const all = []
    for (let i = 0; i < +matches; i++)
      all.push(play(game, plan, { seed: 100 + i * 37, level: +level, mode: task === 'doubles' ? 1 : 0, opponent: 1 + (i % 3), fake: +(process.env.FAKE || 0), athletes }))
    const sum = (f) => all.reduce((n, o) => n + f(o), 0),
      flat = (k) => all.flatMap((o) => o[k]),
      points = sum((o) => o.points),
      pc = (a, b) => String(b ? Math.round((100 * a) / b) : 0).padStart(2) + '%'
    const strokes = flat('strokes')
    let line = `${name.padEnd(8)}won ${pc(sum((o) => o.won), points)} of ${points}  rally ${middle(strokes)} (90% ${middle(strokes, 0.9)})  their smash ${middle(flat('arrive')).toFixed(2)} s  gas left ${middle(flat('gas')).toFixed(2)}`
    if (rig) line += `  off the strings ${pc(sum((o) => o.dropped), sum((o) => o.reach))}`
    if (task === 'doubles')
      line += `  partner plays ${pc(sum((o) => o.ally), sum((o) => o.ally + o.mine))}, idle in ${pc(sum((o) => o.idle), points)} of rallies, runs ${(sum((o) => o.run) / sum((o) => o.time)).toFixed(2)} m/s, longest wait ${Math.max(...all.map((o) => o.wait)).toFixed(0)} s`
    // Result of the first, second, third... smash of a rally: won / short ball / returned well.
    const nth = []
    for (const o of all) o.nth.forEach((v, i) => ((nth[Math.min(i, 6)] ??= { won: 0, chance: 0, back: 0 }), Object.keys(v).forEach((k) => (nth[Math.min(i, 6)][k] += v[k]))))
    const seq = nth.map((v, i) => (v ? `${i}: ${pc(v.won, v.won + v.chance + v.back)}/${pc(v.chance, v.won + v.chance + v.back)} (${v.won + v.chance + v.back})` : '')).filter(Boolean)
    if (seq.length) line += '\n         smash won/short  ' + seq.join('  ')
    console.log(line)
  }
}
