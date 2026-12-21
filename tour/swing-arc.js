import * as T from 'three'
import { clamp } from '../src/flight.js'

// The ribbon consists of previous actual rim positions. There is no predicted
// arc or billboard. A strict time window makes the effect independent of fps.
export function makeArc(group, id) {
  const count = 9,
    life = 0.075
  const positions = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(count * 8), 4).setUsage(T.DynamicDrawUsage)
  const tint = new T.Color([0x75faff, 0xffc142, 0xb5eaff][id])
  const geometry = new T.BufferGeometry(),
    faces = []
  for (let i = 2; i < count * 2; i += 2) faces.push(i - 2, i - 1, i, i - 1, i + 1, i)
  geometry.setIndex(faces)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const material = new T.MeshBasicMaterial({
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexColors: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const strip = new T.Mesh(geometry, material)
  strip.name = 'Swing'
  strip.frustumCulled = false
  strip.visible = false
  group.add(strip)
  const trace = Array.from({ length: count }, () => ({ t: -100, p: new T.Vector3(), dir: new T.Vector3() }))
  const offset = new T.Vector3(),
    point = new T.Vector3()
  let index = 0,
    n = 0
  return (a, sign, grip, dir, clock, reset, t) => {
    if (reset || t < -0.14 || t > 0.24) {
      strip.visible = false
      n = 0
      return
    }
    if (n && clock === trace[index].t) return
    offset.set(a.x * sign, 0, a.z * sign)
    const prev = trace[index]
    index = (index + 1) % count
    const slot = trace[index]
    slot.t = clock
    slot.p.copy(grip).addScaledVector(dir, 0.456).add(offset)
    slot.dir.copy(dir)
    n = Math.min(n + 1, count)
    const dt = clock - prev.t
    if (n < 2 || dt <= 0 || dt > 0.085) {
      n = 1
      strip.visible = false
      return
    }
    const speed = slot.p.distanceTo(prev.p) / dt
    const alpha = clamp((speed - 2.2) * 0.031, 0, 0.32)
    strip.visible = alpha > 0.01
    if (!strip.visible) return
    let i = 0
    for (; i < n; i++) {
      const q = trace[(index - i + count) % count]
      const u = clamp(1 - (clock - q.t) / life)
      point.subVectors(q.p, offset)
      for (let j = 0; j < 2; j++) {
        const d = (j ? 1 : -1) * 0.076 * u
        positions.setXYZ(i * 2 + j, point.x + q.dir.x * d, point.y + q.dir.y * d, point.z + q.dir.z * d)
        colors.setXYZW(i * 2 + j, tint.r, tint.g, tint.b, alpha * u * u * (j ? 1 : 0.12))
      }
      if (!u) {
        i++
        break
      }
    }
    geometry.setDrawRange(0, Math.max(0, i - 1) * 6)
    positions.needsUpdate = colors.needsUpdate = true
  }
}
