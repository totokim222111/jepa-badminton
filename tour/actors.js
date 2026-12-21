import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { makeRacket } from '../src/arms/racket.js'
import { createCharacterPhysics } from './character-physics.mjs'
import { clamp } from '../src/flight.js'
import { cast } from './game.js'

const V = T.Vector3,
  Q = T.Quaternion
const v = () => new V(),
  q = () => new Q()
const a = v(),
  b = v(),
  el = v(),
  here = v(),
  there = v(),
  to = v(),
  pole = v(),
  axis = v(),
  q0 = q(),
  q1 = q(),
  q2 = q()
const pos = (o, out) => out.setFromMatrixPosition(o.matrixWorld)
function turn(o, delta) {
  const parent = o.parent.getWorldQuaternion(q1)
  o.quaternion.premultiply(q2.copy(parent).invert().multiply(delta).multiply(parent))
  o.updateMatrixWorld(true)
}
function aim(o, child, goal) {
  pos(o, here)
  pos(child, there)
  turn(o, q0.setFromUnitVectors(there.sub(here).normalize(), to.copy(goal).sub(here).normalize()))
}
// Two-link IK in actor space, adapted from JEPA Table Tennis.
function chain(B, side, leg = false) {
  const [base, mid, tip] = (leg ? ['UpperLeg', 'LowerLeg', 'Foot'] : ['UpperArm', 'LowerArm', 'Hand']).map(
    (n) => B[side + '_' + n]
  )
  const u = pos(base, a).distanceTo(pos(mid, b)),
    w = pos(mid, a).distanceTo(pos(tip, b))
  const rest = tip.getWorldQuaternion(q())
  return function (target, x, y, z) {
    pos(base, a)
    axis.subVectors(target, a)
    const l = clamp(axis.length(), Math.abs(u - w) + 0.002, u + w - 0.0003)
    axis.normalize()
    pole.set(x, y, z)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    const d = (u * u - w * w + l * l) / (2 * l)
    el.copy(a)
      .addScaledVector(axis, d)
      .addScaledVector(pole, Math.sqrt(Math.max(0, u * u - d * d)))
    const end = pole.copy(axis).multiplyScalar(l).add(a)
    aim(base, mid, el)
    aim(mid, tip, end)
    if (leg) {
      tip.quaternion.copy(tip.parent.getWorldQuaternion(q1).invert()).multiply(rest)
      tip.updateMatrixWorld(true)
    }
    return pos(tip, b)
  }
}
const up = new V(0, 1, 0),
  right = new V(1, 0, 0)
const target = v(),
  dir = v(),
  goal = v(),
  grip = v(),
  contact = v(),
  hand = q(),
  basis = new T.Matrix4()
function actor(root, id) {
  const B = {},
    bones = [],
    morph = [],
    group = new T.Group(),
    bat = makeRacket(true)
  const [frame, wrap] = bat.children
  const shell = mergeGeometries([frame.geometry, wrap.geometry])
  frame.geometry.dispose()
  wrap.geometry.dispose()
  wrap.material.dispose()
  frame.geometry = shell
  frame.material.roughness = 0.44
  bat.remove(wrap)
  group.add(root, bat)
  group.visible = false
  root.traverse((o) => {
    if (o.isBone) {
      B[o.name.replace('J_Bip_', '')] = o
      o.rest = o.quaternion.clone()
      bones.push(o)
    }
    if (!o.isMesh) return
    o.frustumCulled = false
    if (o.morphTargetDictionary) morph.push(o)
    const m = o.material
    m.roughness = 0.82
    m.metalness = 0.02
    m.forceSinglePass = true
    m.emissive?.copy(m.color).multiplyScalar(0.27)
    m.emissiveMap = m.map
    if (m.map) m.map.colorSpace = T.SRGBColorSpace
  })
  root.updateMatrixWorld(true)
  const physics = createCharacterPhysics(T, root, { bust: false })
  const arms = [chain(B, 'R'), chain(B, 'L')],
    legs = [chain(B, 'R', true), chain(B, 'L', true)]
  const ankle = pos(B.R_Foot, a).y + [0.046, 0.012, 0.004][id]
  const palm = B.R_Hand.getWorldQuaternion(q())
  const along = pos(B.R_Middle1, a).sub(pos(B.R_Hand, b)).normalize()
  const local = along.clone().applyQuaternion(palm.clone().invert())
  const side = pos(B.R_Index1, a).sub(pos(B.R_Little1, b)).normalize().applyQuaternion(palm.clone().invert())
  const palmAxis = side.clone().addScaledVector(local, -side.dot(local)).normalize()
  const handFrame = q()
    .setFromRotationMatrix(new T.Matrix4().makeBasis(local, palmAxis, v().crossVectors(local, palmAxis)))
    .invert()
  function draw(state, g, slot, time, dt, mouth, menu = false) {
    group.visible = true
    // Solve against an unrotated, unscaled player frame, including the near partner.
    group.position.set(0, 0, 0)
    group.rotation.set(0, 0, 0)
    group.updateMatrixWorld(true)
    physics.restore()
    for (const o of bones) o.quaternion.copy(o.rest)
    const sign = slot === 2 ? -1 : 1
    const p = g?.plan?.i === slot ? g.plan : null
    const remaining = p ? (p.p.t - g.t) / g.rate : 0
    const serve = g?.auto && g.phase === 'ready' && g.serving === slot
    const hit = serve ? g.ball : p ? p.p : state.hit?.p
    const age = serve ? g.t - 1.32 : p ? -remaining : state.hit ? g.clock - state.hit.at : 5
    const prep = clamp(1 - Math.abs(age + 0.16) / 0.19),
      after = clamp(1 - Math.abs(age - 0.15) / 0.26)
    const strike = hit ? clamp(1 - Math.abs(age) / 0.165) : 0
    const overhead = hit?.y > 1.67
    const load = clamp(Math.hypot(state.vx, state.vz) / 2.9)
    const step = state.stride || 0
    const scored = g?.phase === 'point' && g.mode !== 2
    const reaction = scored ? Math.sin(Math.PI * clamp((g.t - 0.16) / 1.16)) : 0
    const won = reaction && (slot === 2) === (g.winner === 0) ? reaction : 0
    const down = reaction - won
    const jump = (overhead ? Math.max(0, hit.y - 1.92) * strike : 0) + (id === 1 ? 0.075 : 0) * won * won
    const breath = Math.sin(time * 3.9 + id)
    root.position.set(
      0,
      (menu ? -0.024 : [-0.065, -0.078, -0.115][id]) -
        0.035 * prep +
        0.007 * breath +
        0.025 * load * Math.sin(step * 2) +
        jump,
      0
    )
    B.C_Spine.rotateX(
      menu ? 0.015 : 0.14 + 0.09 * prep - 0.16 * strike * Number(overhead) + down * 0.11 - won * 0.09
    )
    B.C_Chest.rotateY(0.38 * prep - 0.32 * after - 0.07)
    B.C_Head.rotateY(0.13 * after - 0.18 * prep + 0.06 * breath)
    B.C_Head.rotateX(
      menu ? 0 : -0.12 + down * 0.21 - won * 0.075 - clamp(((g?.ball.y ?? 1) - 1.5) * 0.075, -0.12, 0.22)
    )
    root.updateMatrixWorld(true)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        walk = load * s * Math.sin(step)
      legs[i](
        goal.set(
          s * (menu ? 0.135 : 0.205) + 0.048 * walk,
          ankle + 0.115 * Math.max(0, walk) + jump,
          0.064 * s - 0.18 * load * s * Math.cos(step)
        ),
        0.18 * s,
        0,
        1
      )
    }
    arms[1](
      goal.set(
        (menu ? 0.255 : 0.34) + 0.135 * prep,
        menu
          ? 1.05
          : [1.08, 1.25, 1.17][id] +
              won * (id === 1 ? 0.64 : 0.39) -
              down * 0.26 +
              0.24 * prep +
              0.04 * breath,
        0.32 + 0.12 * prep
      ),
      1,
      -1,
      -1
    )
    target.set(
      -0.43 - 0.27 * prep + 0.72 * after,
      [1.47, 1.63, 1.29][id] + 0.024 * breath + prep * (overhead ? 0.56 : -0.21) - 0.39 * after,
      0.64 - 0.54 * prep + 0.18 * after
    )
    target.y += 0.25 * won - 0.28 * down
    if (menu) target.set(-0.51, 1.61 + 0.032 * breath, 0.46)
    if (hit && strike)
      target.lerp(
        contact.set((hit.x - state.x) * sign, hit.y, (hit.z - state.z) * sign),
        Math.sin((strike * Math.PI) / 2)
      )
    pos(B.R_UpperArm, here)
    dir.subVectors(target, here).normalize()
    dir.lerp(goal.set(-0.25 + 0.34 * after, 0.95, 0.18), menu ? 0.65 : 0.45 * (1 - strike)).normalize()
    goal.copy(target).addScaledVector(dir, -0.485)
    const actual = arms[0](goal, -1, -0.57, -0.75)
    hand.setFromUnitVectors(right, axis.subVectors(actual, pos(B.R_LowerArm, a)).normalize())
    const axisY = axis
      .copy(dir)
      .addScaledVector(to.copy(right).applyQuaternion(hand), -dir.dot(to))
      .normalize()
    const endQ = q0
      .setFromRotationMatrix(basis.makeBasis(to, axisY, pole.crossVectors(to, axisY)))
      .multiply(handFrame)
    B.R_Hand.quaternion.copy(B.R_Hand.parent.getWorldQuaternion(q1).invert()).multiply(endQ)
    for (const f of ['Index', 'Middle', 'Ring', 'Little'])
      for (let j = 1; j <= 3; j++) {
        B['R_' + f + j]?.rotateZ(-0.92)
        B['L_' + f + j]?.rotateZ(0.34)
      }
    B.R_Hand.updateMatrixWorld(true)
    grip.copy(actual).lerp(pos(B.R_Middle1, a), 0.8)
    bat.position.copy(grip)
    if (strike > 0.02) dir.lerp(goal.subVectors(target, grip).normalize(), strike).normalize()
    bat.quaternion.setFromUnitVectors(up, dir)
    const blink = Math.max(0, 1 - Math.abs(((time + id * 0.66) % 3.6) - 0.12) / 0.08)
    for (const m of morph) {
      const D = m.morphTargetDictionary,
        I = m.morphTargetInfluences
      if (D.blink != null) I[D.blink] = blink
      if (D.aa != null) I[D.aa] = mouth * 0.82
      if (D.oh != null) I[D.oh] = mouth * 0.21
      if (D.joy != null) I[D.joy] = menu ? 0.04 : won * 0.62
    }
    physics.update(Math.min(0.04, dt))
    group.position.set(state.x, 0, state.z)
    group.rotation.y = slot === 2 ? Math.PI : menu ? -0.26 : 0
    return bat
  }
  return { root, group, draw, bat }
}
export function loadCast(renderer) {
  const ktx = new KTX2Loader().setTranscoderPath('/basis/').setWorkerLimit(2).detectSupport(renderer)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx)
  return Promise.all(
    cast.map(async (name, i) => {
      const { scene } = await loader.loadAsync('/assets/models/' + name + '.glb')
      return actor(scene, i)
    })
  ).finally(() => ktx.dispose())
}
