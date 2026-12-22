// Does reading the player change single shots without moving the difficulty?
//   node tools/rivals.mjs <level 1-3> [players] [matches each] [tells|none|fakes]
// Synthetic players from strokes.mjs play whole matches through the game.
// Rivals keep what they learned between matches, as they do on a headset.
import { Vector3 as V } from 'three'
import { Match, defaultSettings, base } from '../tour/game.js'
import { Swing } from '../tour/control.js'
import { makePlayer, intend, lcg } from './strokes.mjs'

export const kinds = {
  tells: { gaze: 1, free: 0.8, lean: 0.7, prep: 0.5, fake: 0 },
  none: { gaze: 0, free: 0, lean: 0, prep: 0, open: 0, fake: 0, wild: Array(9).fill(0) },
  fakes: { gaze: 1, free: 0.8, lean: 0.7, prep: 0.5, fake: 0.2 },
}
export function season(kind, seed, { level, read, opponent, matches, goal = 11, log }) {
  const p = Object.assign(makePlayer(seed), kinds[kind], { pace: 1, side: 0, wide: 0.55 }),
    luck = lcg(seed + 91),
    swing = new Swing(),
    out = { won: 0, points: 0, rally: 0, after: {}, trust: 0, fakes: 0, reads: 0, shots: 0, sold: [[0, 0], [0, 0]] }
  let saved
  for (let m = 0; m < matches; m++) {
    const s = { ...structuredClone(defaultSettings), level, read, opponent, goal, pace: 1 }
    const g = new Match(s, () => {}, lcg(seed * 31 + m), saved)
    g.eye = p.eye
    g.start()
    p.body.head = swing.head
    p.body.normal = swing.normal
    g.body = p.body
    swing.valid = false
    let seen = null,
      act = null,
      whiff = false,
      shot = null
    const dt = 1 / 72
    for (let k = 0; k < 72 * 1500 && g.phase !== 'over'; k++) {
      if (g.phase === 'ready' && !g.auto) g.serve({ speed: 4.5, nx: 0.1, ny: 0 })
      const f = g.flight
      if (g.phase === 'flight' && g.incoming && seen !== f) {
        seen = f
        act = intend(p, f, g.rate, { skill: g.skill })
        whiff = luck() < 0.13
      }
      const t = act && g.phase === 'flight' && g.incoming ? g.t / g.rate - act.tc : -2
      if (act && t > -1.6) act.pose(t, g.ball)
      else {
        p.grip.p.set(0.24, p.eye - 0.42, base - 0.38)
        p.grip.q.setFromAxisAngle(new V(1, 0, 0), -0.5)
        Object.assign(p.body.look, { x: 0, y: 0, z: -1 })
      }
      swing.sync(p.grip, s, dt)
      const prev = new V(g.ball.x, g.ball.y, g.ball.z),
        hits = g.hits,
        phase = g.phase
      g.tick(dt)
      if (act && !whiff && t > -0.09 && t < 0.1) swing.sweep(g, prev, dt)
      if (g.hits > hits) {
        shot = g.tell || 'plain'
        const f = (out.sold[act?.faked ? 1 : 0] ??= [0, 0])
        f[0] += g.tell === 'fooled'
        f[1]++
        out.shots++
        log?.(g, !!act?.faked)
        act = null
      } else if (shot && (g.incoming || g.phase === 'point' || g.phase === 'over')) {
        // How did the rival cope with that shot?
        const f = g.flight,
          mine = g.phase !== 'flight',
          bad = mine ? g.winner === 0 : f.net || !f.guide || f.chance
        if (!mine || g.winner === 0) {
          const r = (out.after[shot] ??= [0, 0])
          r[0] += bad ? 1 : 0
          r[1]++
        }
        shot = null
      }
      if (phase === 'flight' && (g.phase === 'point' || g.phase === 'over')) {
        out.won += g.winner === 0
        out.points++
        out.rally += g.count
      }
    }
    saved = g.reader.habits.map((h) => h.save())
    out.fakes += g.fakes
    out.reads += g.reads
    out.trust = g.reader.habits[opponent - 1].trust
  }
  return out
}
if (process.argv[1]?.endsWith('rivals.mjs')) {
  const [level = '2', players = '12', matches = '4', only] = process.argv.slice(2)
  for (const kind of only ? [only] : Object.keys(kinds)) {
    const cells = [0, 1].map((read) => {
      const sum = { won: 0, points: 0, rally: 0, fakes: 0, reads: 0, shots: 0, trust: 0, after: {}, sold: [[0, 0], [0, 0]] }
      for (let i = 0; i < +players; i++) {
        const o = season(kind, 9000 + i, { level: +level, read, opponent: 1 + (i % 3), matches: +matches })
        for (const k of ['won', 'points', 'rally', 'fakes', 'reads', 'shots', 'trust']) sum[k] += o[k]
        o.sold.forEach(([a, b], k) => {
          sum.sold[k][0] += a
          sum.sold[k][1] += b
        })
        for (const [k, [a, b]] of Object.entries(o.after)) {
          const r = (sum.after[k] ??= [0, 0])
          r[0] += a
          r[1] += b
        }
      }
      return sum
    })
    const pc = (a, b) => Math.round((100 * a) / b) + '%'
    const [off, on] = cells
    console.log(
      `level ${level} ${kind.padEnd(5)} points won: off ${pc(off.won, off.points)} on ${pc(on.won, on.points)} (${off.points}/${on.points})  rally ${(off.rally / off.points).toFixed(1)} -> ${(on.rally / on.points).toFixed(1)}  trust ${(on.trust / players).toFixed(2)}  ` +
        `rival in trouble: ` + ['known', 'plain', 'fooled'].map((k) => k + ' ' + (on.after[k] ? pc(...on.after[k]) + ' of ' + on.after[k][1] : '-')).join(', ') +
        `  fooled by honest shots ${pc(...on.sold[0])}` + (on.sold[1][1] ? `, by fakes ${pc(...on.sold[1])}` : '')
    )
  }
}
