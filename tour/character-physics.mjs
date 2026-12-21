/**
 * Three.js secondary motion for the ten ai-character-sheets final rigs.
 * Construct in bind pose. In the game loop: restore, mixer/IK, update, render.
 * World displacements are converted to metres. No clip names, key tracks or
 * pre-recorded simulation data are used by the solver.
 */
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const sat = (x) => clamp(x, 0, 1)
const smooth = (a, b, x) => {
  const t = sat((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const limit = (x, r) => x / Math.sqrt(1 + (x / r) ** 2)
const tau = Math.PI * 2
const restScalar = () => ({ x: 0, v: 0 })
function spring(s, goal, force, freq, damping, dt) {
  const w = tau * freq
  s.v += ((goal - s.x) * w * w + force) * dt
  s.v /= 1 + 2 * w * damping * dt
  s.x += s.v * dt
}
function constrain(s, lo, hi) {
  if (s.x < lo) {
    s.x = lo
    s.v = Math.max(0, s.v)
  }
  if (s.x > hi) {
    s.x = hi
    s.v = Math.min(0, s.v)
  }
}

export function createCharacterPhysics(T, root, options = {}) {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
    Q = () => new T.Quaternion()
  const nodes = new Map()
  root.traverse((o) => {
    if (o.name) nodes.set(o.name, o)
  })
  const find = (k) => nodes.get(k)
  function bone(k) {
    const b = find(k)
    if (!b) throw Error('Missing rig node: ' + k)
    return b
  }
  const hips = bone('J_Bip_C_Hips'),
    chest = bone('J_Bip_C_UpperChest'),
    head = bone('J_Bip_C_Head')
  const claude = !!find('Sway_Hair_B180_1'),
    gem = !!find('J_Sec_Hair_L_1')
  // Both mobile variants retain the same unused skeleton. Inspect the skin.
  const jacketBone = find('Sway_Jacket_front_left_1')
  let jacket = false
  if (jacketBone)
    root.traverse((o) => {
      if (!o.isSkinnedMesh || jacket) return
      const ix = o.skeleton.bones.indexOf(jacketBone)
      if (ix < 0) return
      const { skinIndex, skinWeight } = o.geometry.attributes
      for (let j = 0; j < skinIndex.count && !jacket; j++)
        for (let c = 0; c < 4; c++)
          if (skinIndex.getComponent(j, c) === ix && skinWeight.getComponent(j, c) > 0) {
            jacket = true
            break
          }
    })
  const kind = claude ? 'claude' : gem ? 'gemhwang' : jacket ? 'chatjip-jacket' : 'chatjip-no-jacket'
  const settings = Object.assign(
    {
      jointFallback: true,
      hair: true,
      skirt: true,
      bust: true,
      jacket: true,
      air: 1,
      hairGain: 1,
      bustGain: 1,
      hemGain: 1,
      clearance: 0,
      teleport: 0.55,
    },
    options,
  )
  const wind = V(),
    temp = V(),
    tmp = V(),
    rot = Q(),
    inv = Q()
  const world = (b, v) => v.setFromMatrixPosition(b.matrixWorld)
  const readQ = (b, q) => q.setFromRotationMatrix(mat.extractRotation(b.matrixWorld))
  const mat = new T.Matrix4()
  root.updateWorldMatrix(true, true)
  let scale = root.getWorldScale(V()).x
  if (!(scale > 1e-6)) throw Error('Use positive uniform scale')
  const initialRoot = root.getWorldQuaternion(Q()).invert()
  const refQ = (b) => Q().multiplyQuaternions(initialRoot, readQ(b, Q()))
  function ref(b) {
    return { b, position: V(), q: Q(), inverse: Q(), bindInv: refQ(b).invert() }
  }
  const H = ref(hips),
    C = ref(chest),
    D = ref(head)
  function sample(f) {
    world(f.b, f.position)
    readQ(f.b, f.q).multiply(f.bindInv)
    f.inverse.copy(f.q).invert()
  }
  for (const f of [H, C, D]) sample(f)
  function local(f, p, out) {
    return out
      .subVectors(p, f.position)
      .multiplyScalar(1 / scale)
      .applyQuaternion(f.inverse)
  }
  function from(f, p, out) {
    return out.copy(p).applyQuaternion(f.q).multiplyScalar(scale).add(f.position)
  }
  function rel(f, b) {
    return local(f, world(b, V()), V())
  }
  function write(a, position, q) {
    // Parents have already been solved in hierarchy order.
    const b = a.b,
      par = b.parent
    readQ(par, inv).invert()
    b.position
      .subVectors(position, world(par, tmp))
      .multiplyScalar(1 / scale)
      .applyQuaternion(inv)
    b.quaternion.multiplyQuaternions(inv, q).normalize()
    b.updateWorldMatrix(false, false)
  }
  const owned = [],
    morphs = []
  function own(name, part) {
    const b = bone(name)
    const a = {
      b,
      part,
      p: b.position.clone(),
      q: b.quaternion.clone(),
      bind: refQ(b),
      saveP: V(),
      saveQ: Q(),
    }
    owned.push(a)
    return a
  }
  function trackMorph(o, name, index) {
    const i = o.morphTargetDictionary?.[name]
    if (i !== undefined) morphs.push({ o, i, index, old: 0 })
  }
  const keys = ['Pleat_front_L', 'Pleat_front_R', 'Pleat_back_L', 'Pleat_back_R']
  root.traverse((o) => {
    if (!o.morphTargetDictionary || o.morphTargetDictionary.Pleat_front_L === undefined) return
    keys.forEach((key, j) => trackMorph(o, key, j))
    // The old sitting shapes also move the panels. Leave unrelated fit sliders alone.
    if (claude) trackMorph(o, 'waistOut', -2)
    for (const name of ['FabricDrape_Native', 'FabricDrape_UAL']) trackMorph(o, name, -1)
  })
  let applied = false,
    fresh = true,
    oldScale = scale,
    frame = 0
  const lastPos = V(),
    lastQ = Q(),
    oldSwitches = {}
  function restore() {
    if (!applied) return
    for (const a of owned) {
      a.b.position.copy(a.saveP)
      a.b.quaternion.copy(a.saveQ)
    }
    for (const a of morphs) a.o.morphTargetInfluences[a.i] = a.old
    applied = false
  }
  function reset() {
    restore()
    fresh = true
    frame = 0
  }
  function save() {
    for (const a of owned) {
      a.saveP.copy(a.b.position)
      a.saveQ.copy(a.b.quaternion)
      if (settings[a.part]) {
        a.b.position.copy(a.p)
        a.b.quaternion.copy(a.q)
      }
    }
    for (const a of morphs) a.old = a.o.morphTargetInfluences[a.i]
    applied = true
  }
  // Acceleration at body-fixed points also includes changes of orientation.
  // Bare humanoid clips do not supply deformation helpers. Keep authored
  // helper poses intact when they are present on a native animation.
  const helpers = []
  for (const side of ['L', 'R']) {
    for (const part of ['UpperLeg', 'LowerLeg', 'LowerArm']) {
      const src = bone('J_Bip_' + side + '_' + part)
      for (const fraction of part === 'LowerArm' ? [0.5] : [0.5, 0.75]) {
        const name =
          part === 'LowerArm' ? 'Finish_Elbow_' + side : 'J_Adj_' + side + '_' + part + 'Fan' + fraction * 100
        if (find(name)) helpers.push({ a: own(name, 'helper'), src, fraction })
      }
    }
  }
  function supportJoints() {
    for (const { a, src, fraction } of helpers) {
      if (Math.abs(a.b.quaternion.dot(a.q)) > 1 - 1e-8) {
        a.b.quaternion.copy(a.q).slerp(src.quaternion, fraction).normalize()
      }
    }
  }
  const sensors = []
  function sensor(f, offset) {
    const s = { f, offset, now: V(), last: V(), vel: V(), acc: V(), delta: V(), local: V() }
    sensors.push(s)
    return s
  }
  function sense(s, dt, snap, smoothing) {
    from(s.f, s.offset, s.now)
    if (snap) {
      s.vel.setScalar(0)
      s.acc.setScalar(0)
    } else if (dt > 0) {
      const v = s.delta
        .subVectors(s.now, s.last)
        .multiplyScalar(1 / (scale * dt))
        .clampLength(0, 14)
      temp
        .subVectors(v, s.vel)
        .multiplyScalar(1 / dt)
        .clampLength(0, 140)
      s.acc.lerp(temp, smoothing)
      s.vel.copy(v)
    }
    s.last.copy(s.now)
    s.local.copy(s.acc).applyQuaternion(s.f.inverse)
  }
  const pelvis = sensor(H, V(0, -0.105, 0)),
    sternum = sensor(C, V(0, 0, 0.096))
  const torso = [],
    cloth = [],
    legs = [],
    arms = []
  // The mesh is already at equilibrium in the upright pose. Only the change
  // in the direction of gravity acts here. Fabric support sets the return
  // period and dissipation, independent of elapsed time or animation phase.
  const load = V()
  // Upper support follows the rib cage quickly. The lower arc is coupled to
  // that support, with its own inertia and a small, damped return stroke.
  const supportHz = claude ? 5.45 : jacket ? 5.25 : gem ? 4.96 : 4.75
  const settleHz = claude ? 4.15 : jacket ? 4.02 : gem ? 3.83 : 3.65
  const damping = claude ? 0.53 : jacket ? 0.50 : gem ? 0.46 : 0.42
  const amplitude = claude ? 0.014 : jacket ? 0.0155 : gem ? 0.017 : 0.019
  const compliance = claude ? 0.72 : jacket ? 0.77 : gem ? 0.81 : 0.86
  for (const [side, sign] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const key = 'J_Sec_' + side + '_Bust',
      main = own(key + '1', 'bust')
    const follow = find(key + '2') ? own(key + '2', 'bust') : null
    torso.push({
      main,
      follow,
      sign,
      s: sensor(C, V(sign * 0.061, gem ? -0.034 : -0.012, gem ? 0.119 : 0.098)),
      x: restScalar(),
      y: restScalar(),
      z: restScalar(),
      bend: restScalar(),
      tip: restScalar(),
      side: restScalar(),
      depth: restScalar(),
    })
    const limb = (name) => bone('J_Bip_' + side + '_' + name)
    legs.push({ top: limb('UpperLeg'), knee: limb('LowerLeg'), u: V(), v: V(), dir: V(), sign })
    arms.push({ top: limb('UpperArm'), mid: limb('LowerArm'), end: limb('Hand'), u: V(), v: V(), w: V() })
    if (jacket) {
      const suffix = sign > 0 ? 'left' : 'right'
      for (const [name, gain] of [
        ['front_' + suffix + '_1', 0.4],
        ['front_' + suffix + '_2', 0.6],
        ['back_' + suffix + '_1', 0.82],
        ['edge_' + suffix + '_1', 0.58],
      ]) {
        const key = 'Sway_Jacket_' + name
        if (find(key))
          cloth.push({
            a: own(key, 'jacket'),
            leg: legs[legs.length - 1],
            gain,
            back: name.startsWith('back'),
            side: name.startsWith('edge'),
            s: restScalar(),
          })
      }
    }
  }
  function softTissue(dt, snap) {
    for (const b of torso) {
      const a = b.s.local,
        c = sternum.local
      if (snap) {
        for (const s of [b.x, b.y, b.z, b.bend, b.tip, b.side, b.depth]) s.x = s.v = 0
      }
      // Both sides share trunk acceleration but see different torque in a turn.
      const ay = 0.54 * c.y + 0.46 * a.y - load.y
      const az = 0.54 * c.z + 0.46 * a.z - load.z
      const ax = a.x - load.x
      const drive = -compliance * (ay + 0.10 * az)
      spring(b.x, 0, -0.36 * ax, supportHz + 0.7, 0.80, dt)
      spring(b.y, 0, drive, supportHz, 0.72, dt)
      spring(b.z, 0, -0.39 * az + 0.08 * ay, supportHz + 0.6, 0.77, dt)
      // Absolute chest-space targets. No keyed delay, gravity offset at
      // rest or frame-history buffer. Substeps are at most 1/120 second.
      spring(b.tip, 1.46 * b.y.x, 0.34 * drive, settleHz, damping, dt)
      spring(b.side, 1.24 * b.x.x, -0.105 * ax, settleHz + 0.72, 0.64, dt)
      spring(b.depth, 1.23 * b.z.x - 0.13 * b.tip.x, -0.15 * az, settleHz + 0.65, 0.64, dt)
      spring(b.bend, b.tip.x * 2.5, 0, 9.0, 0.86, dt)
    }
  }
  const euler = new T.Euler()
  const lower = V(), upper = V()
  function writeTorso() {
    const gain = clamp(settings.bustGain, 0, 1.6)
    for (const b of torso) {
      const a = b.main
      const y = b.tip.x * gain
      lower.set(
        limit(b.side.x * gain, 0.0065),
        limit(y, y < 0 ? amplitude : 0.87 * amplitude),
        limit(b.depth.x * gain, 0.0075),
      )
      upper.set(
        limit(b.x.x * gain, 0.004),
        limit(b.y.x * gain, amplitude * 0.52),
        limit(b.z.x * gain, 0.0045),
      )
      // Old one-joint game assets still have a bounded response.
      if (!b.follow) upper.lerp(lower, 0.72)
      a.b.position.copy(a.p).add(temp.copy(upper).applyQuaternion(C.bindInv))
      euler.set(-limit(b.bend.x * gain, 0.042), upper.x * 2.4, b.sign * upper.y * 0.68)
      rot.setFromEuler(euler)
      a.b.quaternion.copy(C.bindInv).multiply(rot).multiply(a.bind)
      a.b.updateWorldMatrix(false, false)
      if (b.follow) {
        // The child already inherits its parent's displacement. Apply only
        // the residual in its current parent frame, including turn and pitch.
        temp.subVectors(lower, upper).applyQuaternion(C.q).applyQuaternion(readQ(a.b, inv).invert())
        b.follow.b.position.copy(b.follow.p).add(temp)
      }
    }
  }
  function coat(dt, snap) {
    for (const c of cloth) {
      const l = c.leg
      const lift = smooth(0.035, 0.355, l.v.z - l.u.z)
      if (snap) c.s.x = c.s.v = 0
      spring(c.s, 0, -pelvis.local.z * 0.56 + 0.5 * airH.z, 3.7, 0.65, dt)
      const swing = limit(c.s.x, 0.012)
      const direction = c.back ? -1 : 1
      temp
        .set(
          l.sign * (0.006 * lift + 0.32 * Math.abs(swing)),
          (c.back ? 0.006 : 0.038) * lift + Math.abs(swing) * 0.35,
          direction * (c.side ? 0.006 : 0.017) * lift + swing,
        )
        .multiplyScalar(c.gain)
      temp.applyQuaternion(H.q).applyQuaternion(readQ(c.a.b.parent, inv).invert())
      c.a.b.position.copy(c.a.p).add(temp)
    }
  }

  // Hair is a set of light, inextensible guides. Simulate offsets in the
  // attachment frame, project against the body, then transport the joint frames.
  const hair = []
  const neck = bone('J_Bip_C_Neck')
  const headAt = V(),
    neckAt = V(),
    chestAt = V(),
    backAt = V(),
    lowAt = V()
  function lock(names, f, style) {
    const roots = names.filter(find).map((name) => own(name, 'hair'))
    if (!roots.length) return
    const bob = style === 'bob',
      short = style === 'fringe',
      front = style === 'front'
    const pts = roots.map((a) => rel(f, a.b))
    if (bob || short || style === 'tail')
      pts.push(
        pts[pts.length - 1].clone().add(V(0, bob ? -0.132 : short ? -0.042 : -0.065, bob ? -0.012 : 0)),
      )
    const parts = []
    for (let j = 0; j < pts.length; j++) {
      const rest = pts[j],
        delta = j ? rest.clone().sub(pts[j - 1]) : V()
      parts.push({
        a: roots[j],
        p: V(),
        rest,
        delta,
        length: delta.length(),
        sensor: sensor(f, rest),
        offset: V(),
        vel: V(),
        travel: V(),
        anchor: V(),
        dir: V(),
        target: V(),
      })
    }
    const baseHz = bob ? 4.5 : short ? 6.1 : front ? 4.45 : style === 'tail' ? 3.9 : 3.4
    const range = bob ? 0.027 : short ? 0.008 : front ? 0.031 : style === 'tail' ? 0.072 : 0.154
    hair.push({ f, parts, bob, short, front, baseHz, range, gravity: V(), air: V(), turn: V(), bend: Q() })
  }
  if (claude) {
    for (const id of ['B180', 'L152', 'R152', 'L124', 'R124', 'L96', 'R96', 'L42', 'R42']) {
      lock(
        [1, 2, 3, 4, 'end'].map((i) => 'Sway_Hair_' + id + '_' + i),
        C,
        id.endsWith('42') ? 'front' : 'back',
      )
    }
  } else if (gem) {
    for (const s of ['L', 'R']) {
      lock(
        [1, 2, 3, 4].map((i) => 'J_Sec_Hair_' + s + '_' + i),
        D,
        'tail',
      )
      lock(
        [1, 2, 3].map((i) => 'J_Sec_Side_' + s + '_' + i),
        D,
        'fringe',
      )
    }
    for (const s of ['L', 'C', 'R'])
      lock(
        [1, 2].map((i) => 'J_Sec_Bang_' + s + '_' + i),
        D,
        'fringe',
      )
  } else for (const id of ['L', 'R', 'Back']) lock(['Finish_Bob_' + id], D, 'bob')
  const seg = V(),
    sep = V()
  function outside(p, a, b, r) {
    seg.subVectors(b, a)
    sep.subVectors(p, a)
    sep.addScaledVector(seg, -sat(sep.dot(seg) / Math.max(1e-10, seg.lengthSq())))
    const d2 = sep.lengthSq(), radius = r * scale
    if (d2 >= radius * radius || d2 <= 1e-14) return false
    p.addScaledVector(sep, radius / Math.sqrt(d2) - 1)
    return true
  }
  const turn = Q(),
    swing = Q(),
    follow = Q(),
    current = V()
  function hairForces(dt, snap) {
    for (const g of hair) {
      const f = g.f,
        parts = g.parts
      // Some of Claude's long guides are parented to the upper chest. A
      // fraction of neck rotation carries the roots and excites their tips.
      if (f === C) {
        follow.copy(C.inverse).multiply(D.q)
        g.bend.identity().slerp(follow, g.front ? 0.22 : 0.31)
      } else g.bend.identity()
      g.air.copy(wind).applyQuaternion(f.inverse).multiplyScalar(settings.air)
      g.gravity.set(0, -9.81, 0).applyQuaternion(f.inverse)
      g.gravity.y += 9.81
      for (let j = 0; j < parts.length; j++) {
        const b = parts[j],
          r = j / (parts.length - 1)
        const stiff = tau * (g.baseHz - (g.short ? 0.5 : 1.05) * r)
        const prev = parts[j - 1],
          s = b.sensor
        if (snap) {
          b.offset.setScalar(0)
          b.vel.setScalar(0)
        }
        if (f === C) {
          g.turn.subVectors(b.rest, parts[0].rest).applyQuaternion(g.bend).sub(b.rest).add(parts[0].rest)
          g.turn.clampLength(0, g.front ? 0.013 : 0.057)
        } else g.turn.setScalar(0)
        if (j) {
          // Increasing drag and lag towards the tip. No forced oscillation at rest.
          const force = b.travel.copy(s.local).multiplyScalar(-(0.38 + 0.44 * r))
          force.addScaledVector(g.gravity, 0.78).addScaledVector(g.air, (g.short ? 0.42 : 1.8) * r)
          force.multiplyScalar(clamp(settings.hairGain, 0, 1.8))
          force.addScaledVector(b.offset, -stiff * stiff).addScaledVector(prev.offset, stiff * stiff * 0.48)
          b.vel.addScaledVector(force, dt).multiplyScalar(1 / (1 + dt * stiff * (g.short ? 1.45 : 1.03)))
          b.offset.addScaledVector(b.vel, dt).clampLength(0, g.range * (0.14 + 0.86 * r))
        }
        b.anchor.copy(b.rest).add(g.turn).add(b.offset)
        from(f, b.anchor, b.p)
        if (!prev) continue
        const len = b.length * scale
        if (len < 1e-6) continue
        for (let rep = 0; rep < 3; rep++) {
          b.dir.subVectors(b.p, prev.p).normalize()
          b.p.copy(prev.p).addScaledVector(b.dir, len)
          if (g.short || g.bob) break
          let corrected = f === D && outside(b.p, headAt, neckAt, 0.107)
          corrected = outside(b.p, neckAt, chestAt, g.front ? 0.1 : 0.117) || corrected
          corrected = outside(b.p, chestAt, backAt, g.front ? 0.138 : 0.151) || corrected
          corrected = outside(b.p, backAt, lowAt, 0.148) || corrected
          for (const arm of arms) {
            corrected = outside(b.p, arm.u, arm.v, g.front ? 0.064 : 0.079) || corrected
            corrected = outside(b.p, arm.v, arm.w, 0.062) || corrected
          }
          if (!corrected) break
        }
        // Limit the correction at a deep body overlap rather than tearing the lock.
        b.dir.subVectors(b.p, prev.p).normalize()
        b.p.copy(prev.p).addScaledVector(b.dir, len)
        local(f, b.p, current).sub(b.rest).sub(g.turn)
        if (dt > 0 && !snap)
          b.vel.addScaledVector(temp.subVectors(current, b.offset), 0.42 / dt).clampLength(0, 3.5)
        b.offset.copy(current).clampLength(0, g.range * (0.2 + 0.95 * r))
      }
    }
  }
  function writeHair() {
    for (const g of hair) {
      const rows = g.parts,
        f = g.f
      swing.identity()
      for (let j = 0; j < rows.length; j++) {
        const b = rows[j],
          child = rows[j + 1]
        if (!b.a) continue
        if (child && child.length > 1e-6) {
          temp.copy(child.delta).normalize().applyQuaternion(f.q)
          current.subVectors(child.p, b.p).normalize()
          swing.setFromUnitVectors(temp, current)
          const mx = g.short ? 0.135 : g.bob ? 0.21 : g.front ? 0.36 : 0.65
          const angle = 2 * Math.acos(clamp(swing.w, -1, 1))
          if (angle > mx) swing.slerp(turn.identity(), 1 - mx / angle)
        }
        rot.copy(swing).multiply(f.q).multiply(b.a.bind)
        write(b.a, b.p, rot)
      }
    }
  }

  // Four rings, 24 columns on the real skin. Angular coordinates keep cloth
  // from collapsing as a horizontal thigh swings through its rest position.
  const rings = [[], [], [], []],
    panels = [],
    pleats = keys.map(restScalar)
  const airH = V(),
    gravity = V(),
    wave = new Float64Array(96)
  if (find('J_Sec_Skirt_00_1')) {
    for (let i = 0; i < 24; i++) {
      const title = String(i).padStart(2, '0')
      const cells = []
      for (let j = 0; j < 4; j++) {
        const a = own('J_Sec_Skirt_' + title + '_' + (j + 1), 'skirt'),
          p = rel(H, a.b)
        const cell = { a, p, j, s: restScalar(), floor: 0, angle: 0, point: V(), pos: V(), bindDir: V() }
        rings[j].push(cell)
        cells.push(cell)
      }
      const hem = 'Hem_' + title
      if (find(hem)) own(hem, 'skirt')
      const low = cells[3].p,
        high = cells[0].p
      // Front panels slide predominantly forwards. The sides can pivot out
      // when a leg abducts, without dragging the entire front with them.
      const e = V(low.x * 0.64, 0, (low.z - 0.009) * 1.23).normalize()
      const side = V(-e.z, 0, e.x)
      const pivot = V(high.x - e.x * 0.029, high.y + 0.071, high.z - e.z * 0.029)
      for (const b of cells) {
        b.height = pivot.y - b.p.y
        b.lever = temp.subVectors(b.p, pivot).dot(e)
        b.bindDir.subVectors(cells[Math.min(b.j + 1, 3)].p, cells[Math.max(b.j - 1, 0)].p).normalize()
      }
      panels.push({ cells, e, side, pivot, i, twist: restScalar() })
    }
  }
  function place(panel, b, phi, out) {
    const co = Math.cos(phi),
      si = Math.sin(phi)
    const radial = b.height * si + b.lever * (co - 1)
    out.copy(b.p).addScaledVector(panel.e, radial)
    out.y += b.height * (1 - co) + b.lever * si
    return out
  }
  function legPlane(l) {
    local(H, world(l.top, temp), l.u)
    local(H, world(l.knee, temp), l.v)
    l.dir.subVectors(l.v, l.u)
    l.len = Math.max(0.05, l.dir.length())
    l.dir.multiplyScalar(1 / l.len)
    l.h = Math.hypot(l.dir.x, l.dir.z)
    l.x = l.dir.x / (l.h || 1)
    l.z = l.dir.z / (l.h || 1)
    l.c = -l.dir.y
  }
  // Signed distance to a tapered thigh in the sagittal plane of that leg.
  // The upper half-space prevents tunnelling when stepping or seeking into a kick.
  function gap(p, l) {
    const x = p.x - l.u.x,
      y = p.y - l.u.y,
      z = p.z - l.u.z
    const along = x * l.x + z * l.z
    const axial = l.h * along - l.c * y
    const lateral = x * l.z - z * l.x
    const radius =
      (gem ? 0.119 : 0.132) -
      (gem ? 0.029 : 0.023) * sat(axial / l.len) +
      clamp(settings.clearance, -0.008, 0.025)
    const height = l.h * y + l.c * along
    const edge = Math.max(0, -axial, axial - l.len)
    const d = Math.sqrt(lateral * lateral + edge * edge)
    // Round the capsule edge: a continuous separation from a sideways
    // panel even as the leg moves across the sagittal midline.
    if (height >= 0) return Math.sqrt(d * d + height * height) - radius
    return d - radius + height * smooth(radius + 0.078, radius - 0.026, d)
  }
  const probe = V()
  function barrier(b, col, l) {
    const align = col.e.x * l.x + col.e.z * l.z
    if (l.h < 0.035 || align < 0.03) return 0
    if (gap(b.p, l) >= 0) return 0
    let lo = 0,
      hi = 1.66
    for (let j = 0; j < 8; j++) {
      const x = (lo + hi) * 0.5
      if (gap(place(col, b, x, probe), l) < 0) lo = x
      else hi = x
    }
    return hi * smooth(0.03, 0.51, align) * smooth(0.025, 0.51, l.h)
  }
  function support() {
    for (const col of panels) {
      let peak = 0
      for (const b of col.cells) {
        b.floor = Math.max(barrier(b, col, legs[0]), barrier(b, col, legs[1]))
        // A compressed top link should not lever up an entire strip.
        if (b.j === 0) b.floor *= 0.22 + 0.78 * smooth(0.59, 0.98, Math.max(legs[0].h, legs[1].h))
        peak = Math.max(peak, b.floor)
      }
      // Share loads along a strip. Keep slack on the unloaded half.
      for (const b of col.cells) b.floor = Math.max(b.floor, peak * (0.4 + 0.155 * b.j))
    }
    // Bound the shear between neighbouring pleats. Unilateral projection
    // displaces a free neighbour, never lowers an already supported panel.
    for (let k = 0; k < 5; k++) {
      let changed = false
      for (const b of rings)
        for (let i = 0; i < 24; i++) {
          const a = b[i],
            L = b[(i + 23) % 24],
            R = b[(i + 1) % 24]
          const x = Math.max(L.floor, R.floor)
          const next = x - (0.16 + 0.035 * a.j)
          if (next > a.floor) {
            a.floor = next
            changed = true
          }
        }
      if (!changed) break
    }
    for (const col of panels) {
      const e = col.e
      col.acc = pelvis.local.dot(e)
      col.flow = airH.dot(e)
      col.gravity = gravity.dot(e)
      col.shear = airH.dot(col.side) - pelvis.local.dot(col.side) * 0.36
    }
  }
  function solveSkirt(dt, snap) {
    const softness = gem ? 1.09 : 0.95,
      gain = clamp(settings.hemGain, 0, 1.75)
    for (const col of panels) {
      const i = col.i
      if (snap) col.twist.x = col.twist.v = 0
      spring(col.twist, 0, col.shear * 0.8, gem ? 3.05 : 3.65, 0.61, dt)
      constrain(col.twist, -0.022, 0.022)
      for (const b of col.cells) {
        const j = b.j,
          r = (j + 1) * 0.25,
          ring = rings[j]
        if (snap) {
          b.s.x = b.floor
          b.s.v = 0
        }
        const left = ring[(i + 23) % 24],
          right = ring[(i + 1) % 24]
        const down = col.cells[Math.min(j + 1, 3)],
          above = col.cells[Math.max(j - 1, 0)]
        // Angular spring lattice. Angular inertia scales with distance to the belt.
        const bend = left.s.x + right.s.x - 2 * b.s.x
        const seam = above.s.x + down.s.x - 2 * b.s.x
        const impulse = (col.gravity * 0.67 - col.acc * 0.64 + col.flow * 1.65 + 0.3 * pelvis.local.y) * r * r
        wave[j * 24 + i] = bend * 192 + seam * 230 + (gain * impulse) / Math.max(0.13, b.height)
      }
    }
    for (const col of panels)
      for (const b of col.cells) {
        const j = b.j,
          r = (j + 1) * 0.25
        const hz = (5.3 - 0.75 * j) / softness
        const tension = Math.max(0, b.floor - 0.026)
        const prev = b.s.x
        spring(b.s, tension, wave[j * 24 + col.i], hz, 0.63 - 0.075 * j, dt)
        // Impact transfers a bounded outward velocity, allowing the hem to
        // coast briefly after the thigh starts moving back down.
        if (b.s.x < b.floor && dt > 0) {
          b.s.v = Math.max(b.s.v, Math.min(4.7, Math.max(0, (b.floor - prev) / dt) * r * 0.6))
          b.s.x = b.floor
        }
        constrain(b.s, b.floor > 0 ? b.floor : -0.047 * r, 1.74)
        b.s.v = clamp(b.s.v, -9, 9)
        b.angle = b.s.x
      }
    for (let i = 0; i < 4; i++) {
      const l = legs[i % 2],
        sign = i < 2 ? 1 : -1
      let localPress = 0
      for (const col of panels) {
        const d = col.cells[3]
        const x = smooth(-0.05, 0.12, d.p.x * l.sign) * smooth(-0.02, 0.14, d.p.z * sign)
        localPress = Math.max(localPress, (d.floor * 0.95 + Math.abs(d.s.v) * 0.061) * x)
      }
      const s = pleats[i],
        target = sat(localPress + 0.18 * Math.max(0, l.dir.z * sign))
      if (snap) {
        s.x = target
        s.v = 0
      }
      spring(s, target, 0, 5.2, 0.6, dt)
      constrain(s, 0, 1)
    }
  }
  const aim = V()
  function writeSkirt() {
    for (const col of panels) {
      const cells = col.cells
      for (const b of cells) {
        const r = (b.j + 1) * 0.25
        // Transverse tension rounds the outline of a lifted thigh.
        const ring = rings[b.j]
        const adj = ring[(col.i + 1) % 24].angle + ring[(col.i + 23) % 24].angle
        const a = Math.max(b.floor, b.angle * 0.61 + adj * 0.195)
        place(col, b, a, b.pos)
        b.pos.addScaledVector(col.side, col.twist.x * r * r * (1 - 0.64 * sat(b.floor)))
        from(H, b.pos, b.point)
      }
      for (const b of cells) {
        const n = b.j
        aim.subVectors(cells[Math.min(n + 1, 3)].pos, cells[Math.max(n - 1, 0)].pos).normalize()
        swing.setFromUnitVectors(b.bindDir, aim)
        rot.copy(H.q).multiply(swing).multiply(b.a.bind)
        write(b.a, b.point, rot)
      }
    }
    for (const m of morphs)
      m.o.morphTargetInfluences[m.i] =
        m.index === -2 ? m.old + Math.max(0, 1 - m.old) * 0.34 : m.index < 0 ? 0 : pleats[m.index].x
  }

  // The renderer will perform the full skin traversal. Here we only read
  // the torso, colliders and parents of the procedural chains. The chain
  // writer refreshes each solved child in order, including skirt and hair.
  const anchors = new Set()
  function requireNode(b) {
    if (!b || b === root || anchors.has(b)) return
    requireNode(b.parent)
    anchors.add(b)
  }
  if (settings.rendererUpdatesSkin) {
    for (const b of [hips, chest, neck, head]) requireNode(b)
    for (const arm of arms) requireNode(arm.end)
    for (const l of legs) requireNode(l.knee)
    const driven = new Set(owned.map(a => a.b))
    for (const a of owned) if (!driven.has(a.b.parent)) requireNode(a.b.parent)
  }
  const parts = ['hair', 'bust', 'skirt', 'jacket']
  function update(dt, windVelocity, idle = false) {
    if (!(Number.isFinite(dt) && dt >= 0)) throw Error('dt must be elapsed seconds')
    if (applied) throw Error('Call physics.restore() before mixer/IK, then physics.update(dt)')
    if (windVelocity) wind.copy(windVelocity)
    save()
    if (settings.jointFallback) supportJoints()
    root.updateWorldMatrix(true, !settings.rendererUpdatesSkin)
    for (const b of anchors) b.updateWorldMatrix(false, false)
    scale = temp.setFromMatrixScale(root.matrixWorld).x
    if (!Number.isFinite(scale) || scale < 1e-6) {
      restore()
      fresh = true
      return
    }
    for (const f of [H, C, D]) sample(f)
    let snap =
      fresh ||
      dt > 0.125 ||
      lastPos.distanceTo(H.position) > settings.teleport * scale ||
      lastQ.angleTo(H.q) > 1.7 ||
      Math.abs(scale / oldScale - 1) > 0.05
    for (const p of parts) {
      if (oldSwitches[p] !== settings[p]) snap = true
      oldSwitches[p] = settings[p]
    }
    lastPos.copy(H.position)
    lastQ.copy(H.q)
    oldScale = scale
    fresh = false
    const elapsed = snap ? 0 : dt
    const smoothing = 1 - Math.exp(-42 * elapsed)
    for (const s of sensors) sense(s, elapsed, snap, smoothing)
    world(head, headAt)
    world(neck, neckAt)
    world(chest, chestAt)
    from(C, temp.set(0, -0.135, -0.021), backAt)
    from(H, temp.set(0, 0.032, -0.015), lowAt)
    for (const l of legs) legPlane(l)
    for (const a of arms) {
      world(a.top, a.u)
      world(a.mid, a.v)
      world(a.end, a.w)
    }
    airH.copy(wind).applyQuaternion(H.inverse).multiplyScalar(settings.air)
    gravity.set(0, -9.81, 0).applyQuaternion(H.inverse)
    load.set(0, -9.81, 0).applyQuaternion(C.inverse)
    load.y += 9.81
    load.clampLength(0, 9.81)
    if (settings.skirt && panels.length) support()
    const steps = Math.max(1, Math.ceil(elapsed * (idle ? 60 : 120) - 1e-6)),
      h = elapsed / steps
    for (let j = 0; j < steps; j++) {
      if (settings.bust) softTissue(h, snap)
      if (settings.hair) hairForces(h, snap)
      if (settings.jacket && jacket) coat(h, snap)
      if (settings.skirt && panels.length) solveSkirt(h, snap)
    }
    if (settings.bust) writeTorso()
    if (settings.hair) writeHair()
    if (settings.skirt && panels.length) writeSkirt()
    if (!settings.rendererUpdatesSkin) root.updateMatrixWorld(true)
    frame++
  }
  function dispose() {
    reset()
    root.updateMatrixWorld(true)
  }
  return {
    kind,
    settings,
    wind,
    restore,
    reset,
    update,
    dispose,
    get frame() {
      return frame
    },
    counts: { hair: hair.length, skirt: panels.length * 4, bust: torso.length, jacket: cloth.length },
  }
}
