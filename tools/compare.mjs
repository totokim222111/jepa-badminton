// Does a rival act on what the player does? The same game and the same
// synthetic players, with only the way of reading them swapped.
//   node tools/compare.mjs <rule|average|fixed|adapt|meta|jepa> [weights.json] [players] [matches each]
// rule     reacts to the shuttle only
// average  leans towards the mean of the last 16 placements
// fixed    plain supervised network of the same size, never adapts
// adapt    the same network with the game's per-player layer on top
// meta     trained to learn players, without the JEPA loss
// jepa     what the game ships
// Weights come from: python tools/train.py .cache/strokes export --mode direct --seed 1
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const [mode = 'jepa', weights = '-', players = '18', matches = '4'] = process.argv.slice(2)
if (weights !== '-') {
  const url = pathToFileURL(resolve(weights)).href
  registerHooks({ resolve: (name, context, next) => (name.endsWith('stroke-jepa.json') ? { url, format: 'json', importAttributes: { type: 'json' }, shortCircuit: true } : next(name, context)) })
}
const { season, kinds } = await import('./rivals.mjs')
const { Match } = await import('../tour/game.js')
const { Reader, Habit } = await import('../tour/reader.js')
// Tells that point the other way from most people's.
kinds.reversed = { ...kinds.tells, gaze: -1, free: -0.8, lean: -0.7, prep: -0.5 }
if (mode === 'fixed') Habit.prototype.learn = () => {}
if (mode === 'average') {
  Reader.prototype.believe = function (ids, skill, contact, wait, eye, sign) {
    const last = (this.past ??= []),
      mean = last.reduce((a, x) => a + x, 0) / Math.max(1, last.length),
      spread = last.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, last.length)
    // Share of the error that aiming at the mean saves over the centre.
    const sure = last.length < 4 ? 0 : mean ** 2 / (mean ** 2 + spread)
    ids.forEach((id, i) => {
      this.beliefs[i].push({ x: mean * sign, z: -4.8, sure, racket: null })
      if (this.beliefs[i].length > 6) this.beliefs[i].shift()
    })
  }
  Reader.prototype.learn = function (ids, target, speed, sign) {
    ;(this.past ??= []).push(target.x * sign)
    if (this.past.length > 16) this.past.shift()
  }
}
// How far the guess had moved the rival from where they would have stood.
const judge = Match.prototype.judge
Match.prototype.judge = function (f) {
  const p = this.plan,
    a = p && p.i !== 2 && this.actors[p.i]
  this.led = a ? { move: a.x - a.gx, need: f.target.x - a.hx } : null
  judge.call(this, f)
}
const out = { mode, weights }
for (const kind of ['tells', 'reversed', 'fakes']) {
  const cell = { early: [0, 0, 0, 0], late: [0, 0, 0, 0], faked: [0, 0, 0, 0], sold: 0, won: 0, points: 0 }
  for (let i = 0; i < +players; i++) {
    let n = 0
    const o = season(kind, 9300 + i, {
      level: 2, read: mode === 'rule' ? 0 : 1, opponent: 1 + (i % 3), matches: +matches,
      log(g, faked) {
        n++
        if (!g.led || Math.abs(g.led.need) < 0.5) return
        const row = faked ? cell.faked : n <= 10 ? cell.early : n > 60 ? cell.late : null
        if (faked) cell.sold += g.tell === 'fooled'
        if (!row) return
        const toward = g.led.move * Math.sign(g.led.need)
        row[0]++
        row[1] += toward > 0.15
        row[2] += toward < -0.15
        row[3] += toward
      },
    })
    cell.won += o.won
    cell.points += o.points
  }
  const share = ([n, right, wrong, sum]) => ({ n, right: +((100 * right) / n).toFixed(1), wrong: +((100 * wrong) / n).toFixed(1), metres: +(sum / n).toFixed(3) })
  out[kind] = { early: share(cell.early), late: share(cell.late), ...(cell.faked[0] ? { faked: share(cell.faked), sold: +((100 * cell.sold) / cell.faked[0]).toFixed(1) } : {}), won: +((100 * cell.won) / cell.points).toFixed(1), points: cell.points }
}
console.log(JSON.stringify(out))
