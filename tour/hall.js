import * as T from 'three'
import { size, bands } from './hall-atlas.js'

// The arena as real geometry: two tiers, a walkway, a ribbon board and a roof.
// One texture and one draw call. Being at true distances, it holds still when
// the head moves and keeps its proportions in every direction.
const pi = Math.PI
// Half extents of the hall floor and the radius of its corners.
const X = 12.4,
  Z = 13.75,
  R = 7.5
// Straight runs and corner wedges, each its own block of seats. A block knows
// its middle, so seats fan out from there and the stairs hide the joins.
function blocks() {
  const list = []
  const straight = (x, z, dx, dz, nx, nz, length, n) => {
    for (let i = 0; i < n; i++) {
      const from = -length / 2 + (length * i) / n,
        to = from + length / n
      list.push((u, out) => {
        const s = from + (to - from) * u
        return [x + dx * s + nx * out, z + dz * s + nz * out, s - (from + to) / 2]
      })
    }
  }
  const corner = (x, z, start, n) => {
    for (let i = 0; i < n; i++) {
      const a = start + ((pi / 2) * i) / n,
        b = start + ((pi / 2) * (i + 1)) / n
      list.push((u, out) => {
        const t = a + (b - a) * u
        return [x + Math.cos(t) * (R + out), z + Math.sin(t) * (R + out), (t - (a + b) / 2) * (R + out)]
      })
    }
  }
  const w = 2 * (X - R),
    d = 2 * (Z - R)
  straight(0, -Z, 1, 0, 0, -1, w, 2)
  corner(X - R, -(Z - R), -pi / 2, 3)
  straight(X, 0, 0, 1, 1, 0, d, 2)
  corner(X - R, Z - R, 0, 3)
  straight(0, Z, -1, 0, 0, 1, w, 2)
  corner(-(X - R), Z - R, pi / 2, 3)
  straight(-X, 0, 0, -1, -1, 0, d, 2)
  corner(-(X - R), -(Z - R), pi, 3)
  return list
}
const wide = 27.5,
  roof = 'roof',
  arch = (x) => 16.4 + 2.6 * Math.cos((x / wide) * (pi / 2))
export function hall(tex) {
  const position = [],
    uv = [],
    color = [],
    index = []
  const vertex = (x, y, z, u, v, c) => {
    position.push(x, y, z)
    uv.push(u, 1 - v / size)
    color.push(c * 0.88, c * 0.94, c)
    return position.length / 3 - 1
  }
  const quad = (a, b, c, d) => index.push(a, b, c, a, c, d)
  // A strip from (out0, y0) up to (out1, y1), cut at `edge` metres each side.
  // The atlas is read from the bottom of its band to the top.
  function strip(block, k, band, [out0, y0, c0], [out1, y1, c1], { cols = 4, rows = 1, edge = 0, bottom = 0, whole } = {}) {
    const first = position.length / 3,
      // Blocks start at different places, so the same faces are not in step.
      // Lettering and doors run on round the hall instead.
      shift = whole ? whole.at[k] : ((k * 7) % 20) / 20,
      rate = whole ? whole.rate : band.scale / size
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const t = j / rows,
          out = out0 + (out1 - out0) * t,
          half = Math.abs(block(1, out)[2]),
          e = Math.min(0.49, edge / (2 * half)),
          [x, z, s] = block(e + (1 - 2 * e) * (i / cols), out)
        const top = y1 === roof ? arch(x) + 0.05 : y1
        vertex(x, y0 + (top - y0) * t, z, shift + s * rate, band.y + (band.h - bottom) * (1 - t), c0 + (c1 - c0) * t)
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = first + j * (cols + 1) + i
        quad(a, a + 1, a + cols + 2, a + cols + 1)
      }
  }
  // Half a flight of stairs on each side of a block.
  function stairs(block, [out0, y0, c0], [out1, y1, c1], steps, wide) {
    const { y, h, step } = bands.stairs
    for (const side of [0, 1]) {
      const at = [out0, out1].map((out) => {
        const e = wide / (2 * Math.abs(block(1, out)[2]))
        return side ? [block(1 - e, out), block(1, out)] : [block(0, out), block(e, out)]
      })
      const v = side ? [y + 1, y + h / 2] : [y + h / 2, y + h - 1],
        u = (steps * step) / size
      const p = [
        [at[0][0], y0, 0, v[0], c0],
        [at[0][1], y0, 0, v[1], c0],
        [at[1][1], y1, u, v[1], c1],
        [at[1][0], y1, u, v[0], c1],
      ].map(([[x, z], y, u, v, c]) => vertex(x, y, z, u, v, c))
      quad(...p)
    }
  }
  const stair = 0.55,
    list = blocks()
  // Where each block starts when a band runs right round at this distance, with
  // a whole number of repeats so that the two ends meet.
  function round(band, out) {
    const lengths = list.map((b) => 2 * Math.abs(b(1, out)[2])),
      total = lengths.reduce((a, b) => a + b),
      rate = Math.max(1, Math.round((total * band.scale) / size)) / total
    let sum = 0
    return { rate, at: lengths.map((l) => ((sum += l), (sum - l / 2) * rate)) }
  }
  const walls = round(bands.wall, 0),
    doors = round(bands.concourse, 7.45),
    ribbon = round(bands.ribbon, 6.7),
    boxes = round(bands.back, 14)
  list.forEach((block, k) => {
    // Blocks nearer the floodlights are a little brighter.
    const glow = 0.94 + 0.12 * Math.sin(k * 2.4),
      low = [
        [0.25, 1.42, 0.54 * glow],
        [7.45, 6.1, 0.38 * glow],
      ],
      high = [
        [6.75, 8.55, 0.44 * glow],
        [13.95, 15.0, 0.24 * glow],
      ]
    strip(block, k, bands.wall, [0, 0, 0.62], [0, 1.45, 0.9], { whole: walls })
    strip(block, k, bands.wall, [0, 1.45, 0.75], [0.25, 1.45, 0.6], { bottom: bands.wall.h - 6 })
    strip(block, k, bands.lower, ...low, { edge: stair, rows: 3 })
    stairs(block, ...low, 18, stair)
    strip(block, k, bands.concourse, [7.45, 6.1, 0.85], [7.45, 8.0, 0.45], { whole: doors })
    strip(block, k, bands.ribbon, [6.7, 7.75, 0.8], [6.7, 8.55, 0.8], { whole: ribbon })
    strip(block, k + 5, bands.upper, ...high, { edge: stair, rows: 3 })
    stairs(block, ...high, 18, stair)
    strip(block, k, bands.back, [14, 15, 0.7], [14, 17.1, 0.4], { whole: boxes })
    // Plain wall up to the roof.
    strip(block, k, bands.back, [14, 17.1, 0.8], [14, roof, 0.5], { bottom: bands.back.h - 10 })
  })
  // A shallow barrel roof in long strips.
  const { y: top, h: deep, scale } = bands.roof,
    n = 10,
    long = 29
  for (let i = 0; i < n; i++) {
    const x = [i, i + 1].map((j) => -wide + (2 * wide * j) / n)
    for (const [z0, z1] of [[-long, 0], [0, long]]) {
      const p = [
        [x[0], z0, 1],
        [x[1], z0, 0],
        [x[1], z1, 0],
        [x[0], z1, 1],
      ].map(([x, z, t]) => vertex(x, arch(x), z, (z * scale) / size + 0.13 * (i % 2), top + 2 + (deep - 4) * t, 0.8))
      quad(...p)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  tex.anisotropy = 4
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ map: tex, vertexColors: true, side: T.DoubleSide }))
  mesh.name = 'Hall'
  mesh.matrixAutoUpdate = false
  return mesh
}
