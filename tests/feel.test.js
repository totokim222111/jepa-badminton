import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3 } from 'three'
import { Match, defaultSettings, shot, hitShuttle, feed, base, eyeLevel } from '../tour/game.js'
import { drag, stray, cork, depthLimit } from '../tour/shuttle.js'
import { Swing, pose } from '../tour/control.js'
import { vibration } from '../tour/feel.js'
import { Sound } from '../tour/sound.js'
import { height } from '../src/flight.js'

const defaults = (more) => ({ ...structuredClone(defaultSettings), ...more })
const seeded = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const half = () => 0.5
const hit = (speed, y, more) => {
  const from = { x: 0.2, y, z: 3.9 }
  const o = shot(defaults(), { speed, nx: 0, ny: -0.1, vx: 0, vy: -2, off: 0.2, ...more }, from, half)
  return { o, f: hitShuttle(from, o) }
}

test('drag matches the 6.7 m/s terminal speed of a feather shuttle', () => {
  assert(Math.abs(Math.sqrt(9.81 / drag) - 6.7) < 1e-9)
  const { f } = hit(16, 2.4)
  assert.equal(f.kind, 'smash')
  const net = f.at(f.crossing)
  assert(Math.hypot(net.vx, net.vy, net.vz) < f.speed * 0.5, 'a smash halves its speed by the net')
})

test('a faster swing always gives a faster smash, and high contact unlocks the top speeds', () => {
  let previous = 0
  for (const speed of [5, 8, 11, 14, 18, 23, 28]) {
    const { f } = hit(speed, 2.45)
    assert(f.speed > previous * 1.05, speed + ' m/s swing')
    previous = f.speed
  }
  assert(hit(18, 2.2).f.speed > hit(5, 2.2).f.speed * 1.7)
  assert(hit(28, 2.5).f.speed * 3.6 > 340)
  assert(hit(28, 2.1).f.speed < hit(28, 2.5).f.speed)
})

test('every clean player shot clears the tape and lands inside the baseline', () => {
  const random = seeded(9)
  for (let i = 0; i < 700; i++) {
    const from = { x: random() * 2 - 1, y: 0.4 + random() * 2.3, z: 2.6 + random() * 2 }
    const stroke = {
      speed: 0.6 + random() * 38,
      nx: random() * 1.4 - 0.7,
      ny: random() * 1.2 - 0.4,
      vx: random() * 8 - 4,
      vy: random() * 14 - 8,
      off: random() * 0.7,
    }
    const o = shot(defaults(), stroke, from, random)
    const f = hitShuttle(from, o),
      label = JSON.stringify({ from, stroke, kind: o.kind, target: f.target })
    assert(!f.net && f.ny > height(0) + 0.03, label)
    assert(f.target.z < 0 && f.target.z > -6.7, label)
    assert(Math.abs(f.target.x) < 2.65, label)
    assert(o.loft || f.target.z >= -depthLimit - 0.02, label)
    assert(Number.isFinite(f.speed) && f.speed < 125, label)
    const end = f.frames.at(-1)
    assert(Math.abs(end.y - cork) < 1e-6 && end.x === f.target.x && end.z === f.target.z)
    for (let j = 1; j < f.frames.length; j++) assert(f.frames[j].t > f.frames[j - 1].t, label)
  }
})

test('AI shots meet the player at the requested height at every pace', () => {
  for (const power of [0.3, 0.6, 0.99])
    for (const [kind, y] of [
      ['smash', 1.05],
      ['drive', 1.38],
      ['clear', 2],
      ['drop', 1.13],
      ['lift', 2.1],
      ['serve', 1.46],
    ])
      for (const x of [-0.8, 0.1, 0.8]) {
        const f = feed({ x: 0.7, y: kind === 'smash' ? 2.2 : 1.4, z: -3.7 }, x, y, kind, power)
        assert(!f.net && f.guide, kind)
        assert(Math.abs(f.guide.y - y) < 0.03, kind + ' ' + f.guide.y)
        assert(Math.abs(f.guide.x - x) < 0.02 && Math.abs(f.target.x) < 2.59 && f.target.z < 6.7)
      }
})

// Turn the racket about a fixed wrist through the shuttle at a chosen speed.
function strikeAt(speed, late, offset) {
  const g = new Match(defaults({ level: 2 }), () => {}, half),
    s = new Swing(),
    grip = pose(),
    prev = new Vector3()
  g.start()
  g.launch(feed({ x: 0, y: 2, z: -3.6 }, 0.1, 1.9, 'clear', 0.6), 0)
  const target = g.flight.guide
  let used = false
  for (let i = 0; i < 400 && g.phase === 'flight'; i++) {
    let real = 1 / 72
    if (!used && (target.t - g.t) / g.rate < 0.028) {
      used = true
      real = late
    }
    prev.copy(g.ball)
    const flight = g.flight
    g.tick(Math.min(real, 0.05))
    const angle = Math.max(-1.9, Math.min(1.6, ((g.t - target.t) / g.rate + offset) * speed))
    grip.q.setFromEuler(new Euler(-angle, 0, 0))
    grip.p.set(0, 1 - 0.456, 0).applyQuaternion(grip.q)
    grip.p.x += target.x
    grip.p.y += target.y - 1
    grip.p.z += target.z
    s.sync(grip, g.s, real)
    if (flight === g.flight && g.phase === 'flight' && s.sweep(g, prev, Math.min(real, 0.05)))
      return { g, prev: prev.clone() }
  }
  return null
}
test('a well timed swing is never lost to one late frame', () => {
  for (const late of [1 / 72, 0.028, 0.042])
    for (const speed of [4, 12, 20, 30])
      for (const offset of [-0.02, -0.01, 0, 0.01, 0.02])
        assert(strikeAt(speed, late, offset), [late, speed, offset].join())
})
test('a tracking jump is not a swing', () => {
  const s = new Swing(),
    grip = pose()
  s.sync(grip, defaults(), 1 / 72)
  s.sync(grip, defaults(), 1 / 72)
  grip.p.set(1.6, 0.4, 0)
  s.sync(grip, defaults(), 1 / 72)
  assert.equal(s.velocity.length() + s.peak, 0)
})
test('the outgoing flight starts on the strings and uses the rest of the frame', () => {
  const { g, prev } = strikeAt(20, 0.042, 0)
  const start = g.flight.at(0)
  assert(start.y <= prev.y + 1e-6 && start.z >= prev.z - 1e-6)
  assert(g.t > 0 && g.ball.z < start.z)
})

test('rivals make unforced and forced errors, fewer at higher skill', () => {
  const run = (level, speed) => {
    const random = seeded(31)
    let faults = 0,
      chances = 0,
      shots = 0
    const g = new Match(
      defaults({ level, goal: 21 }),
      (type, i, f) => {
        if (type !== 'impact' || i !== 0 || f.kind === 'serve') return
        shots++
        if (f.net || !f.guide) faults++
        if (f.chance) chances++
      },
      random
    )
    g.start()
    for (let i = 0; i < 72 * 500; i++) {
      if (g.phase === 'over') g.start()
      if (g.phase === 'ready' && !g.auto) g.serve()
      if (g.phase === 'flight' && g.incoming && g.ball.z > base - 0.74)
        g.swing({ speed, nx: random() - 0.5, ny: g.ball.y > 1.7 ? -0.1 : 0.05, vx: 0, vy: -1, off: 0.3 })
      g.tick(1 / 72)
    }
    return { faults: faults / shots, chances: chances / shots }
  }
  const rookie = run(1, 6),
    master = run(3, 6),
    pressed = run(3, 20)
  assert(rookie.faults > master.faults, JSON.stringify({ rookie, master }))
  assert(pressed.faults + pressed.chances > 1.5 * (master.faults + master.chances), JSON.stringify(pressed))
  assert(pressed.chances > 0.04 && rookie.faults < 0.4)
})
test('a stray shot is a real fault: tape, baseline or sideline', () => {
  const random = seeded(5),
    seen = new Set()
  for (let i = 0; i < 300; i++) {
    const from = { x: random() * 3 - 1.5, y: 0.7 + random() * 1.6, z: -0.9 - random() * 4.4 }
    const f = stray(from, 'drive', 2.59, random)
    const fault = f.net ? 'net' : f.target.z > 6.7 ? 'long' : Math.abs(f.target.x) > 2.59 ? 'wide' : ''
    assert(fault, JSON.stringify({ from, target: f.target }))
    assert.equal(f.guide, undefined)
    seen.add(fault)
  }
  assert.equal(seen.size, 3)
})

test('the reply is solved before the frame on which the racket meets the shuttle', () => {
  const g = new Match(defaults({ level: 3 }), () => {}, half)
  g.start()
  g.serve({ speed: 6 })
  while (!g.plan.reply) g.tick(1 / 72)
  assert((g.plan.p.t - g.t) / g.rate > 0.1 && g.plan.reply.frames.length > 20)
  const { reply, p } = g.plan
  while (g.count === 1 && g.phase === 'flight') g.tick(1 / 72)
  assert(g.flight === reply || g.flight.chance || g.flight.net || !g.flight.guide)
  assert.equal(g.flight.frames[0].x, p.x)
})

test('a dead shuttle falls off the tape or comes to rest on the floor', () => {
  for (const net of [true, false]) {
    const g = new Match(defaults(), () => {}, half)
    g.start()
    const from = { x: 0.2, y: 1.6, z: -3.5 }
    let f = feed(from, 0.2, 1.2, 'drive', 0.5)
    if (net) while (!(f = stray(from, 'drive', 2.59, Math.random)).net);
    g.launch(f, 0)
    while (g.phase === 'flight') g.tick(1 / 72)
    assert.equal(g.message, net ? 'netFault' : 'in')
    for (let i = 0; i < 90; i++) g.tick(1 / 72)
    assert.equal(g.phase, 'point')
    assert(g.ball.y < 0.06, 'still at ' + g.ball.y)
    assert(Math.hypot(g.ball.vx, g.ball.vz) < 0.4)
    if (net) assert(Math.abs(g.ball.z) < 0.45)
  }
})

test('contact feedback is sent before the flight, and tells clean from off-centre', () => {
  const log = [],
    g = new Match(defaults(), (type, i, o) => log.push([type, i, o]), half)
  g.start()
  g.launch(feed({ x: 0, y: 1.7, z: -4 }, 0, 2, 'clear', 0.5), 0)
  g.t = g.flight.guide.t
  g.ball = g.flight.guide
  log.length = 0
  assert(g.swing({ speed: 16, nx: 0, ny: -0.1, vx: 0, vy: -4, off: 0.1 }))
  assert.deepEqual(log.slice(0, 2).map((e) => e.slice(0, 2)), [
    ['contact', -1],
    ['impact', -1],
  ])
  assert.equal(g.grade, 2)
  const clean = vibration(log[0][2]),
    edge = vibration({ ...log[0][2], grade: 0 }),
    soft = vibration({ kind: 'drop', power: 0.15, grade: 1 })
  assert(clean[0][0] > 0.9 && clean[0][0] <= 1)
  assert(edge[0][0] < clean[0][0] * 0.7 && edge[1][1] > clean[1][1])
  assert(soft[0][0] < 0.6)
})
test('hit sounds start synchronously inside the contact frame', () => {
  const sound = new Sound(defaults())
  let started = 0
  sound.ctx = {
    createGain: () => ({ gain: {}, connect: (x) => x }),
    createStereoPanner: () => ({ pan: {}, connect: (x) => x }),
    createBufferSource: () => ({ playbackRate: {}, connect() {}, start: () => started++ }),
  }
  sound.decoded.set('/src/audio/court.wav', {})
  sound.body = sound.crack = {}
  sound.strike('smash', 0.9, 2, 1, { x: 1, z: 2 })
  assert.equal(started, 3)
  sound.s.sound = 0
  sound.strike('smash', 0.9, 2, 1, { x: 1, z: 2 })
  assert.equal(started, 3)
})

test('seated players receive reachable feeds and can still smash them', () => {
  for (const eye of [1.12, eyeLevel, 1.9]) {
    const g = new Match(defaults({ mode: 2, drill: 1, level: 2 }), () => {}, half)
    g.eye = eye
    g.start()
    while (g.phase === 'ready') g.tick(1 / 72)
    const { guide } = g.flight
    assert(guide.y > eye * 1.2 && guide.y < eye * 1.4, eye + ' -> ' + guide.y)
    g.t = guide.t
    g.ball = guide
    assert(g.swing({ speed: 9, nx: 0, ny: -0.1, vx: 0, vy: -3, off: 0.1 }))
    assert.equal(g.flight.kind, 'smash')
    assert(!g.flight.net)
  }
})
test('pace slows the incoming shuttle, not your own shot', () => {
  const g = new Match(defaults({ pace: 1 }), () => {}, half)
  g.start()
  g.launch(feed({ x: 0, y: 1.7, z: -4 }, 0, 1.3, 'drive', 0.5), 0)
  assert.equal(g.rate, 0.88)
  g.t = g.flight.guide.t
  g.ball = g.flight.guide
  g.swing({ speed: 8, nx: 0, ny: 0, vx: 0, vy: 0, off: 0.1 })
  assert.equal(g.rate, 1)
})
