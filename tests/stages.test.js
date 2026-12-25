import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { stages, outdoors } from '../tour/stages.js'
import { change, layout } from '../tour/menu.js'
import { defaultSettings } from '../tour/game.js'

const root = new URL('../assets/stages/', import.meta.url),
  places = stages.filter((s) => s.perch)
// Positions and triangles of one mesh in a plain, uncompressed GLB.
function parts(id) {
  const raw = readFileSync(new URL(id + '/stage.glb', root)),
    length = raw.readUInt32LE(12),
    j = JSON.parse(raw.subarray(20, 20 + length)),
    at = 28 + length
  const read = (n) => {
    const a = j.accessors[n],
      v = j.bufferViews[a.bufferView],
      size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type] * a.count,
      bytes = raw.buffer.slice(raw.byteOffset + at + v.byteOffset, raw.byteOffset + at + v.byteOffset + v.byteLength)
    return a.componentType === 5126 ? new Float32Array(bytes, 0, size) : a.componentType === 5125 ? new Uint32Array(bytes, 0, size) : new Uint16Array(bytes, 0, size)
  }
  return Object.fromEntries(
    j.meshes.map((m) => [m.name, { p: read(m.primitives[0].attributes.POSITION), i: read(m.primitives[0].indices) }])
  )
}

test('four real places besides the hall, each complete and light enough to download', () => {
  assert.deepEqual(places.map((s) => s.id), ['spring', 'temple', 'apartment', 'welfare'])
  for (const s of places) {
    let total = 0
    for (const f of ['stage.glb', 'far.ktx2', 'ground.ktx2', 'detail.ktx2', 'mid.ktx2', 'props.ktx2', 'air.ogg']) {
      const url = new URL(s.id + '/' + f, root)
      assert(existsSync(url), s.id + '/' + f)
      const { size } = statSync(url)
      // Cloudflare Pages takes no file over 25 MiB.
      assert(size < 25 * 1024 * 1024, s.id + '/' + f)
      total += size
    }
    assert(total < 45e6, s.id + ' weighs ' + total)
  }
})
test('every place fits the frame budget and leaves the court free', () => {
  for (const s of places) {
    const { far, ground, mid, props } = parts(s.id)
    assert((far.i.length + ground.i.length + mid.i.length + props.i.length) / 3 < 38000, s.id)
    for (const { p } of [mid, props])
      for (let i = 0; i < p.length; i += 3) {
        const [x, y, z] = [Math.abs(p[i]), p[i + 1], Math.abs(p[i + 2])]
        assert(Number.isFinite(x + y + z) && Math.hypot(x, y, z) < 60, s.id + ': beyond the far plane')
        // The posts stand on the sideline. Their foot plates reach in a little.
        const plate = z < 0.4 && y < 0.05 && x > 2.9
        assert(x > 3 || z > 6.8 || y < 0.02 || plate, `${s.id}: something on the court at ${p[i]}, ${y}, ${p[i + 2]}`)
      }
    // The playing surface is flat.
    for (let i = 0; i < ground.p.length; i += 3)
      if (Math.abs(ground.p[i]) < 3.1 && Math.abs(ground.p[i + 2]) < 6.8) assert(Math.abs(ground.p[i + 1]) < 0.004, s.id)
  }
})
test('the umpire sits on something in every place', () => {
  for (const s of places) {
    const { p, i } = parts(s.id).props,
      { x, y, z } = s.perch
    let top = -1
    // Straight down through every triangle, for the highest thing hit.
    for (let t = 0; t < i.length; t += 3) {
      const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3],
        d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]),
        u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d,
        v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d
      if (Math.abs(d) > 1e-9 && u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1])
    }
    // The knob on top of the stone lantern is hidden inside the cat.
    assert(top - y > -0.12 && top - y < (s.id === 'temple' ? 0.3 : 0.12), `${s.id}: ${top} against ${y}`)
  }
})
test('shadows fall away from the light', () => {
  for (const s of places) {
    const { sun } = s.shadow,
      [x, y, z] = s.light.from
    if (!sun) continue
    assert(Math.abs(sun.x + x / y) < 0.08 && Math.abs(sun.z + z / y) < 0.08, s.id)
  }
})
test('the place is picked in the lobby, and old choices still mean the same', () => {
  const s = structuredClone(defaultSettings)
  assert.equal(outdoors(s.theme), null)
  assert.deepEqual(stages.slice(0, 2).map((p) => p.id), ['arena', 'cyber'])
  const row = () => layout(s, 'lobby', null).rows.find((r) => r.k === 'theme').val
  for (const lang of [0, 1]) {
    s.lang = lang
    const seen = stages.map(() => (change(s, 'theme', 1), row()))
    assert.equal(new Set(seen).size, stages.length)
    assert.equal(s.theme, 0)
  }
  assert.match(layout({ ...s, lang: 0 }, 'lobby', null, '', true).rows.find((r) => r.k === 'theme').val, /가는 중/)
})
test('every scan is credited with its licence and source', () => {
  const text = readFileSync(new URL('../CREDITS.txt', import.meta.url), 'utf8'),
    used = JSON.parse(readFileSync(new URL('../tools/stages/used.json', import.meta.url), 'utf8'))
  for (const s of places)
    for (const id of used[s.id]) assert(text.includes(id + ')'), s.id + ' uses ' + id)
  const count = (k) => text.split('\n').filter((l) => l.startsWith('  ' + k + ': ') && l.length > k.length + 6).length
  const n = new Set(places.flatMap((s) => used[s.id])).size
  for (const k of ['attribution', 'license', 'license_url', 'source_url']) assert.equal(count(k), n, k)
})
