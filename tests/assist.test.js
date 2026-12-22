import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, defaultSettings, shot, hitShuttle, help } from '../tour/game.js'
import { trial } from '../tools/assist.mjs'

const defaults = (more) => ({ ...structuredClone(defaultSettings), ...more })
const seeded = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const half = () => 0.5
const out = (f) => Math.abs(f.target.x) > 2.59 || f.target.z < -6.7
// The strings face `pitch` degrees up and the racket moves along them.
const play = (skill, y, speed, pitch) => {
  const a = (pitch * Math.PI) / 180,
    from = { x: 0.2, y, z: 3.9 }
  const o = shot(defaults(), { speed, nx: 0, ny: Math.sin(a), vx: 0, vy: speed * Math.sin(a), off: 0.1 }, from, half)
  return hitShuttle(from, o, { x: 0, y: Math.sin(a) * speed, z: -Math.cos(a) * speed }, help(skill))
}

test('new players start at one step, real time, no contact guide and skill 0.5', () => {
  const { space, pace, guide, skill } = defaultSettings
  assert.deepEqual({ space, pace, guide, skill }, { space: 1, pace: 2, guide: 0, skill: 0.5 })
})
test('help shrinks smoothly with skill, from 9.2 cm to 1.5 cm around the frame', () => {
  assert(Math.abs(help(0).room - 0.092) < 1e-9 && Math.abs(help(1).room - 0.015) < 1e-9)
  for (const key of ['room', 'turn', 'pace'])
    for (let s = 0.1; s <= 1.001; s += 0.1) assert(help(s)[key] < help(s - 0.1)[key], key + ' at ' + s)
})
test('an open face sails out and a closed face finds the net, but only without help', () => {
  const open = [0, 0.5, 1].map((s) => play(s, 2.2, 20, 28)),
    closed = [0, 0.5, 1].map((s) => play(s, 1.0, 10, -14))
  assert(!open[0].net && !out(open[0]) && !closed[0].net && !out(closed[0]))
  assert(out(open[2]) && !open[2].net, 'open face lands at ' + open[2].target.z)
  assert(closed[2].net, 'closed face clears the net')
})
test('a good swing works at every skill, a rough one stops working', () => {
  const rate = (skill, hand) => {
    const o = trial(skill, hand, 260)
    return o.in / (o.in + o.net + o.out + o.miss)
  }
  assert(rate(0, 'rough') > 0.9)
  assert(rate(0.5, 'careful') > 0.95 && rate(1, 'careful') > 0.85)
  assert(rate(0.5, 'rough') < rate(0, 'rough') - 0.1)
  assert(rate(1, 'rough') < rate(0.5, 'rough') - 0.15)
})
test('a gentle swing is not a smash', () => {
  const from = { x: 0.2, y: 2.45, z: 3.9 },
    hit = (speed) => {
      const o = shot(defaults(), { speed, nx: 0, ny: -0.1, vx: 0, vy: -0.45 * speed, off: 0.1 }, from, half)
      return { kind: o.kind, kmh: hitShuttle(from, o).speed * 3.6 }
    }
  assert.notEqual(hit(5).kind, 'smash')
  assert(hit(5).kmh < 95)
  assert(hit(8).kind === 'smash' && hit(8).kmh < 140)
  assert(hit(28).kmh > 340)
})
test('each coverage setting asks for clearly more ground, up to two or three steps', () => {
  const reach = [0, 1, 2].map((space) => {
    const g = new Match(defaults({ level: 0, skill: 0.5, space }), () => {}, seeded(5)),
      random = seeded(8),
      x = []
    g.start()
    for (let i = 0; i < 500; i++) {
      const f = g.compose(0, { x: (random() - 0.5) * 3, y: 1 + 1.4 * random(), z: -2 - 3.5 * random() })
      if (f.guide && !f.net) x.push(f.guide.x)
    }
    assert(x.filter((v) => v < 0).length > x.length * 0.3 && x.filter((v) => v > 0).length > x.length * 0.3)
    const far = x.map(Math.abs).sort((a, b) => a - b)
    return { mid: far[far.length >> 1], far: far[Math.floor(far.length * 0.9)] }
  })
  assert(reach[1].far > reach[0].far * 1.4)
  assert(reach[2].mid > reach[1].mid * 2.5 && reach[2].far > 1.2 && reach[2].far < 1.9)
})
