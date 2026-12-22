import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, defaultSettings, base, feed } from '../tour/game.js'
import { Habit, Reader } from '../tour/reader.js'
import { StrokeJEPA, BodyJEPA, sample, CHANNELS, HISTORY } from '../tour/stroke-model.js'
import vector from './vector.json' with { type: 'json' }

const near = (a, b, e = 2e-3) => assert(Math.abs(a - b) < e, a + ' vs ' + b)
const defaults = (o) => ({ ...structuredClone(defaultSettings), level: 2, opponent: 1, ...o })
const lcg = (s) => () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
const person = (o = {}) => ({
  head: { x: 0.24, y: 1.6, z: base - 0.6 },
  normal: { x: 0, y: 0, z: -1 },
  look: { x: 0, y: 0, z: -1 },
  at: { x: 0, y: 1.62, z: base },
  free: { x: -0.25, y: 1.1, z: base - 0.2 },
  ...o,
})
// A match with the shuttle on its way to the player.
function incoming(o, random = lcg(5)) {
  const g = new Match(defaults(o), () => {}, random)
  g.start()
  g.launch(feed({ x: 0, y: 1.6, z: -4 }, 0.2, 1.4, 'clear', 0.5), 0)
  return g
}

test('both reading models reproduce held-out PyTorch outputs', () => {
  const ring = Float32Array.from(vector.ring)
  assert.equal(ring.length, CHANNELS * HISTORY)
  const s = new StrokeJEPA().infer(ring)
  near(s.x, vector.stroke[0])
  near(s.depth, vector.stroke[2])
  near(s.pace, vector.stroke[3])
  const [x, y, wait] = vector.contact
  const b = new BodyJEPA().infer(ring, { x, y, wait }, 1)
  vector.latent.forEach((v, i) => near(b.latent[i], v))
  vector.body.forEach((v, i) => near(b.out[i], v))
})

test('a left-hander is read as the mirror image of a right-hander', () => {
  const flip = (v) => ({ ...v, x: -v.x })
  const p = person({ look: { x: 0.3, y: 0.1, z: -0.95 }, normal: { x: 0.2, y: 0, z: -0.98 } }),
    m = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, flip(v)])),
    ball = { x: 0.4, y: 1.8, z: 2 }
  const a = sample(new Float32Array(CHANNELS), p, ball, base, 1.62, 1),
    b = sample(new Float32Array(CHANNELS), m, flip(ball), base, 1.62, -1)
  assert.deepEqual([...a].map((v) => v + 0), [...b].map((v) => v + 0))
})

test('a rival learns one player’s tell, keeps it, and stays stable for hundreds of shots', () => {
  const random = lcg(9),
    prior = [0, 0, 0]
  let h = new Habit()
  const shot = (sign) => {
    const latent = Float32Array.from({ length: 16 }, () => random() * 2 - 1),
      y = [clampy(latent[3] * sign * 0.8), 0, 0]
    h.score(h.guess(latent, prior)[0], y[0])
    h.learn(latent, prior, y)
  }
  const clampy = (v) => Math.max(-1, Math.min(1, v))
  assert.equal(h.trust, 0)
  for (let i = 0; i < 120; i++) shot(1)
  assert(h.trust > 0.6, 'trust ' + h.trust)
  const kept = new Habit(JSON.parse(JSON.stringify(h.save())))
  near(kept.trust, h.trust, 1e-4)
  near(kept.w[3 * 3], h.w[3 * 3], 1e-3)
  // The player changes the habit. The rival is wrong at first, then adapts.
  for (let i = 0; i < 12; i++) shot(-1)
  assert(h.trust < 0.3, 'after a change ' + h.trust)
  for (let i = 0; i < 700; i++) shot(-1)
  assert(h.trust > 0.6 && h.w.every(Number.isFinite), 'relearned ' + h.trust)
  for (const bad of [null, {}, { ...h.save(), v: -1 }, { ...h.save(), a: [1] }, { ...h.save(), b: h.save().b.map(() => null) }])
    assert.equal(new Habit(bad).n, 0)
})

test('a player with no tell is never trusted much', () => {
  const random = lcg(21),
    h = new Habit()
  let worst = 0
  for (let i = 0; i < 300; i++) {
    const latent = Float32Array.from({ length: 16 }, () => random() * 2 - 1),
      y = [random() * 1.6 - 0.8, 0, 0]
    h.score(h.guess(latent, [0, 0, 0])[0], y[0])
    h.learn(latent, [0, 0, 0], y)
    if (i > 30) worst = Math.max(worst, h.trust)
  }
  assert(worst < 0.3, String(worst))
})

test('a rival moves on a confident guess and is caught out when it was a fake', () => {
  const play = (guess, nx) => {
    const g = incoming({}, () => 0.5)
    g.body = person()
    const a = g.actors[0]
    g.look = () => {
      a.read = { x: guess, z: -4.8, sure: 0.95 }
    }
    while (g.ball.z < base - 0.75) g.tick(1 / 72)
    const moved = a.x
    assert(g.swing({ speed: 9, nx, ny: 0.35, vx: 0, vy: 0, off: 0 }))
    return { g, a, moved, delay: g.plan.delay }
  }
  const read = play(1.6, 0.64),
    fake = play(-1.6, 0.64)
  assert(read.moved > 0.35 && fake.moved < -0.35)
  assert.equal(read.g.tell, 'known')
  assert.equal(fake.g.tell, 'fooled')
  assert(fake.delay > read.delay + 0.1, fake.delay + ' vs ' + read.delay)
  // Still drifting the wrong way while the shuttle goes past.
  const x = fake.a.x
  fake.g.look = () => {}
  for (let i = 0; i < 4; i++) fake.g.tick(1 / 72)
  assert(fake.a.x < x && fake.a.lean < 0)
})

test('what a guess gains on average is paid back, so the difficulty holds', () => {
  // One player is read nine times in ten, the other only half the time.
  const [easy, hard] = [9, 5].map((share) => {
    const g = incoming({}, () => 0.5)
    g.body = person()
    let sum = 0,
      n = 0
    for (let i = 0; i < 200; i++) {
      const right = i % 10 < share,
        a = g.actors[0]
      g.launch(feed({ x: 0, y: 1.6, z: -4 }, 0.2, 1.4, 'clear', 0.5), 0)
      g.t = g.flight.guide.t
      g.ball = g.flight.at(g.t)
      Object.assign(a, { x: right ? 0.5 : -0.5, z: a.hz, gx: 0, gz: a.hz })
      a.read = { x: right ? 1.5 : -1.5, z: -4.8, sure: 0.9 }
      const usual = 0.25 - 0.175 * g.skill
      assert(g.swing({ speed: 9, nx: 0.6, ny: 0.35, vx: 0, vy: 0, off: 0 }))
      g.clock += 1
      if (i < 100) continue
      const p = g.plan
      sum += (Math.hypot(p.tx, p.tz - a.hz) - Math.hypot(p.tx - a.x, p.tz - a.z)) / p.speed - (p.delay - usual)
      n++
    }
    return { mean: sum / n, debt: g.reader.habits[0].debt }
  })
  // The 15 ms credit is all that is left over in both cases.
  for (const { mean } of [easy, hard]) assert(Math.abs(mean - 0.015) < 0.01, 'mean head start ' + mean.toFixed(3) + ' s')
  assert(easy.debt > 0.04 && hard.debt < -0.02)
})

test('nobody serves at a player who looks away or holds up a hand', () => {
  const wait = (body, limit = 3) => {
    const g = new Match(defaults(), () => {}, lcg(3))
    g.start()
    g.server = 1
    g.ready()
    g.body = body
    let t = 0
    while (g.phase === 'ready' && t < limit) {
      g.tick(1 / 72)
      t += 1 / 72
    }
    return { t, g }
  }
  const free = wait(person()).t
  assert(free < 1.4)
  near(wait(null).t, free, 0.02)
  assert(wait(person({ look: { x: 0.9, y: 0, z: 0.4 } })).g.waiting)
  assert(wait(person({ free: { x: -0.2, y: 1.95, z: base } })).g.waiting)
  // Tracking faults must not stall a match for good.
  assert(wait(person({ look: { x: 0, y: 0, z: 1 } }), 12).t < 10.6)
})

test('a lean to one side opens the other', () => {
  const share = (x, read = 1) => {
    const g = incoming({ read, space: 2 }, lcg(8))
    g.body = person({ at: { x, y: 1.62, z: base } })
    let left = 0
    for (let i = 0; i < 400; i++) left += g.compose(0, { x: 0, y: 1.5, z: -4 }).target.x < 0
    return left / 400
  }
  assert(share(0.35) > 0.7)
  assert(share(-0.35) < 0.3)
  assert(Math.abs(share(0) - share(0.35, 0)) < 0.02)
})

test('reading can be switched off and flat screens show only the racket', () => {
  for (const [read, body, sees] of [[0, person(), false], [1, null, false], [1, person({ look: null, free: null }), true]]) {
    const g = incoming({ read })
    g.body = body
    let read0 = null
    while (g.ball.z < base - 0.8) {
      g.tick(1 / 72)
      read0 ||= g.actors[0].read
    }
    assert.equal(!!read0, sees)
    assert.equal(g.reader.marks.length, 0)
  }
})

test('a bad frame of tracking data does not poison what was learned', () => {
  const r = new Reader()
  for (let i = 0; i < 20; i++) r.see(person(), { x: 0, y: 2, z: 1 }, base, 1.62, 1)
  r.believe([0], 0.5, { x: 0, y: 1.4 }, 0.3, 1.62, 1)
  r.learn([0], { x: NaN, z: -4 }, 30, 1)
  assert(r.habits[0].w.every(Number.isFinite) && Number.isFinite(r.habits[0].trust))
})
