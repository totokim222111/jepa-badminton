import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Quaternion } from 'three'
import { actor } from '../tour/actors.js'
import { skeleton } from '../tools/fixture.mjs'
import { cast, defaultSettings, Match } from '../tour/game.js'
import { Footwork } from '../tour/motion.js'
import models from '../docs/models.json' with { type: 'json' }

const strokes = [
  ['serve', -0.211, 1.06, 0.513],
  ['low', -0.81, 0.74, 0.74],
  ['backLow', 0.56, 0.72, 0.74],
  ['drive', -0.55, 1.32, 0.61],
  ['backhand', 0.56, 1.28, 0.61],
  ['overhead', -0.32, 2.28, 0.36],
]
const step = 1 / 72
const position = new Vector3(),
  turn = new Quaternion()
const maxStep = (42 * Math.PI) / 180

test('Jipi uses the no-jacket final game release', () => {
  assert.equal(models.chatjip.source, 'chatjip-game-no-jacket-final.glb')
})

test('a planted foot stays fixed as the pelvis takes a lateral step', () => {
  const feet = new Footwork(),
    a = { x: 0, z: 0, vx: 0, vz: 0 }
  const update = () => feet.solve(a, 1, step, 0.21, 0.04, 0, 0, 0, true)
  const last = update().map((f) => f.x)
  a.vx = 1.6
  let anchors = 0,
    swings = 0
  for (let i = 0; i < 28; i++) {
    a.x += a.vx * step
    for (const [i, f] of update().entries()) {
      if (f.progress === 1 && Math.abs(last[i] - f.x) < 1e-6) {
        assert(Math.abs(a.x + f.localX - last[i]) < 0.001)
        anchors++
      }
      if (f.lift > 0.035) swings++
      last[i] = f.x
    }
  }
  assert(anchors > 6 && swings > 6)
})

// Measure the actual skinned surface using the nominal 15.3 mm overgrip,
// rather than assuming bone origins are on the skin. The three finger
// segments must survive asset optimisation even when hidden in the fist.
function checkFingerPads(root, bat) {
  const nearest = new Map()
  const point = new Vector3()
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    const joints = mesh.geometry.attributes.skinIndex
    for (let i = 0; i < joints.count; i++) {
      const name = mesh.skeleton.bones[joints.getX(i)].name
      const match = /^J_Bip_R_(Hand|(?:Index|Middle|Ring|Little|Thumb)[123])$/.exec(name)
      if (!match) continue
      bat.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i, point)))
      if (point.y < -81 || point.y > 66) continue
      const distance = Math.hypot(point.x, point.z) - 15.3
      nearest.set(match[1], Math.min(nearest.get(match[1]) ?? Infinity, distance))
    }
  })
  assert.equal(nearest.size, 16, 'palm and all fifteen phalanges')
  for (const [name, gap] of nearest) {
    assert(gap > -1.6, name + ' clips through grip by ' + -gap + ' mm')
    if (name !== 'Thumb1') assert(gap < 1.3, name + ' floats by ' + gap + ' mm')
  }
}

for (const [id, name] of cast.entries()) {
  test(
    name + ' uses an unscaled skeleton with stable wrists, reachable shots and grounded soles',
    async () => {
      const root = await skeleton(id),
        rig = actor(root, id)
      const bones = ['R_Hand', 'L_Hand', 'R_UpperArm', 'R_LowerArm', 'R_Foot', 'L_Foot', 'C_Hips'].map((k) =>
        root.getObjectByName('J_Bip_' + k)
      )
      const prev = bones.map(() => new Quaternion())
      let peak = 0,
        lowest = 10,
        highest = 0
      const g = { phase: 'ready', clock: 0, t: 0, rate: 1, ball: new Vector3(0, 1, 4) }
      const base = { x: 0, z: 0, vx: 0, vz: 0 }
      rig.draw(base, g, 0, 0, step, 0)
      rig.group.updateMatrixWorld(true)
      checkFingerPads(root, rig.bat)
      const inPalm = (y) => bones[0].worldToLocal(rig.bat.localToWorld(new Vector3(0, y, 0)))
      const heel = inPalm(-70),
        collar = inPalm(65)
      const face = () =>
        bones[0]
          .getWorldQuaternion(new Quaternion())
          .invert()
          .multiply(rig.bat.getWorldQuaternion(new Quaternion()))
          .normalize()
      let sole = 2
      root.traverse((m) => {
        if (!m.isSkinnedMesh) return
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          m.getVertexPosition(i, position).applyMatrix4(m.matrixWorld)
          sole = Math.min(sole, position.y)
        }
      })
      assert(Math.abs(sole) < 0.009, 'sole height ' + sole)
      for (const [motion, x, y, z] of strokes) {
        const state = { ...base, id }
        let strikeGrip
        const ball = new Vector3(x, y, z)
        g.phase = 'flight'
        g.ball = ball
        for (let i = -45; i <= 46; i++) {
          g.clock = g.t = 1 + i * step
          g.plan = i < 0 ? { p: { ...ball, t: 1 }, motion, i: 0 } : null
          state.hit = i < 0 ? null : { p: ball, motion, at: 1 }
          rig.draw(state, g, 0, g.clock, step, 0)
          rig.group.updateMatrixWorld(true)
          assert(inPalm(-70).distanceTo(heel) < 1e-5, motion + ' heel slipped')
          assert(inPalm(65).distanceTo(collar) < 1e-5, motion + ' collar slipped')
          if (i === -6) strikeGrip = face()
          if (Math.abs(i) <= 6)
            assert(face().angleTo(strikeGrip) < 1e-4, motion + ' frame rotated inside hand')
          if (i === 0) checkFingerPads(root, rig.bat)
          bones.forEach((b, j) => {
            b.getWorldQuaternion(turn)
            if (i !== -45) peak = Math.max(peak, turn.angleTo(prev[j]))
            prev[j].copy(turn)
            assert(Math.abs(b.scale.x - 1) < 0.001)
          })
          if (i === 0) {
            const head = rig.bat.localToWorld(position.set(0, 456, 0))
            assert(rig.onStrings() && head.distanceTo(ball) < 0.023, motion + ' ' + head.distanceTo(ball))
          }
          if (motion === 'overhead') {
            const height = bones[6].getWorldPosition(position).y
            lowest = Math.min(lowest, height)
            highest = Math.max(highest, height)
          }
        }
      }
      assert(peak < maxStep, 'one-frame rotation ' + (peak * 180) / Math.PI)
      assert(highest - lowest > 0.18)
      g.plan = null
      const p = new Vector3(0.55, 1.32, -0.61)
      rig.draw({ ...base, hit: { p, motion: 'drive', at: g.clock } }, g, 2, 0, step, 0)
      assert(rig.onStrings(), 'near-court partner')
      rig.draw(
        { ...base, hit: { p: new Vector3(-2, 1.3, 0.5), motion: 'drive', at: g.clock } },
        g,
        0,
        0,
        step,
        0
      )
      assert(!rig.onStrings(), 'unreachable contact')
    }
  )
}
test('a failed racket contact vetoes a return even inside the AI movement radius', () => {
  const game = new Match(
    structuredClone(defaultSettings),
    () => {},
    () => 0.6
  )
  let checks = 0
  game.contactCheck = () => {
    checks++
    return false
  }
  game.start()
  game.serve()
  for (let n = 0; n < 400 && game.phase === 'flight'; n++) game.tick(step)
  assert.equal(checks, 1)
  assert.equal(game.count, 1)
  assert.equal(game.winner, 0)
})

test('non-racket hand releases the shuttle before automatic service', () => {
  const g = new Match(
    { ...defaultSettings, mode: 2 },
    () => {},
    () => 0.45
  )
  g.start()
  for (let i = 0; i < 82; i++) g.tick(step)
  const held = g.ball
  for (let i = 0; i < 9; i++) g.tick(step)
  assert(held.y - g.ball.y > 0.06)
  assert(g.ball.z > held.z)
  assert.equal(g.phase, 'ready')
  for (let i = 0; i < 6; i++) g.tick(step)
  assert.equal(g.phase, 'flight')
  assert.equal(g.actors[0].hit.motion, 'serve')
})
