import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Texture } from 'three'
import { hall } from '../tour/hall.js'
import { bands, size } from '../tour/hall-atlas.js'
import { gaze, seat } from '../tour/umpire.js'

test('the stands are light, close the hall and stay clear of the court', () => {
  const { geometry } = hall(new Texture()),
    p = geometry.attributes.position
  assert(geometry.index.count / 3 < 3000)
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    assert(Number.isFinite(x + y + z) && Math.hypot(x, y, z) < 60, 'beyond the far plane')
    assert(y > 14 || Math.abs(x) > 8 || Math.abs(z) > 10.2, 'over the court')
  }
})
test('no part of the atlas is stretched out of shape', () => {
  const { geometry } = hall(new Texture()),
    { position: p, uv, color } = geometry.attributes,
    index = geometry.index.array
  // Metres along the wall per pixel, against what the drawing was made for.
  for (const name of ['wall', 'concourse', 'ribbon', 'back']) {
    const b = bands[name]
    let n = 0
    for (let i = 0; i < index.length; i += 3) {
      const [a, c] = [index[i], index[i + 1]],
        va = (1 - uv.getY(a)) * size,
        vc = (1 - uv.getY(c)) * size
      if (Math.abs(va - vc) > 0.01 || va < b.y - 0.01 || va > b.y + b.h + 0.01) continue
      const metres = Math.hypot(p.getX(a) - p.getX(c), p.getY(a) - p.getY(c), p.getZ(a) - p.getZ(c)),
        pixels = Math.abs(uv.getX(a) - uv.getX(c)) * size
      assert(Math.abs(pixels / metres / b.scale - 1) < 0.12, name + ' ' + pixels / metres)
      n++
    }
    assert(n >= 60, name)
  }
  assert(Math.max(...color.array) <= 1)
})
test('the bands fit the atlas without touching', () => {
  const list = Object.values(bands).sort((a, b) => a.y - b.y)
  list.forEach((b, i) => assert(b.y >= (i ? list[i - 1].y + list[i - 1].h + 8 : 0) && b.y + b.h <= size))
})
test('the umpire follows the shuttle from end to end, and never past its shoulders', () => {
  const eye = { x: seat.x, y: seat.y + 0.5, z: 0 }
  let last = -Infinity
  for (let z = -6; z <= 6; z += 0.5) {
    const { yaw, nod } = gaze(eye, { x: 0, y: 2, z })
    assert(yaw > last && Math.abs(yaw) <= 1.25 && Math.abs(nod) <= 0.5)
    last = yaw
  }
  assert(gaze(eye, { x: 0, y: 6, z: 0 }).nod > gaze(eye, { x: 0, y: 0, z: 0 }).nod)
  assert.equal(gaze(eye, { x: -9, y: 2, z: 0.4 }).yaw, 1.25)
})
test('the shuttle is drawn at one size whatever the distance', () => {
  const main = readFileSync(new URL('../tour/main.js', import.meta.url), 'utf8')
  assert.equal(main.match(/bird\.obj\.scale/g).length, 1)
})
test('the cat fits its chair and the frame budget', () => {
  const file = readFileSync(new URL('../assets/umpire/cat.glb', import.meta.url)),
    gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))),
    node = gltf.nodes.find((n) => n.mesh !== undefined),
    [part, ...rest] = gltf.meshes[node.mesh].primitives,
    box = gltf.accessors[part.attributes.POSITION]
  assert.equal(rest.length, 0)
  assert(file.length < 700e3 && gltf.accessors[part.indices].count / 3 <= 6000 && box.count < 5000)
  // Sitting on the seat, inside its edges, with the collar under the chin.
  assert(Math.abs(box.min[1]) < 0.01 && box.max[1] > 0.6 && box.max[1] < 0.8)
  assert(Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]) < 0.6)
  assert(node.extras.neck > 0.55 * box.max[1] && node.extras.neck < 0.72 * box.max[1])
})
