import { Vector3 as V, Quaternion as Q, Euler } from 'three'
import { clamp } from '../src/flight.js'
import { base, spec } from './game.js'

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
export class Swing {
  constructor() {
    this.head = new V()
    this.old = new V()
    this.velocity = new V()
    this.normal = new V()
    this.rot = new Q()
    this.local = new V()
    this.b = new V()
    this.valid = false
    this.age = 0
  }
  sync(grip, s, dt) {
    if (this.length !== s.length || this.size !== s.size) {
      this.length = s.length
      this.size = s.size
      this.dims = spec(s, 0)
      this.valid = false
    }
    this.old.copy(this.head)
    this.head.set(0, this.dims.head, 0).applyQuaternion(grip.q).add(grip.p)
    this.normal.set(0, 0, -1).applyQuaternion(grip.q)
    if (this.normal.z > 0) this.normal.negate()
    if (!this.valid || dt > 0.08 || this.old.distanceTo(this.head) > 0.72) {
      this.velocity.set(0, 0, 0)
      this.old.copy(this.head)
      this.rot.copy(grip.q)
      this.valid = true
    } else
      this.velocity
        .lerp(axis.subVectors(this.head, this.old).multiplyScalar(1 / Math.max(0.004, dt)), 0.72)
        .clampLength(0, 20)
    this.q = grip.q
  }
  sweep(game, prev, dt) {
    const s = game.s,
      b = game.ball,
      g = this.dims
    this.age += dt
    if (this.age >= 1 / 36) {
      this.age %= 1 / 36
      game.observe(this.head, this.normal)
    }
    const speed = this.velocity.length(),
      n = this.normal
    let off = Infinity
    if (
      speed > 0.45 &&
      this.velocity.z < 0.45 &&
      ((game.phase === 'flight' && game.incoming && !game.partnerBall) ||
        game.phase === 'toss' ||
        (game.phase === 'ready' && !game.auto))
    ) {
      const assist = [0.092, 0.044, 0.009][s.space]
      const steps = Math.min(
        36,
        1 + Math.ceil((this.old.distanceTo(this.head) + this.b.copy(prev).distanceTo(b)) / 0.024)
      )
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        this.local.lerpVectors(prev, b, t).sub(this.b.lerpVectors(this.old, this.head, t))
        this.local.applyQuaternion(temp.slerpQuaternions(this.rot, this.q, t).invert())
        const { x, y, z } = this.local
        if (Math.abs(z) < 0.04 + assist)
          off = Math.min(off, Math.hypot(x / (g.rx + 0.021 + assist), y / (g.ry + 0.021 + assist)))
      }
    }
    this.rot.copy(this.q)
    if (off <= 1)
      return game.swing({ speed, nx: n.x, ny: n.y, vx: this.velocity.x, vy: this.velocity.y, off })
    return false
  }
}
