import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, defaultSettings, shot, hitShuttle, feed } from '../tour/game.js'
import { play, plans } from '../tools/duel.mjs'
import * as game from '../tour/game.js'

const defaults = (more) => ({ ...structuredClone(defaultSettings), ...more })
const seeded = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const from = { x: 0.2, y: 2.35, z: 3.8 }
// One shot at a rival in a known state. Did it break them?
function trouble(level, state, { speed = 18, n = 160, fooled } = {}) {
  const random = seeded(17)
  let broken = 0
  for (let i = 0; i < n; i++) {
    const g = new Match(defaults({ level, opponent: 1 }), () => {}, random)
    g.start()
    const a = Object.assign(g.actors[0], state)
    const o = shot(g.s, { speed, nx: random() * 1.4 - 0.7, ny: -0.1, vx: 0, vy: -3, off: 0.2 }, from, random)
    const f = hitShuttle(from, o)
    if (fooled) a.read = { x: -Math.sign(f.target.x) * 1.6, z: f.target.z, sure: 0.8 }
    g.launch(f, -1)
    while (g.count === 1 && g.phase === 'flight') g.tick(1 / 72)
    if (g.phase !== 'flight' || g.flight.net || !g.flight.guide || g.flight.chance) broken++
  }
  return broken / n
}
const fresh = { gas: 1, poise: 1 }

test('a fresh master returns a hard smash, a rookie does not', () => {
  const master = trouble(3, fresh),
    club = trouble(2, fresh),
    rookie = trouble(1, fresh)
  assert(master < 0.2, 'master ' + master)
  assert(club > 0.5 && rookie >= club, [club, rookie].join())
})
test('a master breaks on tired legs, on lost balance and on a fake', () => {
  assert(trouble(3, { gas: 0.1, poise: 0.35 }) > 0.65)
  assert(trouble(3, { gas: 1, poise: 0.2 }) > 0.6)
  assert(trouble(3, fresh, { fooled: true }) > 0.6)
})
test('smash after smash wears a master down, and hard ones faster than soft ones', () => {
  const after = (speed) => {
    const g = new Match(defaults({ level: 3, opponent: 1 }), () => {}, () => 0.999)
    g.start()
    const a = g.actors[0],
      marks = []
    for (let i = 0; i < 5; i++) {
      const o = shot(g.s, { speed, nx: i % 2 ? 0.4 : -0.4, ny: -0.1, vx: 0, vy: -3, off: 0.2 }, from, () => 0.5)
      g.launch(hitShuttle(from, o), -1)
      while (!g.incoming && g.phase === 'flight') g.tick(1 / 72)
      assert.equal(g.phase, 'flight', 'smash ' + i)
      marks.push(a.poise * a.gas)
      while (g.t < g.flight.guide.t) g.tick(1 / 72)
    }
    for (let i = 1; i < 5; i++) assert(marks[i] <= marks[i - 1], marks.join())
    return { left: marks[4], a, g }
  }
  const hard = after(18),
    soft = after(9)
  assert(hard.left < soft.left && hard.left < 0.5, [hard.left, soft.left].join())
  // Balance is back for the next rally. The legs only partly.
  const { gas } = hard.a
  hard.g.ready()
  assert.equal(hard.a.poise, 1)
  assert(hard.a.gas > gas && hard.a.gas < 1)
})
test('balance comes back between shots, more slowly on tired legs', () => {
  const regain = (gas) => {
    const g = new Match(defaults({ level: 3 }), () => {}, () => 0.5)
    g.start()
    Object.assign(g.actors[0], { gas, poise: 0.2 })
    for (let i = 0; i < 72; i++) g.tick(1 / 72)
    return g.actors[0].poise - 0.2
  }
  assert(regain(1) > 1.8 * regain(0.1) && regain(0.1) > 0)
})
test('a drop out of a smash swing is a fake as well', () => {
  const g = new Match(defaults({ level: 3, opponent: 1 }), () => {}, () => 0.5)
  g.start()
  g.actors[0].read = { x: 0.3, z: -5.3, sure: 0.8 }
  g.launch(hitShuttle(from, shot(g.s, { speed: 1.8, nx: 0, ny: 0.1, vx: 0, vy: 0, off: 0.1 }, from, () => 0.5)), -1)
  assert.equal(g.flight.kind, 'drop')
  assert.equal(g.tell, 'fooled')
  assert(g.actors[0].poise < 0.5 && g.plan.delay > 0.3)
})
test('smashes are as fast as real ones and arrive as soon', () => {
  const fast = (level, opponent) => {
    const g = new Match(defaults({ level, opponent, mode: 2, drill: 3 }), () => {}, () => 0.5)
    g.start()
    return feed({ x: 0.4, y: 2.25, z: -4 }, 0, 0.9, 'smash', Math.min(1, (0.28 + 0.68 * g.skill) * [1, 1.13, 0.9][opponent - 1]))
  }
  const kmh = (f) => f.speed * 3.6
  assert(kmh(fast(1, 1)) > 150 && kmh(fast(1, 1)) < 215, 'rookie ' + kmh(fast(1, 1)))
  assert(kmh(fast(3, 1)) > 270 && kmh(fast(3, 1)) < 380, 'master ' + kmh(fast(3, 1)))
  assert(fast(3, 1).guide.t < 0.4 && fast(1, 1).guide.t > 0.4)
})
test('doubles: one behind the other on the attack, side by side on defence', () => {
  const g = new Match(defaults({ mode: 1, level: 2, opponent: 1, partner: 2 }), () => {}, () => 0.5)
  g.start()
  const [a, b, mate] = g.actors
  const hit = (stroke) => g.launch(hitShuttle(from, shot(g.s, { nx: 0.2, vx: 0, off: 0.1, ...stroke }, from, () => 0.5)), -1)
  hit({ speed: 14, ny: -0.1, vy: -3 })
  assert(g.front && mate.hz < 2 && Math.abs(mate.hx) < 1.1)
  hit({ speed: 11, ny: 0.4, vy: 1 })
  assert(!g.front && mate.hz > 3 && mate.hx < -1.4)
  // We lifted, so the one who takes it goes back and the other to the net.
  assert(Math.max(a.hz, b.hz) > -2.5)
  g.launch(feed({ x: a.x, y: 2.2, z: a.z }, 0, 0.9, 'smash', 0.6), 0)
  assert(a.hz < -4 && b.hz > -2.5)
  g.launch(feed({ x: a.x, y: 1, z: a.z }, 0, 2.1, 'lift', 0.6), 0)
  assert(Math.abs(a.hz - b.hz) < 0.01 && a.hx * b.hx < 0)
})
test('the partner takes nearly half of the shots and is never idle for long', () => {
  for (const level of [2, 3]) {
    const all = [1, 2, 3].map((opponent) => play(game, plans.random, { seed: 40 + opponent, level, mode: 1, opponent, settings: { goal: 15 } })),
      sum = (k) => all.reduce((n, o) => n + o[k], 0),
      share = sum('ally') / (sum('ally') + sum('mine'))
    assert(share > 0.36 && share < 0.56, 'share ' + share)
    assert(sum('run') / sum('time') > 0.4, 'runs ' + sum('run') / sum('time'))
    assert(sum('idle') / sum('points') < 0.3)
  }
})
test('serves go to you and to your partner by the score, and a shot let through is yours', () => {
  const g = new Match(defaults({ mode: 1, level: 2 }), () => {}, () => 0.5)
  g.start()
  for (const [score, mate] of [[0, false], [1, true], [2, false]]) {
    g.score[1] = score
    g.server = 1
    g.ready()
    while (g.phase === 'ready') g.tick(1 / 72)
    assert.equal(g.partnerBall, mate, 'score ' + score)
    assert.equal(g.flight.guide.x * g.sign < -0.9, mate)
  }
  g.launch(feed({ x: 0, y: 1.6, z: -4 }, -1.2, 1.4, 'drive', 0.5, 2.1), 0)
  assert(g.partnerBall)
  g.contactCheck = () => false
  while (g.plan) g.tick(1 / 72)
  assert(!g.partnerBall && g.incoming)
})
