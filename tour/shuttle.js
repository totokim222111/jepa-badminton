import { clamp, mix, height } from '../src/flight.js'

// Feather shuttle, SI units. Drag is quadratic. A terminal speed of 6.7 m/s
// gives an aerodynamic length of 4.6 m, so a smash leaves the strings fast
// and has lost more than half of its speed by the time it reaches the net.
// The classic build keeps its own solver in src/flight.js.
const g = 9.81
export const drag = g / 6.7 ** 2
export const cork = 0.022
const stride = 0.12
export const depthLimit = 6.42

// Integrate along the path. Steps have a constant arc length, so a flat
// smash and the vertical end of a lob are sampled equally well. Returns the
// height at a horizontal distance. A shuttle that lands earlier returns a
// value below the floor that still grows with speed, which keeps the
// bracketing searches monotone.
const last = { u: 0, t: 0 }
function trace(speed, slope, y, reach, record) {
  let vx = speed / Math.sqrt(1 + slope * slope),
    vy = vx * slope,
    u = 0,
    t = 0
  record?.(0, 0, y, vx, vy)
  for (let i = 0; i < 900; i++) {
    const v = Math.sqrt(vx * vx + vy * vy),
      dt = stride / v
    const mx = vx - drag * v * vx * dt * 0.5,
      my = vy - (drag * v * vy + g) * dt * 0.5
    const m = Math.sqrt(mx * mx + my * my)
    let nu = u + mx * dt,
      ny = y + my * dt,
      nx = vx - drag * m * mx * dt,
      nv = vy - (drag * m * my + g) * dt,
      k = 1
    if (nu >= reach) k = (reach - u) / (nu - u)
    if (y + (ny - y) * k <= cork && ny < y) {
      k = Math.min(k, (y - cork) / (y - ny))
      nu = mix(u, nu, k)
      t += dt * k
      last.u = nu
      last.t = t
      record?.(nu, t, cork, mix(vx, nx, k), mix(vy, nv, k))
      return nu >= reach - 1e-9 ? cork : cork - (reach - nu)
    }
    u = mix(u, nu, k)
    y = mix(y, ny, k)
    vx = mix(vx, nx, k)
    vy = mix(vy, nv, k)
    t += dt * k
    record?.(u, t, y, vx, vy)
    if (k < 1) break
  }
  last.u = u
  last.t = t
  return y
}
// Illinois false position: superlinear on these smooth, monotone curves and
// still bracketed. Returns the side where fn(x) >= 0. The weights steer the
// next guess only; the stopping test always uses the measured value.
function solve(fn, a, b, tolerance, count = 18) {
  let fa = fn(a),
    fb = fn(b)
  if (fa >= 0) return a
  if (!(fb >= 0)) return null
  let wa = Math.max(fa, -50),
    wb = fb
  for (let i = 0, side = 0; i < count && fb > tolerance; i++) {
    let x = (a * wb - b * wa) / (wb - wa)
    if (!(x > a && x < b)) x = (a + b) / 2
    const f = fn(x)
    if (f >= 0) {
      b = x
      fb = wb = f
      if (side === 1) wa /= 2
      side = 1
    } else {
      a = x
      wa = Math.max(f, -50)
      if (side === -1) wb /= 2
      side = -1
    }
  }
  return b
}
function line(from, to) {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    d = Math.hypot(dx, dz)
  const X = dx / d,
    Z = dz / d
  const net = -from.z / Z
  return { X, Z, d, net, tape: height(from.x + net * X) + 0.033 }
}
function bake(from, path, speed, slope, kind) {
  const { X, Z, net, tape } = path,
    frames = []
  trace(speed, slope, from.y, Infinity, (u, t, y, h, vy) =>
    frames.push({ x: from.x + u * X, y, z: from.z + u * Z, t, vx: h * X, vy, vz: h * Z })
  )
  const n = frames.length - 1
  let edge = frames.findIndex((q) => q.z * from.z <= 0)
  let ny = -1,
    crossing = frames[n].t
  if (edge > 0) {
    const a = frames[edge - 1],
      b = frames[edge],
      k = a.z / (a.z - b.z)
    crossing = mix(a.t, b.t, k)
    ny = mix(a.y, b.y, k)
  } else edge = n
  const fault = ny < tape
  function at(t) {
    if (t <= 0) return frames[0]
    if (t >= frames[n].t) return frames[n]
    let l = 0,
      r = n
    while (r - l > 1) {
      const i = (l + r) >> 1
      if (frames[i].t < t) l = i
      else r = i
    }
    const a = frames[l],
      b = frames[r],
      k = (t - a.t) / (b.t - a.t)
    return {
      t,
      x: mix(a.x, b.x, k),
      y: mix(a.y, b.y, k),
      z: mix(a.z, b.z, k),
      vx: mix(a.vx, b.vx, k),
      vy: mix(a.vy, b.vy, k),
      vz: mix(a.vz, b.vz, k),
    }
  }
  // The line call uses the landing point of the path, not the requested one.
  const { x, z } = frames[n]
  return {
    at,
    frames,
    speed,
    slope,
    net: fault,
    crossing,
    end: fault ? crossing : frames[n].t,
    target: { x, z },
    kind,
    ny,
  }
}
// A shot nobody steered: this speed, this angle, wherever it comes down.
export function loose(from, heading, speed, slope, kind) {
  const to = { x: from.x + 6 * Math.sin(heading), z: from.z - 6 * Math.cos(heading) }
  return bake(from, line(from, to), speed, slope, kind)
}
// How far a launch carries, and the speed that carries this angle that far.
export function range(from, speed, slope) {
  trace(speed, slope, from.y, Infinity)
  return last.u
}
export const paceFor = (from, slope, distance) =>
  solve((v) => trace(v, slope, from.y, distance) - cork, 4, 105, 0.006, 24) ?? 105
// Flattest launch that passes the tape by `gap`. Null when the shuttle is
// too slow to get over at any reasonable angle.
const overTape = (speed, y, path, gap) =>
  solve((s) => trace(speed, s, y, path.net) - path.tape - gap, -1.5, 1.6, 0.003)

// A struck flat shot. The swing chooses the launch speed; the contact point
// and the net choose the angle. Low contact cannot take a full-speed smash
// inside the baseline, so the player keeps only the speed that lands in.
export function strike(from, aim, kind, speed, gap, limit = depthLimit) {
  let to = { x: aim.x, z: aim.z },
    v = speed,
    path,
    slope
  for (let pass = 0; pass < 2; pass++) {
    path = line(from, to)
    v = speed
    slope = overTape(v, from.y, path, gap)
    for (let i = 0; slope === null && i < 14; i++) slope = overTape((v *= 1.12), from.y, path, gap)
    if (slope === null) slope = 1.6
    const room = (limit + from.z) / -path.Z
    trace(v, slope, from.y, Infinity)
    if (last.u > room) {
      let lo = Math.min(9, v),
        hi = v
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2,
          s = overTape(mid, from.y, path, gap)
        let far = false
        if (s !== null) {
          trace(mid, s, from.y, Infinity)
          far = last.u > room
        }
        if (far) hi = mid
        else {
          lo = mid
          if (s !== null) slope = s
        }
      }
      v = lo
      slope = overTape(v, from.y, path, gap) ?? slope
      trace(v, slope, from.y, Infinity)
    }
    // Aim at the sideline where this particular shot comes down.
    to = { x: aim.x, z: from.z + last.u * path.Z }
  }
  return bake(from, line(from, to), v, slope, kind)
}
// A shot of a chosen loft through one point: a landing spot on the floor, or
// the height at which the receiver should meet it.
export function arc(from, to, y, kind, loft, gap = 0.12) {
  const path = line(from, to)
  let slope = loft,
    speed = null
  for (let i = 0; i < 9; i++) {
    const s = slope
    speed = solve((v) => trace(v, s, from.y, path.d) - y, 4, 105, 0.006, 24)
    if (speed === null) {
      slope *= 0.84
      continue
    }
    if (trace(speed, slope, from.y, path.net) >= path.tape + gap) break
    slope = slope * 1.16 + 0.09
  }
  return bake(from, path, speed ?? 105, slope, kind)
}
const plane = (f, z) => {
  const j = f.frames.findIndex((q) => q.z >= z)
  if (j < 1) return null
  const a = f.frames[j - 1],
    b = f.frames[j]
  return f.at(mix(a.t, b.t, (z - a.z) / (b.z - a.z)))
}
// Resolve an AI shot against the point at which the player meets it. The
// headset is never translated to chase a shot.
export function deliver(from, x, y, kind, speed, depth, span = 2.9) {
  let f,
    aimX = x
  for (let pass = 0; pass < 3; pass++) {
    const to = { x: aimX, z: depth }
    if (kind === 'smash' || kind === 'drive') {
      const path = line(from, to)
      f = null
      for (let i = 0, v = speed; i < 15 && !f; i++, v *= 0.92) {
        const s = solve((s) => trace(v, s, from.y, path.d) - y, -1.5, 1.2, 0.005)
        if (s === null) break
        if (trace(v, s, from.y, path.net) < path.tape + 0.07) continue
        trace(v, s, from.y, Infinity)
        if (from.z + last.u * path.Z > 6.55) continue
        f = bake(from, path, v, s, kind)
      }
    }
    f ||= arc(from, to, y, kind, { clear: 1.25, lift: 1.62, drop: 0.36, serve: 0.5 }[kind] ?? 0.3)
    if (Math.abs(f.target.x) <= span) break
    aimX *= 0.86
  }
  if (!f.net) f.guide = plane(f, depth)
  return f
}
// Real mistakes: into the tape, past the baseline or past the sideline.
export function stray(from, kind, span, random) {
  const pick = random(),
    side = random() < 0.5 ? -1 : 1
  if (pick < 0.46) {
    const path = line(from, { x: from.x * 0.5, z: 4 })
    const want = path.tape - 0.07 - 0.34 * random(),
      speed = 24 + 12 * random()
    const s = solve((s) => trace(speed, s, from.y, path.net) - want, -1.5, 1.6, 0.004)
    return bake(from, path, speed, s ?? 0, kind)
  }
  if (pick < 0.78) return arc(from, { x: side * random(), z: 6.98 + 0.5 * random() }, cork, kind, 0.95)
  return arc(from, { x: side * (span + 0.2 + 0.35 * random()), z: 4.4 + random() }, cork, kind, 0.42)
}

// After the rally the shuttle is an ordinary light object again. It drops
// off the tape or skids to rest instead of hanging where the point ended.
export function settle(b, dt) {
  const v = Math.hypot(b.vx, b.vy, b.vz),
    k = Math.min(0.9, drag * v * dt)
  let { vx, vy, vz } = b,
    y = b.y
  vx -= vx * k
  vz -= vz * k
  vy -= vy * k + g * dt
  y += vy * dt
  if (y <= cork) {
    y = cork
    vy = vy < -0.9 ? -vy * 0.24 : 0
    const grip = Math.exp(-dt * 9)
    vx *= grip * (vy ? 0.62 : 1)
    vz *= grip * (vy ? 0.62 : 1)
  }
  return { ...b, x: b.x + vx * dt, y, z: b.z + vz * dt, vx, vy, vz }
}
export function endRally(b, net) {
  // The mesh takes nearly all of the forward speed.
  return net
    ? { ...b, vx: b.vx * 0.12, vy: Math.min(0, b.vy * 0.1) - 0.2, vz: -b.vz * 0.035 }
    : { ...b, vx: b.vx * 0.42, vy: -b.vy * 0.26, vz: b.vz * 0.42 }
}
// Racket-head speed (m/s) to launch speed (m/s), before equipment.
export const launchSpeed = {
  smash: (s) => Math.min(118, 7.5 + 3.9 * s),
  drive: (s) => 14 + 1.9 * s,
  drop: (s) => 8.5 + 2.1 * s,
  clear: (s) => 14 + 1.9 * s,
  lift: (s) => 14 + 1.9 * s,
}
export const swingPower = (s) => clamp(1.04 * (1 - Math.exp(-s / 10.5)))
