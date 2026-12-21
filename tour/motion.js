import { clamp, mix } from '../src/flight.js'

// The first three channels locate the grip in metres. The next three give
// the shaft direction. The final three control the balancing hand.
// The contact key is reconstructed for every shot using the actual skeleton.
const ready = [-0.24, 1.08, 0.39, -0.38, 0.83, 0.4, 0.32, 1.05, 0.35]
const overhead = [
  [-0.53, ready],
  [-0.31, [-0.47, 1.46, -0.1, -0.29, 0.86, -0.38, 0.19, 1.61, 0.48]],
  [-0.16, [-0.38, 1.58, -0.22, 0.62, -0.45, -0.64, 0.06, 1.74, 0.36]],
  [-0.078, [-0.32, 1.72, -0.11, 0.29, 0.35, -0.91, 0.13, 1.49, 0.4]],
  [0, null],
  [0.065, [-0.13, 1.59, 0.58, 0.36, -0.19, 0.92, 0.37, 1.11, 0.22]],
  [0.18, [0.23, 1.04, 0.38, 0.56, -0.82, 0.05, 0.55, 1.17, 0.08]],
  [0.32, [0.12, 0.92, 0.35, 0.39, -0.7, 0.55, 0.46, 1.14, 0.22]],
  [0.6, ready],
]
const drive = [
  [-0.42, ready],
  [-0.23, [-0.49, 1.15, 0.08, -0.38, 0.81, -0.39, 0.24, 1.24, 0.43]],
  [-0.095, [-0.51, 1.31, 0.17, -0.89, 0.22, -0.4, 0.15, 1.28, 0.39]],
  [0, null],
  [0.085, [-0.015, 1.26, 0.51, 0.43, 0.15, 0.89, 0.37, 1.19, 0.29]],
  [0.2, [0.2, 1.36, 0.26, 0.64, 0.76, -0.03, 0.52, 1.04, 0.06]],
  [0.44, ready],
]
const backhand = [
  [-0.43, ready],
  [-0.24, [0.1, 1.11, 0.32, 0.55, 0.78, 0.25, 0.46, 1.08, 0.17]],
  [-0.11, [0.28, 1.12, 0.21, 0.78, 0.46, -0.39, 0.54, 1.06, -0.03]],
  [0, null],
  [0.08, [-0.04, 1.24, 0.59, 0.06, 0.28, 0.96, 0.37, 1.11, 0.04]],
  [0.18, [-0.36, 1.36, 0.4, -0.61, 0.76, 0.21, 0.28, 1.14, 0.19]],
  [0.43, ready],
]
const low = [
  [-0.48, ready],
  [-0.28, [-0.44, 0.9, 0.16, -0.92, 0.34, 0.18, 0.36, 1.06, 0.22]],
  [-0.12, [-0.58, 0.68, 0.18, -0.76, -0.57, -0.3, 0.53, 1.14, -0.12]],
  [0, null],
  [0.085, [-0.26, 0.89, 0.61, -0.12, 0.13, 0.98, 0.51, 1.2, -0.075]],
  [0.21, [-0.02, 1.25, 0.48, 0.13, 0.81, 0.57, 0.4, 1.06, 0.07]],
  [0.52, ready],
]
const backLow = [
  [-0.43, ready],
  [-0.23, [0.15, 0.92, 0.34, 0.85, 0.36, 0.25, 0.42, 1.04, 0.16]],
  [-0.1, [0.24, 0.83, 0.32, 0.85, -0.48, -0.13, 0.47, 1, -0.16]],
  [0, null],
  [0.085, [0.01, 0.96, 0.6, 0.38, 0.26, 0.89, 0.39, 1.04, -0.04]],
  [0.22, [-0.21, 1.28, 0.47, -0.23, 0.84, 0.45, 0.29, 1.06, 0.15]],
  [0.48, ready],
]
const serve = [
  [-1.32, ready],
  [-0.89, [-0.22, 0.95, 0.33, 0.7, -0.39, 0.59, -0.13, 1.12, 0.55]],
  [-0.42, [-0.27, 0.97, 0.27, 0.33, -0.38, 0.86, -0.24, 1.12, 0.56]],
  [-0.14, [-0.43, 0.85, 0.06, -0.45, -0.75, 0.46, -0.2, 1.15, 0.53]],
  [0, null],
  [0.15, [-0.11, 1.31, 0.46, 0.14, 0.77, 0.61, 0.37, 1.06, 0.22]],
  [0.48, ready],
]
const actions = { drive, backhand, backLow, low, overhead, serve }
export const ease = (a, b, t) => {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export const windowed = (a, b, c, d, t) => ease(a, b, t) * (1 - ease(c, d, t))

// Unevenly spaced cubic Hermite keys. One derivative across contact, including
// the first frame of the outgoing flight. Limit tangents at direction reversals.
export function sampleStroke(out, name, t, contact) {
  const keys = actions[name] || drive,
    last = keys.length - 1
  if (t <= keys[0][0] || t >= keys[last][0]) {
    out.set(ready)
    return
  }
  let i = 0
  while (keys[i + 1][0] < t) i++
  const a = keys[Math.max(0, i - 1)],
    b = keys[i],
    c = keys[i + 1],
    d = keys[Math.min(last, i + 2)]
  const h = c[0] - b[0],
    u = (t - b[0]) / h,
    v = 1 - u,
    s = u * u * (3 - 2 * u)
  for (let j = 0; j < 9; j++) {
    const x = (a[1] || contact)[j],
      y = (b[1] || contact)[j],
      z = (c[1] || contact)[j],
      w = (d[1] || contact)[j]
    const limit = 2 * Math.abs(z - y)
    const m = (y - x) * (z - y) > 0 ? clamp(((z - x) * h) / (c[0] - a[0]), -limit, limit) : 0
    const n = (z - y) * (w - z) > 0 ? clamp(((w - y) * h) / (d[0] - b[0]), -limit, limit) : 0
    out[j] = mix(y, z, s) + u * v * (v * m - u * n)
  }
}

// A stance foot stays in court coordinates until the next step. Swing feet
// travel towards a predicted landing rather than oscillating in actor space.
const foot = () => ({ x: 0, z: 0, lift: 0, toe: 0, progress: 1, fromX: 0, fromZ: 0, toX: 0, toZ: 0 })
export class Footwork {
  constructor() {
    this.feet = [foot(), foot()]
    this.next = 0
  }
  solve(a, sign, dt, stance, forward, wide, jump, split, canStep) {
    const x = a.x * sign,
      z = a.z * sign,
      dx = a.vx * sign,
      dz = a.vz * sign
    const speed = Math.hypot(dx, dz)
    const reset = this.actor !== a || Math.hypot(x - this.lastX, z - this.lastZ) > 1
    this.actor = a
    this.lastX = x
    this.lastZ = z
    const duration = clamp(0.21 - 0.022 * speed, 0.085, 0.19)
    const lead = canStep ? duration : 0
    const bias = canStep ? clamp(speed * 0.039, 0, 0.16) : 0
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i],
        s = i ? 1 : -1
      f.goalX = x + s * (stance + wide) + dx * lead
      f.goalZ = z + s * forward + dz * lead
      if (reset) {
        f.x = f.goalX
        f.z = f.goalZ
        f.progress = 1
        f.lift = 0
        f.toe = 0
      }
      f.error = Math.hypot(f.goalX - f.x, f.goalZ - f.z)
    }
    if (!reset && dt > 0) {
      const [r, l] = this.feet
      let i = this.next
      // Step out with the leading foot, then catch up with the trailing foot.
      if (r.progress === 1 && l.progress === 1 && Math.abs(dx) > 0.2 && Math.abs(r.error - l.error) < 0.03)
        i = dx > 0 ? 1 : 0
      if (this.feet[i].error < 0.075 || this.feet[1 - i].error > this.feet[i].error + 0.26) i = 1 - i
      const f = this.feet[i]
      if (
        f.progress === 1 &&
        this.feet[1 - i].progress >= 0.49 &&
        f.error > 0.06 + bias &&
        jump < 0.02 &&
        canStep
      ) {
        f.progress = 0
        f.fromX = f.x
        f.fromZ = f.z
        f.toX = f.goalX
        f.toZ = f.goalZ
        f.duration = duration
        f.arc = clamp(f.error * 0.26, 0.033, 0.15)
        this.next = 1 - i
      }
      for (const f of this.feet) {
        if (f.progress >= 1) {
          f.lift = Math.max(0, f.lift - dt * 1.7)
          f.toe = Math.max(0, f.toe - dt * 4)
        }
        if (f.progress < 1) {
          f.progress = clamp(f.progress + dt / f.duration)
          const u = ease(0, 1, f.progress)
          f.x = mix(f.fromX, f.toX, u)
          f.z = mix(f.fromZ, f.toZ, u)
          f.lift = f.arc * Math.sin(f.progress * Math.PI)
          f.toe = f.lift * (1 - f.progress) * 3.8
        }
        if (jump > 0.01 || split > 0.005) {
          const t = clamp(dt * (jump > 0.01 ? 16 : 9))
          f.x = mix(f.x, f.goalX, t)
          f.z = mix(f.z, f.goalZ, t)
          f.lift *= 1 - t
          f.toe *= 1 - t
          f.progress = 1
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i],
        s = i ? 1 : -1
      f.localX = clamp((f.x - x) * s, 0.055, 0.49) * s
      f.localZ = clamp(f.z - z, -0.41, 0.43)
    }
    return this.feet
  }
}
