import { Vector3 as V, Quaternion as Q, Euler } from 'three'
import { clamp } from '../src/flight.js'
import { base, spec, help } from './game.js'

const rad = Math.PI / 180,
  axis = new V(),
  temp = new Q()
export const pose = () => ({ p: new V(), q: new Q() })
export function anchor(rig, t) {
  const dir = axis.set(0, 0, -1).applyQuaternion(t.orientation)
  if (Math.hypot(dir.x, dir.z) < 0.05) return false
  rig.rotation.set(0, Math.atan2(dir.x, -dir.z), 0)
  rig.position.copy(t.position).applyQuaternion(rig.quaternion).negate()
  rig.position.y = 0
  rig.position.z += base
  rig.updateMatrixWorld(true)
  return true
}
export function transform(out, t, rig) {
  out.p.copy(t.position).applyMatrix4(rig.matrixWorld)
  out.q.copy(t.orientation).premultiply(rig.quaternion)
  return out
}
export function buttonMenu(source) {
  const buttons = source.gamepad?.buttons
  return !!(
    buttons?.[5]?.pressed ||
    (source.handedness === 'left' &&
      !source.profiles?.includes('meta-quest-touch-pro') &&
      buttons?.[7]?.pressed)
  )
}
const rest = new Q().setFromEuler(new Euler(-1.12, 0, 0))
export function applyGrip(out, raw, g) {
  out.p
    .set(g[0] / 1000, g[1] / 1000, g[2] / 1000)
    .applyQuaternion(raw.q)
    .add(raw.p)
  out.q
    .copy(raw.q)
    .multiply(rest)
    .multiply(temp.setFromEuler(new Euler(g[3] * rad, g[4] * rad, g[5] * rad, 'XYZ')))
  return out
}
export function solveGrip(raw, frozen) {
  const inv = raw.q.clone().invert()
  const p = axis.subVectors(frozen.p, raw.p).applyQuaternion(inv)
  const xyz = p.toArray().map((v) => Math.round(v * 1000))
  if (xyz.some((v) => Math.abs(v) > 350)) return null
  const delta = rest.clone().invert().multiply(inv).multiply(frozen.q)
  const e = new Euler().setFromQuaternion(delta, 'XYZ')
  return xyz.concat([e.x, e.y, e.z].map((v) => Math.round(v / rad)))
}
export function shape(bat, s) {
  const length = s.length / 67.5,
    size = s.size / 100
  // Move hoop vertices around the centre, stretch only the intervening shaft.
  if (bat.userData.dims === length + ':' + size) return
  bat.userData.dims = length + ':' + size
  const geom = bat.children[0].geometry,
    attr = geom.attributes.position
  const raw = (bat.userData.initial ??= attr.array.slice())
  for (let i = 0; i < attr.count; i++) {
    const x = raw[i * 3],
      y = raw[i * 3 + 1],
      z = raw[i * 3 + 2]
    const hoop = i < 101 * 7
    const throat = 456 * length - 128 * size
    attr.setXYZ(
      i,
      hoop ? x * size : x,
      hoop ? (y - 456) * size + 456 * length : y <= 100 ? y : 100 + ((y - 100) * (throat - 100)) / 228,
      z
    )
  }
  attr.needsUpdate = true
  geom.computeBoundingSphere()
  bat.children[2].position.y = 456 * length
  bat.children[2].scale.set(size, size, 1)
}
// Track the whole frame, not just the string bed. Between two samples the
// hand moves in a line while the racket turns about it, so the head follows
// an arc. Testing that arc keeps a full swing solid when a frame is late.
const topSpeed = 45
export class Swing {
  constructor() {
    this.head = new V()
    this.old = new V()
    this.velocity = new V()
    this.normal = new V()
    this.p = new V()
    this.from = new V()
    this.q = new Q()
    this.rot = new Q()
    this.local = new V()
    this.b = new V()
    this.aim = new V()
    this.valid = false
    this.peak = 0
  }
  // dt is real elapsed time. The game clock may be clamped after a hitch,
  // but the hand has kept moving, and its speed must not be overstated.
  sync(grip, s, dt) {
    if (this.length !== s.length || this.size !== s.size) {
      this.length = s.length
      this.size = s.size
      this.dims = spec(s, 0)
      this.valid = false
    }
    this.old.copy(this.head)
    this.from.copy(this.p)
    this.rot.copy(this.q)
    this.p.copy(grip.p)
    this.q.copy(grip.q)
    this.head.set(0, this.dims.head, 0).applyQuaternion(grip.q).add(grip.p)
    this.normal.set(0, 0, -1).applyQuaternion(grip.q)
    if (this.normal.z > 0) this.normal.negate()
    const moved = this.old.distanceTo(this.head)
    if (!this.valid || dt > 0.13 || moved > Math.max(0.72, topSpeed * 1.15 * dt)) {
      this.velocity.set(0, 0, 0)
      this.peak = 0
      this.old.copy(this.head)
      this.from.copy(this.p)
      this.rot.copy(this.q)
      this.valid = true
      return
    }
    const step = Math.max(0.004, dt)
    this.velocity.lerp(axis.subVectors(this.head, this.old).multiplyScalar(1 / step), 0.72).clampLength(0, topSpeed)
    // The hand often slows a frame before the strings meet the shuttle.
    // Remember the last few hundredths of a second of the swing.
    this.peak = Math.max(Math.min(moved / step, topSpeed), this.peak * Math.exp(-dt * 13))
  }
  sweep(game, prev, dt) {
    const s = game.s,
      b = game.ball,
      g = this.dims
    const speed = Math.max(this.velocity.length(), this.peak * 0.96),
      n = this.normal
    if (
      speed <= 0.45 ||
      this.velocity.z >= 0.45 ||
      !(
        (game.phase === 'flight' && game.incoming && !game.partnerBall) ||
        game.phase === 'toss' ||
        (game.phase === 'ready' && !game.auto)
      )
    )
      return false
    const { room } = help(game.skill)
    const steps = Math.min(
      48,
      1 + Math.ceil((this.old.distanceTo(this.head) + this.b.copy(prev).distanceTo(b)) / 0.024)
    )
    let off = Infinity,
      when = 1,
      lx = 0,
      ly = 0
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      this.local
        .lerpVectors(prev, b, t)
        .sub(this.b.lerpVectors(this.from, this.p, t))
        .applyQuaternion(temp.slerpQuaternions(this.rot, this.q, t).invert())
      const x = this.local.x,
        y = this.local.y - g.head
      if (Math.abs(this.local.z) >= 0.04 + room) continue
      const e = Math.hypot(x / (g.rx + 0.021 + room), y / (g.ry + 0.021 + room))
      if (e < off) {
        off = e
        when = t
        lx = x
        ly = y
      }
    }
    if (off > 1) return false
    // Start the outgoing flight where and when the strings met the cork.
    this.b.lerpVectors(prev, b, when)
    // A fast racket turns 20 degrees in a frame. Take the face as it was then.
    n.set(0, 0, -1).applyQuaternion(temp.slerpQuaternions(this.rot, this.q, when))
    if (n.z > 0) n.negate()
    // Off the strings along the face, dragged a little by the swing across it.
    const push = n.dot(this.velocity)
    this.aim.copy(n).multiplyScalar(0.82 * Math.max(push, 0.3)).addScaledVector(this.velocity, 0.18)
    return game.swing({
      aim: this.aim,
      speed,
      nx: n.x,
      ny: n.y,
      vx: this.velocity.x,
      vy: this.velocity.y,
      off,
      at: { x: this.b.x, y: this.b.y, z: this.b.z },
      rest: (1 - when) * dt,
      spot: [clamp(lx / g.rx, -0.86, 0.86), clamp(ly / g.ry, -0.86, 0.86)],
    })
  }
}
