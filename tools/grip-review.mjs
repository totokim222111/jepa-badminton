// Render the gameplay rig, including its actual skinned fingers and racket.
import fs from 'node:fs'
import { chromium } from 'playwright'
if (process.platform === 'win32' && !process.env.NODE_OPTIONS?.includes('isolate-chromium.cjs'))
  throw Error('BrowserStation required')
const [label = 'grip', origin = 'http://127.0.0.1:8243/'] = process.argv.slice(2)
if (!/^[\w-]+$/.test(label)) throw Error('Invalid label')
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'chrome' } : {}),
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const p = await browser.newPage({ viewport: { width: 480, height: 480 } })
  p.on('pageerror', (e) => console.error(e))
  await p.goto(origin + '?review=1', { timeout: 60000 })
  await p.waitForFunction(() => !!window.__qaHook, null, { timeout: 90000 })
  await p.evaluate(() => {
    const h = __qaHook
    h.freeze(true)
    h.bat.visible = h.arena.visible = false
    const { camera, renderer, actors, scene } = h
    camera.fov = 13
    camera.updateProjectionMatrix()
    const vec = () => camera.position.clone().setScalar(0)
    window.gripCheck = (id, view) => {
      for (const r of actors) r.group.visible = false
      const a = actors[id],
        state = { x: 0, z: 0, vx: 0, vz: 0, id }
      if (view < 4) {
        a.draw(state, null, 0, 0.25, 1 / 72, 0, true)
      } else {
        const [motion, x, y, z] = [
          ['overhead', -0.32, 2.28, 0.36],
          ['backhand', 0.56, 1.28, 0.61],
          ['low', -0.81, 0.74, 0.74],
        ][view - 4]
        const pt = { x, y, z, t: 1 }
        const g = { ball: pt, phase: 'flight', rate: 1, auto: false }
        for (let f = -43; f <= 0; f++) {
          g.clock = g.t = 1 + f / 72
          g.plan = f ? { p: pt, motion, i: 0 } : null
          state.hit = f ? null : { p: pt, motion, at: 1 }
          a.draw(state, g, 0, g.clock, 1 / 72, 0)
        }
      }
      a.group.updateMatrixWorld(true)
      const at = a.bat.getWorldPosition(vec())
      const v = [
        [0, 0.09, 1],
        [-1, 0.13, 0.04],
        [1, 0.13, 0.04],
        [0, -0.04, -1],
        [0.15, -0.4, 1],
        [0.42, -0.09, 1],
        [-0.3, 0.12, 1],
      ][view]
      camera.position.copy(at).add(vec().fromArray(v).normalize().multiplyScalar(0.95))
      camera.lookAt(at)
      renderer.render(scene, camera)
      return renderer.domElement.toDataURL().split(',')[1]
    }
  })
  fs.mkdirSync('.cache/qa', { recursive: true })
  for (const id of [1, 0, 2])
    for (let view = 0; view < 7; view++) {
      const data = await p.evaluate(([id, view]) => gripCheck(id, view), [id, view])
      fs.writeFileSync('.cache/qa/' + label + id + 'v' + view + '.png', Buffer.from(data, 'base64'))
    }
  await p.close()
} finally {
  await browser.close()
}
