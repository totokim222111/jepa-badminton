import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, defaultSettings, shot, hitShuttle } from '../tour/game.js'

const lcg = (s) => () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
const names = ['jipi', 'jem', 'claude']
// The share of replies that are smashes when a lob comes down this far from the net.
function smashes(level, opponent, near, far, mode = 0, count = 160) {
  const r = lcg(17)
  let n = 0,
    hit = 0
  for (let i = 0; i < count; i++) {
    const g = new Match({ ...structuredClone(defaultSettings), level, opponent, mode }, () => {}, r)
    g.start()
    const from = { x: r() - 0.5, y: 1.3, z: 3.8 },
      o = shot(g.s, { speed: 9, nx: 0, ny: 0.4, vx: 0, vy: 1, off: 0.1 }, from, r)
    o.target = { x: (r() * 2 - 1) * 1.2, z: -(near + (far - near) * r()) }
    g.launch(hitShuttle(from, o), -1)
    if (mode && g.actors[g.plan?.i]?.id !== opponent - 1) continue
    while (!g.incoming && g.phase === 'flight') g.tick(1 / 72)
    if (g.phase !== 'flight') continue
    n++
    hit += g.flight.kind === 'smash'
  }
  return hit / n
}

test('whatever the style, a short high shuttle gets smashed', () => {
  for (const id of [1, 2, 3]) {
    const club = smashes(2, id, 2.6, 3.7),
      master = smashes(3, id, 2.6, 3.7)
    assert.ok(club > 0.62, `${names[id - 1]} club ${club}`)
    assert.ok(master > 0.85, `${names[id - 1]} master ${master}`)
    assert.ok(smashes(2, id, 4, 4.9) > 0.5, `${names[id - 1]} from mid-court`)
  }
})
test('from the back of the court the three still differ', () => {
  const [jipi, jem, claude] = [1, 2, 3].map((id) => smashes(2, id, 5.4, 6.3, 0, 260))
  assert.ok(claude < jipi && jipi < jem, `${claude} ${jipi} ${jem}`)
  assert.ok(claude < 0.35, `claude ${claude}`)
})
test('the same goes for the pair across the net in doubles', () => {
  for (const id of [1, 2, 3]) assert.ok(smashes(3, id, 2.6, 3.7, 1, 220) > 0.8, names[id - 1])
})
test('a tight drop is never there to be smashed', () => {
  const r = lcg(5)
  for (const opponent of [1, 2, 3])
    for (let i = 0; i < 60; i++) {
      const g = new Match({ ...structuredClone(defaultSettings), level: 3, opponent }, () => {}, r)
      g.start()
      const from = { x: r() - 0.5, y: 1 + 0.8 * r(), z: 3.6 },
        o = shot(g.s, { speed: 1.5 + r(), nx: r() - 0.5, ny: 0.1, vx: 0, vy: 0, off: 0.1 }, from, r)
      assert.equal(o.kind, 'drop')
      g.launch(hitShuttle(from, o), -1)
      while (!g.incoming && g.phase === 'flight') g.tick(1 / 72)
      if (g.phase === 'flight') assert.notEqual(g.flight.kind, 'smash')
    }
})
