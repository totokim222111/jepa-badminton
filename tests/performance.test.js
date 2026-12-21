import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Cadence } from '../tour/cadence.js'
import { courtLevels } from '../tour/court-lod.js'
import { writeCourtLevels } from '../tools/court-lod.mjs'
import { skeleton } from '../tools/fixture.mjs'
import { actor } from '../tour/actors.js'
import { cast } from '../tour/game.js'

test('XR cadence uses raw gaps, excludes pauses and ages out old intervals', () => {
  const c = new Cadence()
  let ms = 0
  c.sample(ms)
  for (let i = 0; i < 71; i++) c.sample((ms += 1000 / 72))
  assert.equal(c.label(), '')
  c.sample((ms += 112))
  assert.equal(c.summary().max, 112)
  assert.equal(c.summary().late, 1)
  assert.match(c.label(0), /지연 1\/72/)
  assert.match(c.label(1), /Late 1\/72/)
  c.break()
  c.sample((ms += 30000))
  assert.equal(c.summary().max, 112)
  for (let i = 0; i < 360; i++) c.sample((ms += 1000 / 72))
  assert.equal(c.summary().n, 360)
  assert(Math.abs(c.summary().fps - 72) < 0.001)
  assert(Math.abs(c.summary().p95 - 1000 / 72) < 0.001)
  assert.equal(c.summary().late, 0)
  c.reset()
  assert.equal(c.summary(), null)
})

test('single hitches cannot toggle quality and recovery takes six clean windows', () => {
  const c = new Cadence()
  let ms = 0
  c.sample(ms)
  const run = (n, hz) => {
    let changes = 0
    for (let i = 0; i < n; i++) if (c.sample((ms += 1000 / hz))) changes++
    return changes
  }
  assert.equal(run(1, 18) + run(71, 72), 0)
  assert.equal(run(72, 36), 0)
  assert.equal(c.pressure, false)
  assert.equal(run(72, 36), 1)
  assert.equal(c.pressure, true)
  assert.equal(run(72 * 6 - 1, 72), 0)
  assert.equal(run(1, 72), 1)
  assert.equal(c.pressure, false)
})

test('all doubles lineups share skin, expression and UV data across court levels', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'aerostrike-court-'))
  t.after(async () => {
    for (const name of cast)
      await unlink(join(dir, name + '.bin')).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
    await rmdir(dir)
  })
  await writeCourtLevels(dir)
  const stats = []
  for (const [id, name] of cast.entries()) {
    const root = await skeleton(id)
    const player = actor(root, id)
    const original = []
    root.traverse((o) => {
      if (!o.isMesh) return
      original.push([
        o,
        o.geometry.index,
        o.geometry.attributes.uv,
        o.skeleton,
        o.geometry.morphAttributes.position,
      ])
      if (o.morphTargetDictionary)
        assert.deepEqual(Object.keys(o.morphTargetDictionary), [
          'blink',
          'aa',
          'oh',
          'joy',
          'angry',
          'sorrow',
        ])
    })
    const bytes = await readFile(join(dir, name + '.bin'))
    const levels = await courtLevels(root, Uint8Array.from(bytes).buffer)
    const totals = []
    for (const level of [1, 2, 3, 0]) {
      levels(level)
      let count = 0
      for (const [m, index, uv, skin, expressions] of original) {
        assert.equal(m.skeleton, skin)
        assert.equal(m.geometry.attributes.uv, uv)
        assert.equal(m.geometry.morphAttributes.position, expressions)
        if (level === 0) assert.equal(m.geometry.index, index)
        count += m.geometry.index.count / 3
      }
      totals[level] = count
    }
    assert(totals[0] > totals[1] && totals[1] > totals[2] && totals[2] > totals[3])
    assert.equal(player.bat.getObjectByName('String bed').position.y, 456)
    stats.push(totals)
    await assert.rejects(courtLevels(root, new ArrayBuffer(20)))
  }
  for (let i = 0; i < 3; i++) {
    const sum = (near, far) => stats.reduce((n, levels, j) => n + levels[j === i ? near : far], 0)
    assert(sum(0, 2) < 91000)
    assert(sum(1, 3) < sum(0, 2))
  }
})
