import { clamp } from '../src/flight.js'
import weights from './stroke-jepa.json' with { type: 'json' }

// Row-major float32, stored once with the app. The EMA teachers stay offline.
export function floats(encoded) {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  return new Float32Array(bytes.buffer)
}
export function linear(layer, x, out, relu) {
  const { w, b, n } = layer
  for (let i = 0, k = 0; i < n; i++) {
    let y = b[i]
    for (let j = 0; j < x.length; j++) y += w[k++] * x[j]
    out[i] = relu ? Math.max(0, y) : y
  }
}
export function normalize(v) {
  let mean = 0,
    variance = 0
  for (let i = 0; i < v.length; i++) mean += v[i]
  mean /= v.length
  for (let i = 0; i < v.length; i++) variance += (v[i] - mean) ** 2
  const inv = 1 / Math.sqrt(variance / v.length + 1e-5)
  for (let i = 0; i < v.length; i++) v[i] = (v[i] - mean) * inv
}
// One sample of the player. Racket, shuttle, gaze, head and free hand share
// a clock. Left-handers are mirrored, and heights are measured from the eyes.
export const CHANNELS = 18,
  HISTORY = 16
export const rate = 36
export function sample(out, body, ball, base, eye, sign) {
  const { head: h, normal: n, look: l, at, free: f } = body
  out[0] = h.x * sign
  out[1] = h.y - eye
  out[2] = h.z - base
  out[3] = n.x * sign
  out[4] = n.y
  out[5] = n.z
  out[6] = ball.x * sign
  out[7] = ball.y - eye
  out[8] = ball.z - base
  out[9] = l ? l.x * sign : 0
  out[10] = l ? l.y : 0
  out[11] = l ? l.z : -1
  out[12] = l ? at.x * sign : 0
  out[13] = l ? at.y - eye : 0
  out[14] = l ? at.z - base : 0
  out[15] = l && f ? (f.x - at.x) * sign : 0
  out[16] = l && f ? f.y - at.y : 0
  out[17] = l && f ? f.z - at.z : 0
  return out
}
const nets = Object.fromEntries(
  Object.entries(weights.nets).map(([name, net]) => [
    name,
    { ...net, layers: net.layers.map(({ n, w, b, f }) => ({ n, f, w: floats(w), b: floats(b) })) },
  ])
)
export const ridge = weights.ridge
export const version = weights.version
// A window holds the newest sample and the change between earlier ones.
class Net {
  constructor(name, extra = 0) {
    const net = nets[name]
    Object.assign(this, net)
    this.input = new Float32Array(this.pick.length * 6 + extra)
    this.buffers = net.layers.map((l) => new Float32Array(l.n))
  }
  window(ring) {
    const { pick, stride, scale, offset, gain, input } = this,
      m = pick.length
    for (let j = 0; j < m; j++) {
      const c = pick[j] + (HISTORY - 1) * CHANNELS
      input[j] = clamp((ring[c] - offset[j]) * scale[j], -6, 6)
      for (let k = 1; k < 6; k++) {
        const later = c - (5 - k) * stride * CHANNELS
        input[k * m + j] = clamp((ring[later] - ring[later - stride * CHANNELS]) * gain[j], -6, 6)
      }
    }
    return input
  }
  run() {
    let x = this.input
    for (let l = 0; l < this.layers.length; l++) {
      const layer = this.layers[l],
        y = this.buffers[l]
      linear(layer, x, y, layer.f === 'relu')
      if (layer.f === 'norm') normalize(y)
      x = y
    }
    return x
  }
}
// The last 140 ms of the racket: where is this swing going?
export class StrokeJEPA extends Net {
  constructor() {
    super('stroke')
  }
  infer(ring) {
    this.window(ring)
    const y = this.run()
    this.x = y[0]
    this.sigma = 0.05 + Math.log1p(Math.exp(y[1]))
    this.depth = y[2]
    this.pace = y[3]
    return this
  }
}
// The last 420 ms of the whole player: what are they about to do?
// `latent` predicts how the body will look a moment later.
export class BodyJEPA extends Net {
  constructor() {
    super('body', 4)
    this.latent = this.buffers.at(-2)
  }
  infer(ring, contact, tracked) {
    const x = this.window(ring)
    x[72] = tracked
    x[73] = contact.x
    x[74] = contact.y
    x[75] = contact.wait
    this.out = this.run()
    return this
  }
}
