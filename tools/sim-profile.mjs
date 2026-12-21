import { actor } from '../tour/actors.js'
import { skeleton } from './fixture.mjs'
import { Match, defaultSettings } from '../tour/game.js'
import { Matrix4, Object3D } from 'three'
import { writeFileSync, mkdirSync } from 'node:fs'
const label = process.argv[2] || 'sim'
if (!/^[a-z0-9_-]+$/i.test(label)) throw Error('Invalid label')
mkdirSync('.cache/qa', { recursive: true })
const athletes = await Promise.all([0, 1, 2].map(async (i) => actor(await skeleton(i), i)))
const seedStart = 477
function run(n, measure) {
  let seed = seedStart,
    frames = [],
    changes = []
  const snapshots = [],
    cost = [0, 0, 0],
    calls = [0, 0, 0],
    actions = []
  let change = false
  const g = new Match(
    { ...structuredClone(defaultSettings), mode: 1, opponent: 1, partner: 2, level: 2, goal: 21 },
    (t, i, f) => {
      if (t === 'impact') {
        change = true
        actions.push(f.kind)
      }
    },
    () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  )
  function pose(a, i) {
    const begin = performance.now(),
      player = athletes[a.id]
    player.draw(a, g, i, g.clock, 1 / 72, 0, false, true)
    player.group.updateMatrixWorld()
    cost[a.id] += performance.now() - begin
    calls[a.id]++
  }
  g.contactCheck = (a, i) => {
    pose(a, i)
    a.solved = true
    return athletes[a.id].onStrings()
  }
  g.start()
  let start = process.cpuUsage()
  for (let frame = 0; frame < n; frame++) {
    const begin = performance.now()
    change = false
    if (g.phase === 'over') g.start()
    if (g.phase === 'ready') g.serve()
    if (g.incoming && !g.partnerBall && g.phase === 'flight' && g.ball.z > 3.69)
      g.swing({ speed: 6, nx: g.hits % 2 ? 0.69 : -0.67, ny: 0.05, off: 0.24, vx: 1, vy: -1 })
    g.tick(1 / 72)
    for (let i = 0; i < 3; i++) {
      const a = g.actors[i]
      if (!a.solved) pose(a, i)
      a.solved = false
    }
    const dt = performance.now() - begin
    frames.push(dt)
    if (change) changes.push(dt)
    if (frame % 7 === 0) for (const a of athletes) snapshots.push([...a.bat.matrixWorld.elements])
  }
  const cpu = process.cpuUsage(start)
  const time = (arr) => {
    arr.sort((a, b) => a - b)
    return [arr.length, ...[0.5, 0.95, 0.99, 1].map((p) => +arr[Math.ceil(p * arr.length) - 1].toFixed(3))]
  }
  if (measure) {
    const result = {
      frames: time(frames),
      hitFrames: time(changes),
      avgActorMs: cost.map((x, i) => +(x / calls[i]).toFixed(4)),
      processMsPerFrame: +(((cpu.user + cpu.system) * 0.001) / n).toFixed(3),
      shots: actions,
    }
    console.log(JSON.stringify(result))
    writeFileSync('.cache/qa/' + label + '-cpu.json', JSON.stringify(result, null, 2))
    writeFileSync('.cache/qa/' + label + '-paths.json', JSON.stringify(snapshots))
  }
}
run(360, false)
run(1440, true)
let writes = 0,
  mult = 0
const update = Object3D.prototype.updateMatrix,
  multiply = Matrix4.prototype.multiplyMatrices
Object3D.prototype.updateMatrix = function () {
  writes++
  return update.call(this)
}
Matrix4.prototype.multiplyMatrices = function (a, b) {
  mult++
  return multiply.call(this, a, b)
}
run(72, false)
console.log(
  'local matrix refreshes, matrix products per frame',
  Math.round(writes / 72),
  Math.round(mult / 72)
)
