// How fast does a rival learn a player it has never met?
//   node tools/learn.mjs <tells|none|reversed|odd|unseen> [players] [shots]
// Uses the learner that ships in the game, on players outside the training set.
import { makePlayer, playStroke, stage } from './strokes.mjs'
import { Swing } from '../tour/control.js'
import { Reader } from '../tour/reader.js'
import { base } from '../tour/game.js'

const quiet = { gaze: 0, free: 0, lean: 0, prep: 0, open: 0, fake: 0, wild: Array(9).fill(0) }
const kinds = {
  tells: {},
  none: quiet,
  reversed: { reversed: true },
  // Only a dip of the head and a forward reach of the free hand.
  odd: { ...quiet, wild: [0, 0, 0, 0, 1, 0, 0, 0, 1.2] },
  // A quick flick of the free hand, a shape that training never contained.
  unseen: { ...quiet, alien: true },
}
const [kind = 'tells', players = '40', shots = '60'] = process.argv.slice(2)
const cuts = [0, 5, 15, 30, 60, 120, 240, 480].filter((n) => n < +shots).concat(+shots)
const rows = cuts.slice(1).map((end, i) => ({ from: cuts[i], end, miss: 0, plain: 0, trust: 0, n: 0 }))
for (let id = 5000; id < 5000 + +players; id++) {
  const o = kinds[kind],
    p = Object.assign(makePlayer(id, !!o.alien), o)
  if (o.reversed) for (const k of ['gaze', 'free', 'lean', 'prep']) p[k] = -Math.abs(p[k])
  const g = stage(id),
    swing = new Swing(),
    reader = new Reader(),
    h = reader.habits[0]
  for (let n = 0, skipped = 0; n < +shots && skipped < 60; ) {
    reader.reset()
    const out = playStroke(p, g, swing, (body, game, live, contact, wait) => {
      reader.see(body, game.ball, base, game.eye, 1)
      if (live) reader.believe([0], 0.5, contact, wait, game.eye, 1)
    })
    if (!out || !reader.marks.length) {
      skipped++
      continue
    }
    const m = reader.marks.at(-1),
      row = rows.find((r) => n < r.end)
    row.miss += (h.guess(m.latent, m.out)[0] * 2.5 - out.x) ** 2
    row.plain += (h.mean * 2.5 - out.x) ** 2
    row.trust += h.trust
    row.n++
    reader.learn([0], { x: out.x, z: -out.depth }, out.speed, 1)
    n++
  }
}
for (const r of rows)
  console.log(`${kind} shots ${r.from}-${r.end}: explains ${Math.round(100 * (1 - r.miss / r.plain))}% of placement, trust ${(r.trust / r.n).toFixed(2)}`)
