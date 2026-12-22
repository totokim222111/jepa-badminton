import * as T from 'three'
import { clamp } from '../src/flight.js'

// Everything here reacts to a contact that has already been decided. Nothing
// pauses the clock, moves the camera or draws a predicted path.

// A tapered ribbon over the last few hundredths of a second of real flight.
// It replaces a one-pixel line, which is close to invisible in a headset.
const tones = {
  smash: [0xff7a3c, 0xff4a6b],
  chance: [0xffd05a, 0xffd05a],
  other: [0x7dffe2, 0x9fd8ff],
}
export function makeTrail(scene) {
  const n = 14
  const positions = new T.BufferAttribute(new Float32Array((n + 1) * 6), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array((n + 1) * 8), 4).setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry(),
    faces = []
  for (let i = 0; i < n; i++) faces.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  geometry.setIndex(faces)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  )
  mesh.name = 'Shuttle trail'
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  const tint = new T.Color(),
    along = new T.Vector3(),
    view = new T.Vector3(),
    lateral = new T.Vector3()
  return {
    mesh,
    draw(g, eye, scale) {
      const f = g.phase === 'flight' && g.flight
      const speed = f ? Math.hypot(g.ball.vx, g.ball.vy, g.ball.vz) : 0
      mesh.visible = speed > 4
      if (!mesh.visible) return
      const mine = !g.incoming
      tint.setHex((f.chance ? tones.chance : tones[f.kind] || tones.other)[mine ? 0 : 1])
      const hot = f.kind === 'smash'
      // Taper to the strings, not to a blunt end, right after the hit.
      const span = Math.min(hot ? 0.085 : 0.055, Math.max(0.004, g.t)),
        alpha = clamp(speed / 30, 0.2, hot ? 0.95 : 0.7),
        half = (hot ? 0.026 : 0.017) * scale
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          p = f.at(Math.max(0, g.t - u * span))
        view.set(p.x - eye.x, p.y - eye.y, p.z - eye.z)
        lateral.crossVectors(along.set(p.vx, p.vy, p.vz), view)
        if (lateral.lengthSq() < 1e-8) lateral.set(1, 0, 0)
        lateral.setLength(half * (1 - u) ** 0.7)
        for (let k = 0; k < 2; k++) {
          const s = k ? 1 : -1
          positions.setXYZ(i * 2 + k, p.x + lateral.x * s, p.y + lateral.y * s, p.z + lateral.z * s)
          colors.setXYZW(i * 2 + k, tint.r, tint.g, tint.b, alpha * (1 - u) ** 1.6)
        }
      }
      positions.needsUpdate = colors.needsUpdate = true
    },
  }
}

// A wave leaves the exact spot on the strings that met the cork, and the
// shaft flexes for a few hundredths of a second. The grip never moves.
export function liveStrings(bat) {
  const material = bat.children[2].material
  const hit = { value: new T.Vector4(0, 0, 1, 0) }
  const tone = { value: new T.Color(0x9dffe9) }
  material.uniforms.hit = hit
  material.uniforms.tone = tone
  material.fragmentShader = material.fragmentShader
    .replace('varying vec2 p;', 'varying vec2 p; uniform vec4 hit; uniform vec3 tone;')
    .replace(
      'gl_FragColor=vec4(tint,alpha*.9);',
      `float d=length(p-hit.xy);
       float wave=exp(-pow((d-hit.z*210.)/(15.+26.*hit.z),2.))*(1.-hit.z);
       float core=exp(-d*d/520.)*pow(max(0.,1.-hit.z*2.4),2.);
       float glow=clamp((wave+core)*hit.w,0.,1.);
       gl_FragColor=vec4(mix(tint,tone,glow),clamp(alpha*.9+glow*(.16+alpha*.6),0.,1.));`
    )
  material.needsUpdate = true
  const flex = new T.Quaternion(),
    axis = new T.Vector3(1, 0, 0),
    forward = new T.Vector3()
  let age = 1,
    power = 0,
    side = 1
  return {
    material,
    strike(o, velocity, q) {
      const [x, y] = o.spot || [0, 0]
      power = o.grade ? clamp(0.35 + o.power * 0.75) : 0.3
      hit.value.set(x * 99, y * 128, 0, power)
      tone.value.setHex(o.grade === 0 ? 0xff9a6b : o.kind === 'smash' ? 0xffc27a : 0x9dffe9)
      side = velocity.dot(forward.set(0, 0, 1).applyQuaternion(q)) > 0 ? -1 : 1
      age = 0
    },
    draw(dt) {
      age += dt
      hit.value.z = clamp(age / 0.24)
      if (age > 0.24) return
      const bend = 0.042 * power * Math.exp(-age * 20) * Math.cos(age * 88)
      bat.quaternion.multiply(flex.setFromAxisAngle(axis, side * bend))
    },
  }
}

// Two short pulses: the hit, then the shaft ringing out. An off-centre hit
// is weak and buzzes longer, so the hand can tell without looking.
export function vibration(o) {
  if (o.grade === 0)
    return [
      [0.34 + 0.18 * o.power, 14],
      [0.17, 64],
    ]
  const crisp = clamp(0.36 + 0.68 * o.power + (o.grade === 2 ? 0.1 : 0))
  return o.kind === 'smash'
    ? [
        [Math.min(1, crisp + 0.16), 28],
        [0.3 + 0.28 * o.power, 46],
      ]
    : [
        [crisp, 14 + 18 * o.power],
        [0.12 + 0.2 * o.power, 26],
      ]
}
