import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, Quaternion, Euler } from 'three'
import { Match, choose, defaultSettings, shot, spec, adapt, feed, base, styles } from '../tour/game.js'
import { applyGrip, solveGrip, pose, anchor, transform, Swing, buttonMenu, shape } from '../tour/control.js'
import { makeRacket } from '../src/arms/racket.js'
import { change, layout } from '../tour/menu.js'
import { Sound } from '../tour/sound.js'
import { StrokeJEPA } from '../tour/stroke-model.js'
import vector from './vector.json' with { type: 'json' }
import models from '../docs/models.json' with { type: 'json' }
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const defaults = () => structuredClone(defaultSettings)
const near = (v, w, d = 0.0001) => assert(Math.abs(v - w) < d, v + ' vs ' + w)
test('new sessions start in Korean with the even, flexible 4U strung at 24 lb', () => {
  const s = defaults()
  assert.deepEqual([s.lang, s.balance, s.weight, s.shaft, s.tension], [0, 1, 1, 0, 24])
  for (const lang of [0, 1]) {
    s.lang = lang
    for (const page of ['gear', 'fit', 'setup', 'lobby']) {
      for (const r of layout(s, page, null, true, true).rows)
        if (r.k) assert(r.val !== undefined && !String(r.val).includes('|'))
    }
  }
})
test('all doubles selections use three different final releases and respect pins', () => {
  for (let opponent = 0; opponent < 4; opponent++)
    for (let partner = 0; partner < 4; partner++) {
      if (partner && partner === opponent) continue
      for (const n of [0.02, 0.52, 0.96]) {
        const ids = choose({ mode: 1, opponent, partner }, () => n)
        assert.equal(new Set(ids).size, 3)
        if (opponent) assert.equal(ids[0], opponent - 1)
        if (partner) assert.equal(ids[2], partner - 1)
      }
    }
  assert(styles[1].smash > styles[0].smash && styles[0].smash > styles[2].smash)
  assert(styles[2].reach > styles[0].reach && styles[0].reach > styles[1].reach)
})
test('a rotated, displaced HMD sees the net ahead and stays anchored while walking', () => {
  const rig = new Group(),
    t = { position: { x: 3, y: 1.67, z: -4 }, orientation: null }
  const q = new Quaternion().setFromEuler(new Euler(0, 1.25, 0))
  t.orientation = { x: q.x, y: q.y, z: q.z, w: q.w }
  anchor(rig, t)
  const h = transform(pose(), t, rig)
  near(h.p.x, 0)
  near(h.p.z, base)
  near(h.q.w, 1)
  t.position.x += 0.4
  near(transform(pose(), t, rig).p.distanceTo(h.p), 0.4)
})
test('trigger hold aligns position and attitude; excess movement rejected, left/right independent', () => {
  const s = defaults(),
    r = pose(),
    fixed = pose(),
    o = pose()
  r.p.set(0.3, 1.1, 4)
  r.q.setFromEuler(new Euler(0.55, -0.14, 0.73))
  applyGrip(fixed, r, [14, -12, 61, 25, 7, -16])
  r.p.x += 0.064
  r.q.multiply(new Quaternion().setFromEuler(new Euler(0.1, 0.2, 0.034)))
  s.grip[0] = solveGrip(r, fixed)
  applyGrip(o, r, s.grip[0])
  assert(o.p.distanceTo(fixed.p) < 0.001 && o.q.angleTo(fixed.q) < 0.023)
  r.p.z -= 0.7
  assert.equal(solveGrip(r, fixed), null)
  s.hand = 1
  change(s, 'g:0', -1)
  assert.equal(s.grip[1][0], -1)
  assert.notEqual(s.grip[0][0], -1)
})
test('left button 7, and Y/B alternatives, exclude Touch Pro pressure', () => {
  const gamepad = { buttons: Array.from({ length: 8 }, (_, i) => ({ pressed: i === 7 })) }
  assert(buttonMenu({ gamepad, handedness: 'left' }))
  assert(!buttonMenu({ gamepad, handedness: 'right' }))
  assert(!buttonMenu({ gamepad, handedness: 'left', profiles: ['meta-quest-touch-pro'] }))
  gamepad.buttons[5].pressed = true
  assert(buttonMenu({ gamepad, handedness: 'right' }))
})
test('visual string bed and collision radii agree at both limits', () => {
  const bat = makeRacket(true)
  for (const length of [56, 67.5, 80])
    for (const size of [80, 115, 155]) {
      const s = { ...defaults(), size, length }
      shape(bat, s)
      const gear = spec(s, 3),
        bed = bat.children[2],
        a = bat.children[0].geometry.attributes.position
      near(bed.position.y * 0.001, gear.head)
      near(bed.scale.x * 0.099, gear.rx)
      near(bed.scale.y * 0.128, gear.ry)
      near((a.getY(0) + a.getY(50 * 7)) * 0.0005, gear.head)
    }
})
test('swept racket hits between frames once; no stationary automatic returns', () => {
  const g = new Match(
      defaults(),
      () => {},
      () => 0.5
    ),
    swing = new Swing(),
    grip = pose()
  g.start()
  g.launch(feed({ x: 0, y: 1.7, z: -4 }, 0, 1.25, 'drive', 0.5), 0)
  const b = g.flight.frames.find((q) => q.z > 3.76)
  g.t = b.t
  g.ball = b
  grip.p.set(b.x, b.y - 0.456, b.z + 0.21)
  swing.sync(grip, g.s, 0.02)
  assert(!swing.sweep(g, b, 0.02))
  grip.p.z -= 0.41
  swing.sync(grip, g.s, 0.02)
  assert(swing.sweep(g, b, 0.02))
  assert.equal(g.hits, 1)
  assert(!swing.sweep(g, b, 0.02))
  assert.equal(g.hits, 1)
})
test('equipment changes impulse, recovery, precision and edge tolerance', () => {
  const s = defaults(),
    stroke = { speed: 6, ny: 0, nx: 0, vx: 0, vy: -2, off: 0.71 }
  const output = (opt) => shot({ ...s, ...opt }, stroke, { y: 2 }, () => 0.6)
  assert.equal(output({}).kind, 'smash')
  assert(output({ balance: 0 }).power > output({ balance: 2 }).power)
  assert(output({ weight: 0 }).gear.recovery > output({ weight: 2 }).gear.recovery)
  assert(output({ shaft: 1 }).power > output({ shaft: 0 }).power)
  assert(output({ tension: 30 }).edge > output({ tension: 22 }).edge)
  stroke.speed = 16
  // The extra weight shows as launch speed. The flight decides the depth.
  assert(output({ balance: 0 }).launch > output({ balance: 2 }).launch * 1.1)
  const returnError = (balance) => Math.abs(shot({ ...s, balance }, stroke, { y: 1.2 }, () => 0.9).target.x)
  assert(returnError(2) < returnError(0))
})
test('JEPA inference matches held-out PyTorch vector and moves the first step', () => {
  const j = new StrokeJEPA().infer(vector.trace)
  near(j.x, vector.out[0])
  near(j.depth, vector.out[2])
  near(j.tempo, vector.out[3])
  const g = new Match({ ...defaults(), level: 3 })
  g.start()
  g.incoming = true
  g.phase = 'flight'
  for (let i = 0; i < 54; i += 9) {
    const [x, y, z, u, v, w, bx, by, bz] = vector.trace.slice(i, i + 9)
    g.ball = { x: bx, y: by, z: bz + base }
    g.observe({ x, y, z: z + base }, { x: u, y: v, z: w })
  }
  assert(g.forecast)
  g.move(0.016)
  assert(g.actors[0].x * j.x > 0)
  assert(adapt(0.6, false, 1) < 0.6 && adapt(0.6, true, 8) > 0.6)
})
test('partner calls once and exclusively returns a wide feed; singles never use that call', () => {
  for (const mode of [0, 1]) {
    const lines = [],
      g = new Match(
        { ...defaults(), mode },
        (...args) => lines.push(args),
        () => 0.6
      )
    g.start()
    g.launch(feed({ x: 0, y: 1.6, z: -4 }, -1.6, 1.3, 'drive', 0.5, 2.69), 0)
    assert.equal(g.partnerBall, !!mode)
    if (mode) assert(!g.swing({ speed: 2 }))
    for (let i = 0; i < 160 && g.incoming && g.phase === 'flight'; i++) g.tick(1 / 72)
    assert.equal(lines.filter((x) => x[2] === 'mine').length, mode)
    if (mode) assert(!g.incoming)
  }
})
test('win by two, rematch and training re-feed', () => {
  const g = new Match({ ...defaults(), goal: 5 })
  g.start()
  g.score = [4, 4]
  g.finish(0, 'in')
  assert.equal(g.phase, 'point')
  g.finish(0, 'in')
  assert.equal(g.phase, 'over')
  g.start()
  assert.deepEqual(g.score, [0, 0])
  g.s.mode = 2
  g.start()
  for (let i = 0; i < 550; i++) g.tick(1 / 72)
  assert(g.score[1] >= 1)
  assert.notEqual(g.phase, 'over')
})
test('release provenance and geometry budget', () => {
  let tris = 0
  for (const [name, row] of Object.entries(models)) {
    const data = readFileSync(new URL('../assets/models/' + name + '.glb', import.meta.url))
    assert.equal(createHash('sha256').update(data).digest('hex'), row.hash)
    assert.match(row.source, /-final.glb$/)
    tris += row.tris
  }
  assert(tris < 110000)
})

test('stationary drills offer high smash setups, drives and low defense within reach', () => {
  for (const level of [1, 2, 3])
    for (const drill of [1, 2, 3]) {
      const g = new Match(
        { ...defaults(), mode: 2, drill, level },
        () => {},
        () => 0.6
      )
      g.start()
      for (let k = 0; k < 100; k++) g.tick(1 / 72)
      const { kind, guide, net } = g.flight
      assert(!net && guide && Math.abs(guide.x) < 0.5)
      near(guide.z, base - 0.72)
      assert.equal(kind, ['', 'lift', 'drive', 'smash'][drill])
      assert(guide.y > 0.76 && guide.y < 2.15)
      if (drill === 1) {
        assert(guide.y > 1.8)
        g.t = guide.t
        g.ball = guide
        assert(g.swing({ speed: 8, nx: 0.2, ny: -0.1, vx: 0.2, vy: -4, off: 0.15 }))
        assert.equal(g.flight.kind, 'smash')
      }
    }
})

test('the voice channel drops stale and overlapping events in both languages', async () => {
  for (const lang of [0, 1]) {
    const sound = new Sound({ ...defaults(), lang }),
      started = new Set()
    sound.ctx = {
      currentTime: 1,
      createGain: () => ({ gain: {}, connect() {} }),
      createBufferSource: () => ({
        connect() {
          return { connect() {} }
        },
        start() {
          started.add(this)
          assert.equal(started.size, 1)
        },
        stop() {
          started.delete(this)
          this.onended()
        },
      }),
    }
    sound.load = async (k) => k
    const pending = sound.say(1, 'smash')
    await sound.say(0, 'start')
    await pending
    await sound.say(2, 'mine')
    assert.equal(started.size, 1)
    assert.equal(sound.busy.i, 0)
    assert.equal(
      sound.busy.src.buffer,
      lang ? '/assets/voice/en/chatjip-start.ogg' : '/assets/voice/chatjip-start.ogg'
    )
    sound.busy.src.stop()
    await sound.say(1, 'rally')
    assert.equal(started.size, 0)
    sound.ctx.currentTime += 0.5
    await sound.say(2, 'mine')
    assert.equal(sound.busy.i, 2)
    await sound.say(0, 'match')
    assert.equal(sound.busy.i, 0)
    sound.stop()
    assert.equal(started.size, 0)
  }
})
