import weights from './stroke-jepa.json' with { type: 'json' }
const FEATURES = 9,
  FRAMES = 6
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// Row-major float32, stored once with the app. The EMA teacher stays offline.
export function floats(encoded) {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  return new Float32Array(bytes.buffer)
}
const layers = weights.layers.map(({ n, w, b }) => ({ n, w: floats(w), b: floats(b) }))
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
export class StrokeJEPA {
  constructor() {
    this.input = new Float32Array(FEATURES * FRAMES)
    this.buffers = layers.map((l) => new Float32Array(l.n))
  }
  prepare(frames) {
    const { scale, offset, gain } = weights,
      input = this.input
    for (let j = 0; j < FEATURES; j++) {
      input[j] = (frames[input.length - FEATURES + j] - offset[j]) * scale[j]
      for (let k = j + FEATURES; k < input.length; k += FEATURES)
        input[k] = (frames[k] - frames[k - FEATURES]) * gain[j]
    }
    return input
  }
  infer(frames) {
    let x = this.prepare(frames)
    for (let l = 0; l < layers.length; l++) {
      const y = this.buffers[l]
      linear(layers[l], x, y, l % 2 === 0)
      if (l === 1 || l === 3) normalize(y)
      x = y
    }
    return this.decode(x)
  }
  decode(x) {
    this.depth = clamp(x[2], 1, 6.5)
    this.tempo = clamp(x[3], 0, 1)
    this.x = clamp(x[0], -2.6, 2.6)
    this.uncertainty = 0.05 + Math.log1p(Math.exp(x[1]))
    return this
  }
}
