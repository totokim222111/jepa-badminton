import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { makeHold } from './hold.js'
import { loadLevels } from './court-lod.js'
import { makeRacket } from '../src/arms/racket.js'
import { createCharacterPhysics } from './character-physics.mjs'
import { clamp } from '../src/flight.js'
import { sampleStroke, Footwork, windowed, ease } from './motion.js'
import { makeArc } from './swing-arc.js'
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
// All three game rigs have uniform positive scale. Walk the solved links
// parent first, keeping their world matrices current. getWorldQuaternion()
// would recompose every ancestor and updateMatrixWorld every descendant.
const worldRotation = new T.Matrix4()
const readQ = (o, out) => out.setFromRotationMatrix(worldRotation.extractRotation(o.matrixWorld))
const update = (o) => o.updateWorldMatrix(false, false)
function turn(o, delta) {
  const parent = readQ(o.parent, q1)
  o.quaternion.premultiply(q2.copy(parent).invert().multiply(delta).multiply(parent))
  update(o)
}
function aim(o, child, goal) {
  pos(o, here)
  pos(child, there)
  turn(o, q0.setFromUnitVectors(there.sub(here).normalize(), to.copy(goal).sub(here).normalize()))
}
// Move the previous bone orientation onto the solved axis, then unwind
// only the twist about that axis. This keeps the endpoint fixed even when
// the palm pole and the shaft coincide during pronation.
function twistControl(joint, axisLocal) {
  const prev = q(),
    current = q(),
    carry = q(),
    from = v(),
    dest = v()
  return (dt, reset, rate) => {
    readQ(joint, current)
    if (reset) {
      prev.copy(current)
      return
    }
    from.copy(axisLocal).applyQuaternion(prev)
    dest.copy(axisLocal).applyQuaternion(current)
    carry.setFromUnitVectors(from, dest).multiply(prev)
    prev.copy(carry).rotateTowards(current, dt * rate)
    joint.quaternion.copy(readQ(joint.parent, q1).invert()).multiply(prev)
    update(joint)
  }
}
// Two-link IK in actor space, adapted from JEPA Table Tennis.
function chain(B, side, leg = false) {
  const [base, mid, tip] = (leg ? ['UpperLeg', 'LowerLeg', 'Foot'] : ['UpperArm', 'LowerArm', 'Hand']).map(
    (n) => B[side + '_' + n]
  )
  const u = pos(base, a).distanceTo(pos(mid, b)),
    w = pos(mid, a).distanceTo(pos(tip, b))
  const upperTwist = twistControl(base, mid.position.clone().normalize())
  const lowerTwist = twistControl(mid, tip.position.clone().normalize())
  return function (target, x, y, z, dt, reset) {
    update(base)
    update(mid)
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
    if (!leg) upperTwist(dt, reset, 10)
    update(mid)
    update(tip)
    aim(mid, tip, end)
    if (!leg) lowerTwist(dt, reset, 13)
    update(tip)
    return pos(tip, b)
  }
}
const goal = v(),
  grip = v(),
  contact = v(),
  basis = new T.Matrix4()
// The normal pass already needs the blended bind-space matrix. Reuse it
// for position too. Many face and hair vertices have one active influence.
function courtShader(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <skinbase_vertex>', '')
    .replace('#include <skinnormal_vertex>', `
      #ifdef USE_SKINNING
        mat4 blend = getBoneMatrix(skinIndex.x) * skinWeight.x;
        if (skinWeight.y != 0.0) blend += getBoneMatrix(skinIndex.y) * skinWeight.y;
        if (skinWeight.z != 0.0) blend += getBoneMatrix(skinIndex.z) * skinWeight.z;
        if (skinWeight.w != 0.0) blend += getBoneMatrix(skinIndex.w) * skinWeight.w;
        mat4 skinMatrix = bindMatrixInverse * blend * bindMatrix;
        objectNormal = mat3(skinMatrix) * objectNormal;
        #ifdef USE_TANGENT
          objectTangent = mat3(skinMatrix) * objectTangent;
        #endif
      #endif`)
    .replace('#include <skinning_vertex>', `
      #ifdef USE_SKINNING
        transformed = (skinMatrix * vec4(transformed, 1.0)).xyz;
      #endif`)
  // Same texture and coordinates for base color and the cast's fill light.
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    #ifdef USE_MAP
      totalEmissiveRadiance *= sampledDiffuseColor.rgb;
    #endif`)
}
export function actor(root, id) {
  const B = {},
    bones = [],
    morph = [],
    group = new T.Group(),
    bat = makeRacket('rival')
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
      if (o.name.startsWith('J_Bip_')) {
        o.rest = o.quaternion.clone()
        bones.push(o)
      }
    }
    if (!o.isMesh) return
    o.frustumCulled = false
    if (o.morphTargetDictionary) {
      // Drop only visemes that this game never writes. No change to the
      // six animated expressions, including their original blend weights.
      const names = ['blink', 'aa', 'oh', 'joy', 'angry', 'sorrow']
      const keep = names.map(k => o.morphTargetDictionary[k])
      if (keep.every(Number.isInteger)) {
        const targets = o.geometry.morphAttributes
        for (const key of Object.keys(targets)) targets[key] = keep.map(i => targets[key][i])
        o.morphTargetInfluences = keep.map(i => o.morphTargetInfluences[i])
        o.morphTargetDictionary = Object.fromEntries(names.map((k, i) => [k, i]))
      }
      morph.push(o)
    }
    const m = o.material
    m.roughness = 0.82
    m.metalness = 0.02
    m.forceSinglePass = true
    m.emissive?.copy(m.color).multiplyScalar(0.27)
    m.emissiveMap = null
    if (m.isMeshStandardMaterial) m.onBeforeCompile = courtShader
    if (m.map) m.map.colorSpace = T.SRGBColorSpace
  })
  root.updateMatrixWorld(true)
  const arc = makeArc(group, id)
  const physics = createCharacterPhysics(T, root, { bust: false, rendererUpdatesSkin: true })
  const arms = [chain(B, 'R'), chain(B, 'L')],
    legs = [chain(B, 'R', true), chain(B, 'L', true)]
  const ankle = pos(B.R_Foot, a).y + [0.046, 0.012, 0.004][id]
  const hold = makeHold(B, id)
  const legsReach =
    pos(B.R_UpperLeg, a).distanceTo(pos(B.R_LowerLeg, b)) + pos(B.R_LowerLeg, a).distanceTo(pos(B.R_Foot, b))
  const upperLength = pos(B.R_UpperArm, a).distanceTo(pos(B.R_LowerArm, b))
  const lowerLength = pos(B.R_LowerArm, a).distanceTo(pos(B.R_Hand, b))
  const armReach = upperLength + lowerLength
  const hipHeight = pos(B.R_UpperLeg, a).y
  const footwork = new Footwork(),
    stroke = new Float64Array(9),
    impact = new Float64Array(9)
  const lastHand = q(),
    carryHand = q(),
    oldDir = v(),
    offset = v()
  const dir = v(),
    shoulder = v(),
    line = v(),
    tilt = v(),
    wrist = v(),
    knuckle = v(),
    racketX = v(),
    racketZ = v()
  const elbow = v(),
    focus = v(),
    error = v(),
    wind = v()
  const axisX = v().set(1, 0, 0),
    axisY = v().set(0, 1, 0),
    axisZ = v().set(0, 0, 1)
  const rotation = q(),
    global = q(),
    aimHand = q(),
    footYaw = q(),
    ankleRest = legs.map((_, i) => B[i ? 'L_Foot' : 'R_Foot'].getWorldQuaternion(q()))
  function rotate(joint, yaw, pitch, roll = 0) {
    rotation
      .setFromAxisAngle(axisY, yaw)
      .multiply(global.setFromAxisAngle(axisX, pitch))
      .multiply(global.setFromAxisAngle(axisZ, roll))
    // Defer the descendant traversal until the whole torso has its pose.
    const parent = readQ(joint.parent, q1)
    joint.quaternion.premultiply(q2.copy(parent).invert().multiply(rotation).multiply(parent))
    joint.updateWorldMatrix(false, false)
  }
  function orient(joint, quat) {
    joint.quaternion.copy(readQ(joint.parent, q1).invert()).multiply(quat)
    update(joint)
  }
  // Select a grip on the shaft-length sphere around the shuttle. Constrain
  // it to the reachable shoulder sphere; retain elbow bend for compact shots.
  function contactKey(hit, over, low, back, serve) {
    line.subVectors(hit, shoulder)
    const r = Math.max(0.01, line.length())
    line.divideScalar(r)
    const desired = clamp(
      (over ? 0.56 : low ? 0.57 : 0.47) * r + 0.035,
      0.29,
      armReach + (over ? 0.015 : 0.005)
    )
    const length = 0.456
    const cos = clamp((r * r + length * length - desired * desired) / (2 * r * length), 0.22, 0.99998)
    tilt.set(
      serve ? 0.65 : over ? 0.23 : back ? 0.33 : -0.22,
      serve ? -0.035 : over ? 0.04 : low ? -0.39 : 0.68,
      over ? 0.78 : -0.16
    )
    tilt.addScaledVector(line, -tilt.dot(line))
    if (tilt.lengthSq() < 0.001) tilt.crossVectors(line, axisX)
    tilt
      .normalize()
      .multiplyScalar(Math.sqrt(1 - cos * cos))
      .addScaledVector(line, cos)
    goal.copy(hit).addScaledVector(tilt, -length)
    goal.toArray(impact, 0)
    tilt.toArray(impact, 3)
    impact[6] = low ? 0.56 : back ? 0.45 : over ? 0.32 : 0.4
    impact[7] = low ? 1.2 : over ? 1.18 : 1.08
    impact[8] = low || back ? -0.14 : over ? 0.18 : 0.13
  }
  let lastState = null,
    clock = -1
  function draw(state, g, slot, time, dt, mouth, menu = false, xr = false) {
    group.visible = true
    const reset = lastState !== state
    if (!menu && !reset && clock === g.clock) dt = 0
    lastState = state
    clock = g?.clock
    group.position.setScalar(0)
    group.rotation.set(0, 0, 0)
    physics.restore()
    for (const o of bones) o.quaternion.copy(o.rest)
    const sign = slot === 2 ? -1 : 1
    const pending = g?.plan?.i === slot ? g.plan : null
    const recovering =
      state.hit && g.clock - state.hit.at < 0.56 && pending && (pending.p.t - g.t) / g.rate > 0.42
    const p = recovering ? null : pending
    const serve = g?.auto && g.phase === 'ready' && g.serving === slot
    const hit = serve ? g.ball : p ? p.p : state.hit?.p
    const raw = serve ? g.t - 1.32 : p ? -(p.p.t - g.t) / g.rate : state.hit ? g.clock - state.hit.at : 5
    const name = serve ? 'serve' : p?.motion || state.hit?.motion || 'drive'
    const over = name === 'overhead',
      low = name === 'low' || name === 'backLow',
      back = name === 'backhand' || name === 'backLow',
      service = name === 'serve'
    const side = back ? 1 : -1
    const t = raw * (service ? 1 : id === 1 ? 1.08 : id === 2 ? 0.95 : 1)
    const load = windowed(-0.5, -0.23, -0.17, -0.014, t)
    const release = windowed(-0.14, 0.044, 0.15, 0.48, t)
    const turnIn = windowed(-0.49, -0.19, -0.12, 0.028, t)
    const active = windowed(-0.45, -0.09, 0.065, 0.4, t)
    const through = windowed(-0.065, 0.11, 0.21, 0.49, t)
    const reach = windowed(-0.36, -0.052, 0.087, 0.42, t)
    const lunge = low ? reach : 0,
      attack = over ? active : 0
    const power = id === 1 ? 1.13 : id === 2 ? 0.89 : 1
    const stride = state.stride || 0,
      run = clamp(Math.hypot(state.vx, state.vz) / 3.45)
    const scored = g?.phase === 'point' && g.mode !== 2
    const react = scored ? Math.sin(Math.PI * clamp((g.t - 0.16) / 1.16)) : 0
    const win = react && (slot === 2) === (g.winner === 0) ? react : 0,
      loss = react - win
    const rest = menu ? time : g.clock
    const breath = Math.sin(rest * 3.9 + id)
    const shift = Math.sin(rest * 1.85 + id * 0.85)
    const warm = menu ? windowed(1.05, 1.62, 1.79, 2.39, (time + 0.52 * id) % 4.9) : 0
    if (hit) contact.set((hit.x - state.x) * sign, hit.y, (hit.z - state.z) * sign)
    else contact.set(-0.5, 1.3, 0.65)
    // Take-off, scissor kick, flexed landing and a separate recovery beat.
    const jumpHeight = over ? clamp((contact.y - 1.88) * 0.6, 0, id === 1 ? 0.185 : 0.133) : 0
    const airborne = clamp(1 - ((t - 0.007) / 0.176) ** 2)
    const air = jumpHeight * airborne
    const land = jumpHeight * windowed(0.126, 0.23, 0.25, 0.44, t)
    const split = !service && !menu ? 0.026 * windowed(-0.49, -0.38, -0.37, -0.27, t) : 0
    const windup = turnIn * (over ? 1.06 : low ? 0.43 : service ? 0.44 : 0.84) * power
    const finish = release * (low ? 0.31 : service ? 0.36 : over ? 0.89 : 0.76) * power
    const trunk = menu
      ? -0.095 + 0.08 * shift + 0.21 * warm
      : side * (windup - finish) + 0.048 * shift * (1 - active)
    const pelvis = side * (0.33 * load - 0.46 * through) - side * 0.35 * lunge + 0.12 * run * Math.sin(stride)
    // Heavy legs and lost balance show: lower, bent forward, breathing hard.
    // Between rallies a spent player folds over, during one they only stoop.
    const tired = menu ? 0 : clamp((0.7 - (state.gas ?? 1)) / 0.6) * (1 - active),
      droop = tired * (g?.phase === 'flight' ? 0.55 : serve ? 0.2 : 1),
      sag = menu ? 0 : (state.sag || 0) * (1 - active)
    const lean = menu
      ? 0.015
      : 0.19 + (0.62 + 0.09 * breath) * droop + 0.2 * sag + 0.14 * run + 0.34 * lunge - 0.25 * attack + 0.23 * through + 0.13 * loss - 0.1 * win
    // Weight goes to the side this rival is betting on. After a fake it is
    // still there while the shuttle flies the other way.
    const bet = menu ? 0 : (state.lean || 0) * sign * (1 - active)
    const caught = menu || !state.slip ? 0 : windowed(0.02, 0.1, 0.24, 0.5, g.clock - state.slip.at) * (1 - active)
    const roll = menu ? 0 : -side * (0.19 * lunge + 0.112 * active) + 0.13 * attack - 0.12 * through - 0.13 * bet + 0.09 * sag * shift
    const scissor = over ? windowed(-0.17, -0.06, 0.2, 0.47, t) : 0
    const swingSide = over ? 0.19 * load - 0.43 * scissor : low ? side * 0.36 * lunge : side * 0.12 * active
    const stance = menu ? 0.139 : [0.219, 0.212, 0.244][id]
    const feet = footwork.solve(
      state,
      sign,
      dt,
      stance,
      0.064 + swingSide,
      lunge * 0.115 + split * 2,
      air,
      split,
      !(lunge > 0.9 || air > 0.005)
    )
    const localX = menu
      ? 0.028 * shift
      : 0.085 * bet + side * (0.141 * lunge + 0.044 * active) + 0.028 * run * Math.sin(stride)
    const localZ = menu ? 0 : 0.114 * lunge + 0.05 * release - 0.044 * load
    const jump = air + split + (id === 1 ? 0.067 : 0) * win * win
    let rootHeight = menu
      ? -0.024
      : -[0.084, 0.079, 0.111][id] - 0.155 * lunge - 0.078 * load - 0.74 * land + 0.052 * attack
    rootHeight -= 0.03 * Math.abs(bet) + 0.045 * caught + 0.07 * sag + (0.1 - 0.012 * breath) * droop
    rootHeight += 0.006 * breath + 0.018 * run * Math.sin(2 * stride)
    // Keep both soles planted at full extension. Lower the pelvis for wide steps.
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        f = feet[i]
      const span = (f.localX - localX - s * 0.093) ** 2 + (f.localZ - localZ + 0.016) ** 2
      const bound =
        ankle + f.lift + Math.sqrt(Math.max(0.14, legsReach * legsReach - span)) - 0.012 - hipHeight
      rootHeight = Math.min(rootHeight, bound)
    }
    root.position.set(localX, rootHeight + jump, localZ)
    B.C_Hips.parent.updateWorldMatrix(true, false)
    rotate(B.C_Hips, pelvis, 0.14 * lean, 0.11 * roll)
    const twist = trunk - pelvis
    rotate(B.C_Spine, twist * 0.34, lean * 0.37, 0.34 * roll)
    rotate(B.C_Chest, twist * 0.39, lean * 0.34, 0.28 * roll)
    rotate(B.C_UpperChest, twist * 0.27, lean * 0.15, 0.27 * roll)
    // Eyes stay on the shuttle through shoulder rotation and racquet recovery.
    const preview = raw < 0.1 && raw > -0.45
    if (!menu) {
      const b = g.waiting && g.body ? g.body.at : g.ball
      const lookX = preview ? contact.x : (b.x - state.x) * sign
      const lookZ = preview ? contact.z : (b.z - state.z) * sign
      const gaze = clamp(Math.atan2(lookX, Math.max(0.62, lookZ)), -0.65, 0.65)
      const pitch = -clamp(
        Math.atan2((preview ? contact.y : b.y) - 1.46 - rootHeight, Math.max(0.95, lookZ)),
        -0.39,
        0.51
      )
      if (reset) focus.set(gaze, pitch, 0)
      else focus.lerp(goal.set(gaze, pitch, 0), 1 - Math.exp(-dt * 16))
    } else focus.set(0.14 + 0.04 * breath, 0.02, 0)
    const yaw = clamp(focus.x - trunk, -1.04, 1.04)
    rotate(B.C_Neck, yaw * 0.42, (focus.y - lean) * 0.48, -roll * 0.36)
    rotate(B.C_Head, yaw * 0.58, (focus.y - lean) * 0.52, -roll * 0.56)
    // Elevate the clavicle before the elbow on the overhead wind-up.
    rotate(B.R_Shoulder, 0.28 * release - 0.17 * turnIn, 0, -0.34 * attack - 0.12 * load)
    rotate(B.L_Shoulder, -0.15 * load, 0, over ? 0.28 * load : 0)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        f = feet[i]
      const lead = s === side
      const foot = B[i ? 'L_Foot' : 'R_Foot']
      const kick =
        air * (i ? 0.08 : 0.58) + (i ? 0 : jumpHeight * 0.6 * windowed(0.065, 0.152, 0.182, 0.29, t))
      const pitch = f.toe + kick * 2.5 + (lead ? 0 : 0.12 * lunge)
      legs[i](
        goal.set(f.localX, ankle + jump + f.lift + kick + pitch * 0.073, f.localZ),
        s * (0.27 + 0.32 * lunge) + pelvis * 0.43,
        0,
        1
      )
      footYaw
        .setFromAxisAngle(axisY, s * (0.15 + 0.26 * lunge) + pelvis * 0.46)
        .multiply(global.setFromAxisAngle(axisX, pitch))
        .multiply(ankleRest[i])
      orient(foot, footYaw)
    }
    update(B.R_UpperArm)
    pos(B.R_UpperArm, shoulder)
    contactKey(contact, over, low, back, service)
    sampleStroke(stroke, name, t, impact)
    const free = 1 - windowed(service ? -1.28 : -0.43, -0.22, 0.21, 0.49, t)
    goal.fromArray(stroke, 6)
    goal.x += free * 0.06 * run * Math.cos(stride)
    goal.y +=
      win * (id === 1 ? 0.68 : 0.39) - 0.26 * loss + free * (0.026 * breath + 0.15 * run * Math.sin(stride))
    if (serve) {
      const hold = 1 - ease(1.14, 1.3, g.t)
      goal.lerp(line.set(contact.x + 0.05, contact.y + 0.026, contact.z - 0.039), hold)
    }
    // The free hand comes down towards the knee.
    goal.y -= (0.36 + 0.02 * breath) * droop
    goal.z += 0.06 * droop
    if (menu) goal.set(0.24 + 0.026 * shift, 1.04 + 0.025 * breath + 0.08 * warm, 0.265)
    if (low && back) {
      const opening = windowed(-0.39, -0.19, 0.21, 0.46, t)
      goal.x += opening * 0.22
      goal.y += opening * 0.13
    }
    arms[1](goal, 0.57, -0.61, -1.15, dt, reset)
    grip.fromArray(stroke)
    grip.y +=
      free * ([-0.025, 0.088, -0.062][id] + 0.013 * breath - 0.09 * run * Math.sin(stride)) +
      0.23 * win -
      0.29 * loss -
      free * 0.27 * droop
    grip.x += free * 0.06 * run * Math.cos(stride)
    dir.fromArray(stroke, 3).normalize()
    if (menu) {
      grip.set(
        -0.356 + 0.021 * shift + 0.069 * warm,
        1.132 + 0.02 * breath + 0.095 * warm,
        0.306 + 0.054 * warm
      )
      dir.set(-0.44 + 0.079 * shift + 0.43 * warm, 0.874, 0.2 + 0.29 * warm).normalize()
    }
    // Bring the racquet around the outside of the elbow as the head
    // accelerates overhead. The lateral arc ends at the exact impact key.
    if (over) {
      dir.x += 0.62 * windowed(-0.1, -0.042, -0.033, 0, t)
      dir.normalize()
    }
    // Choose the roll about the shaft before placing the wrist. Transport
    // the previous roll through straight-arm shots to avoid pole flips.
    const highElbow = over ? windowed(-0.43, -0.2, 0.015, 0.15, t) : 0
    elbow.set(
      -1,
      -0.92 + highElbow * 1.09 + 0.55 * (back ? active : 0),
      -0.58 - 0.59 * highElbow + 0.42 * (back ? active : 0)
    )
    line.subVectors(grip, shoulder)
    const span = Math.max(0.01, line.length())
    line.divideScalar(span)
    // Estimate the forearm plane before solving the exact wrist position.
    const length = Math.max(0.06, span - 0.04)
    const along = (upperLength ** 2 - lowerLength ** 2 + length ** 2) / (2 * length)
    const bend = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2))
    pole.copy(elbow).addScaledVector(line, -elbow.dot(line)).normalize()
    knuckle
      .copy(line)
      .multiplyScalar(span - along)
      .addScaledVector(pole, -bend)
      .normalize()
    if (over) knuckle.lerp(axisY, windowed(-0.103, -0.057, 0.034, 0.098, t))
    knuckle.addScaledVector(dir, -knuckle.dot(dir))
    const edge = knuckle.length()
    if (edge < 1e-5) knuckle.crossVectors(dir, Math.abs(dir.y) < 0.95 ? axisY : axisX)
    knuckle.normalize().applyAxisAngle(dir, menu ? 0.35 : -0.24)
    aimHand
      .setFromRotationMatrix(basis.makeBasis(knuckle, dir, to.crossVectors(knuckle, dir)))
      .multiply(hold.inverse)
    if (!reset) {
      carryHand.setFromUnitVectors(oldDir, dir).multiply(lastHand)
      aimHand.copy(carryHand.rotateTowards(aimHand, 21 * dt * ease(0.02, 0.25, edge)))
    }
    oldDir.copy(dir)
    lastHand.copy(aimHand)
    offset.copy(hold.pivot).applyQuaternion(aimHand)
    wrist.copy(grip).sub(offset)
    const actual = arms[0](wrist, elbow.x, elbow.y, elbow.z, dt, reset)
    wrist.copy(actual)
    // Turn the string bed with the hand, including rapid pronation. Move
    // between bevels during preparation and recovery, never at impact.
    const changeGrip = windowed(-0.44, -0.18, 0.18, 0.47, t)
    const bevel = over ? -119 : low && back ? -58 : back ? 8 : low ? -84 : -76
    const rollGrip = menu ? -74 : -76 + (bevel + 76) * changeGrip
    racketX
      .copy(hold.across)
      .applyQuaternion(aimHand)
      .applyAxisAngle(dir, (rollGrip * Math.PI) / 180)
    racketZ.crossVectors(racketX, dir).normalize()
    bat.quaternion.setFromRotationMatrix(basis.makeBasis(racketX, dir, racketZ))
    orient(B.R_Hand, aimHand)
    for (const f of ['Index', 'Middle', 'Ring', 'Little'])
      for (let j = 1; j <= 3; j++) B['L_' + f + j]?.rotateZ(0.28 + 0.42 * win)
    bat.position.copy(wrist).add(offset)
    error.copy(contact).sub(bat.position).addScaledVector(dir, -0.456)
    const blink = Math.max(0, 1 - Math.abs(((rest + id * 0.66) % 3.6) - 0.12) / 0.08) * (1 - active)
    for (const m of morph) {
      const D = m.morphTargetDictionary,
        I = m.morphTargetInfluences
      if (D.blink != null) I[D.blink] = blink
      if (D.aa != null) I[D.aa] = Math.max(mouth * 0.82, 0.15 * release)
      if (D.oh != null) I[D.oh] = Math.max(mouth * 0.21, Math.max(0.55 * caught, 0.4 * tired * (0.5 + 0.5 * breath)))
      if (D.joy != null) I[D.joy] = menu ? 0.04 : win * 0.62
      if (D.sorrow != null) I[D.sorrow] = 0.49 * loss
      if (D.angry != null) I[D.angry] = 0.28 * active
    }
    arc(state, sign, bat.position, dir, clock, reset || menu, raw)
    group.position.set(state.x, 0, state.z)
    group.rotation.y = slot === 2 ? Math.PI : menu ? -0.26 : 0
    wind.set(-state.vx * 0.17, 0, -state.vz * 0.17)
    // Limit catch-up after a missed XR frame. Never delay the stroke or IK.
    // Still solve every frame. Idle distant cloth uses one step, the
    // partner and anyone reaching or running retain the full substeps.
    const idle = xr && !menu && slot !== 2 && g.mode === 1 && Math.abs(raw) > 0.55 && run < 0.4
    physics.update(Math.min(xr ? 1 / 60 : 0.04, dt), wind, idle)
    return bat
  }
  return {
    root,
    group,
    draw,
    bat,
    onStrings: () =>
      Math.abs(error.dot(racketZ)) < 0.046 &&
      Math.hypot(error.dot(racketX) / 0.113, error.dot(dir) / 0.143) <= 1,
  }
}

export function loadCast(renderer) {
  const ktx = new KTX2Loader().setTranscoderPath('/basis/').setWorkerLimit(2).detectSupport(renderer)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx)
  return Promise.all(
    cast.map(async (name, i) => {
      const { scene } = await loader.loadAsync('/assets/models/' + name + '.glb')
      const athlete = actor(scene, i)
      athlete.detail = await loadLevels(scene, name)
      return athlete
    })
  ).finally(() => ktx.dispose())
}
