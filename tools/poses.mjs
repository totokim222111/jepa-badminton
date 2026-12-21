// Deterministic 72 Hz rehearsal. Draw the same actors, skeletons, strings and court as the game.
import fs from 'node:fs'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
if (process.platform === 'win32' && !process.env.NODE_OPTIONS?.includes('isolate-chromium.cjs'))
  throw Error('BrowserStation required')
const [label = 'swing', origin = 'http://127.0.0.1:8243/', view = 'front'] = process.argv.slice(2)
if (!/^[\w-]+$/.test(label)) throw Error('Choose a short label')
const folder = '.cache/' + label
fs.mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'chrome' } : {}),
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const measures = []
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 624 } })
  p.on('pageerror', (e) => console.error(e.message))
  await p.goto(origin + '?review=1')
  await p.waitForFunction(() => !!window.__qaHook, null, { timeout: 90000 })
  await p.evaluate((view) => {
    const h = window.__qaHook
    h.freeze(true)
    const { scene, camera, actors, arena, renderer } = h
    h.bat.visible = false
    const shadows = arena.children.find((o) => o.isInstancedMesh && o.geometry.attributes.strength)
    arena.visible = true
    const bird = arena.children.find((o) => o.isGroup && o.children[0]?.isGroup)
    bird.visible = false
    const vec = () => camera.position.clone().setScalar(0)
    const rigs = actors.map(({ group, root, bat }, id) => {
      const shuttle = bird.clone()
      shuttle.visible = true
      scene.add(shuttle)
      const state = { id, x: 0, y: 0, z: -4, vx: 0, vz: 0, stride: 0 }
      const center = [-2.22, 0, 2.35][id],
        offset = [0.56, -0.32, -0.81][id]
      const pt = { x: center + offset, y: [1.28, 2.28, 0.74][id], z: -4 + [0.61, 0.36, 0.74][id], t: 1 }
      const motion = ['backhand', 'overhead', 'low'][id]
      const plan = { i: 0, p: pt, tx: center, tz: -4, motion }
      const g = { actors: [state], phase: 'flight', auto: false, rate: 1, ball: pt, clock: 0 }
      return { state, plan, g, center, shuttle, pt, id, root, bat, group }
    })
    camera.position.set(0, 1.26, -0.18)
    camera.fov = 48
    camera.lookAt(0, 1.22, -4)
    camera.updateProjectionMatrix()
    if (view === 'side') {
      camera.position.set(-3.68, 1.15, -2.73)
      camera.lookAt(0, 1.19, -4)
    }
    const up = vec().set(0, 1, 0)
    window.poseFrame = (frame) => {
      const age = (frame - 42) / 72,
        result = []
      for (const { state: a, plan, g, center, shuttle, pt, id, root, bat, group } of rigs) {
        const travel = [-0.92, 0.56, 1.12][id],
          u = Math.min(1, Math.max(0, (age + 0.57) / 0.49)),
          k = 1 - u * u * (3 - 2 * u)
        a.x = center + travel * k
        a.vx = (-travel * 6 * u * (1 - u)) / 0.49
        a.z = -4 + (id === 2 ? -0.6 : id === 1 ? 0.5 : 0) * k
        a.vz = ((id === 2 ? 0.6 : id === 1 ? -0.5 : 0) * 6 * u * (1 - u)) / 0.49
        a.stride += (Math.hypot(a.vx, a.vz) * 5.2) / 72
        a.hit = age >= 0 ? { at: 1, p: pt, motion: plan.motion, kind: ['drive', 'smash', 'lift'][id] } : null
        g.plan = age < 0 ? plan : null
        g.t = g.clock = age + 1
        const z = age < 0 ? -age * 7 : age * [12, 19, 10][id]
        const y = pt.y + (age < 0 ? -1.5 : [0.45, -2.6, 5][id]) * age - 4.9 * age * age
        shuttle.position.set(pt.x, y, pt.z + z)
        shuttle.visible = (view !== 'side' || id === 1) && z < 2.2
        shuttle.quaternion.setFromUnitVectors(
          up,
          vec()
            .set(0, age < 0 ? 0.25 : id === 2 ? -0.55 : 0.15, age < 0 ? 1 : -1)
            .normalize()
        )
        g.ball = shuttle.position
        actors[id].draw(a, g, 0, g.clock, 1 / 72, 0)
        group.visible = view !== 'side' || id === 1
        group.updateMatrixWorld(true)
        const point = (n) =>
          root
            .getObjectByName('J_Bip_' + n)
            .getWorldPosition(vec())
            .toArray()
        result.push({
          head: bat.localToWorld(vec().set(0, 456, 0)).toArray(),
          hand: point('R_Hand'),
          elbow: point('R_LowerArm'),
          hip: point('C_Hips'),
          l: point('L_Foot'),
          r: point('R_Foot'),
          pt: [pt.x, pt.y, pt.z],
        })
      }
      if (shadows) {
        shadows.visible = true
        const mat = shadows.matrix.clone()
        for (let j = 0; j < 3; j++) {
          const { state } = rigs[j]
          shadows.setMatrixAt(j, mat.makeScale(1.48, 1, 1.12).setPosition(state.x, 0.006, state.z))
          shadows.geometry.attributes.strength.setX(j, view !== 'side' || j === 1 ? 0.58 : 0)
        }
        shadows.count = 3
        shadows.instanceMatrix.needsUpdate = true
        shadows.geometry.attributes.strength.needsUpdate = true
      }
      renderer.render(scene, camera)
      return { image: renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1], result }
    }
  }, view)
  for (let i = 0; i < 96; i++) {
    const { image, result } = await p.evaluate((n) => window.poseFrame(n), i)
    fs.writeFileSync(folder + '/' + String(i).padStart(3, '0') + '.jpg', Buffer.from(image, 'base64'))
    measures.push(result)
  }
  await p.close()
} finally {
  await browser.close()
}
fs.writeFileSync(folder + '/joints.json', JSON.stringify(measures))
const norm = (x, y) => Math.hypot(...x.map((v, j) => v - y[j]))
for (const [id, { head, pt }] of measures[42].entries()) {
  console.log(
    id,
    'contact (mm)',
    Math.round(norm(head, pt) * 1000),
    'max head step (mm)',
    Math.round(1000 * Math.max(...measures.slice(1).map((r, i) => norm(r[id].head, measures[i][id].head))))
  )
}
execFileSync('ffmpeg', [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-framerate',
  '72',
  '-i',
  folder + '/%03d.jpg',
  '-threads',
  '3',
  '-vcodec',
  'libx264',
  '-crf',
  '16',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  'faststart',
  folder + '/action.mp4',
])
