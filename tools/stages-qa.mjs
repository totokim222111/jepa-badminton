// Plays a few seconds in every outdoor place, in an emulated headset, and
// checks the frame budget. `node tools/stages-qa.mjs [origin] [stage ...]`
import { chromium } from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { stages } from '../tour/stages.js'
if (process.platform === 'win32' && !process.env.NODE_OPTIONS?.includes('isolate-chromium.cjs'))
  throw Error('BrowserStation required')
const origin = process.argv[2] || 'http://127.0.0.1:8243/',
  chosen = process.argv.slice(3)
const dir = '.cache/qa/stages/'
fs.mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'chrome' } : {}),
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const errors = [],
  report = {}
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const p = await ctx.newPage()
  p.setDefaultTimeout(40000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && errors.push(m.text().slice(0, 300)))
  await p.addInitScript({
    content:
      fs.readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      ';window.device=new IWER.XRDevice(IWER.metaQuest2,{stereoEnabled:true});device.installRuntime({forceInstall:true});',
  })
  await p.goto(origin + '?review=1')
  await p.waitForFunction(() => document.querySelector('#start span').textContent === 'PRESS START', null, { timeout: 60000 })
  // What a headset sees, without its lenses: one wide eye at the player's place.
  const look = async (name, turn = 0, pitch = 0, at = [0, 1.6, 4.55]) => {
    const url = await p.evaluate(
      ([turn, pitch, at]) => {
        const h = __qaHook,
          c = h.camera
        c.position.fromArray(at)
        c.rotation.set((pitch * Math.PI) / 180, (-turn * Math.PI) / 180, 0, 'YXZ')
        c.updateMatrixWorld(true)
        h.renderer.render(h.scene, c)
        return document.getElementById('court').toDataURL('image/jpeg', 0.92)
      },
      [turn, pitch, at]
    )
    fs.writeFileSync(dir + name + '.jpg', Buffer.from(url.split(',')[1], 'base64'))
  }
  for (const [i, stage] of stages.entries()) {
    if (!stage.perch || (chosen.length && !chosen.includes(stage.id))) continue
    const ms = await p.evaluate(async (i) => {
      const h = __qaHook,
        t = performance.now()
      h.action('end')
      h.s.theme = (i - 1 + 99) % 99
      h.s.theme = i - 1
      h.action('theme', 1)
      await h.travelling
      return Math.round(performance.now() - t)
    }, i)
    assert.equal(await p.evaluate(() => __qaHook.places.id), stage.id)
    await p.evaluate(() => {
      const h = __qaHook
      Object.assign(h.s, { mode: 1, opponent: 1, partner: 3 })
      h.action('play')
      for (let k = 0; k < 90; k++) h.step(1 / 72)
    })
    await look(stage.id + '-front')
    await look(stage.id + '-left', -70, 2)
    await look(stage.id + '-right', 70, 2)
    await look(stage.id + '-back', 180, 2)
    await look(stage.id + '-down', 10, -38)
    await look(stage.id + '-aside', -20, 0, [1.6, 1.6, 2.6])
    // And the real thing, for the numbers.
    await p.locator('#start').click()
    await p.waitForFunction(() => __qaHook.renderer.xr.isPresenting)
    await p.evaluate(() => __qaHook.action('resume'))
    await p.waitForTimeout(1500)
    await p.screenshot({ path: dir + stage.id + '-xr.png' })
    report[stage.id] = await p.evaluate((ms) => {
      const h = __qaHook,
        r = h.renderer.info,
        t = h.lastFrames.slice(-60)
      return {
        loadMs: ms,
        tris: r.render.triangles / 2,
        calls: r.render.calls / 2,
        textures: r.memory.textures,
        p95: Math.round(t.sort((a, b) => a - b)[Math.floor(t.length * 0.95)] * 10) / 10,
        air: h.sound.air?.src ? 'playing' : 'silent',
      }
    }, ms)
    console.log(stage.id, report[stage.id])
    assert(report[stage.id].tris <= 150000 && report[stage.id].calls <= 100, 'over the frame budget')
    assert.equal(report[stage.id].air, 'playing')
    await p.evaluate(() => __qaHook.action('exit'))
    await p.waitForFunction(() => !__qaHook.renderer.xr.isPresenting)
  }
  if (!chosen.length) {
    // A change of mind on the way: what was picked last is where we end up.
    const outside = stages.flatMap((s, i) => (s.perch ? [i] : []))
    const flick = await p.evaluate(async ([a, b]) => {
      const h = __qaHook,
        pick = (i) => ((h.s.theme = i - 1), h.action('theme', 1)),
        pause = (ms) => new Promise((r) => setTimeout(r, ms)),
        out = []
      h.action('end')
      pick(a)
      await h.travelling
      out.push(h.places.id)
      pick(b)
      await pause(600)
      pick(a)
      await pause(4000)
      out.push(h.places.id, h.arena.children.filter((o) => o.name === 'Stage').length, !!h.travelling)
      pick(b)
      await pause(600)
      h.s.theme = 1
      h.action('theme', -1)
      await pause(4000)
      out.push(h.places.id ?? null, !!h.travelling)
      return out
    }, outside)
    assert.deepEqual(flick, [stages[outside[0]].id, stages[outside[0]].id, 1, false, null, false])
  }
  // Back indoors: the hall as it was, and nothing left behind.
  await p.evaluate(async () => {
    __qaHook.action('end')
    __qaHook.s.theme = 1
    __qaHook.action('theme', -1)
    await __qaHook.travelling
  })
  assert.deepEqual(
    await p.evaluate(() => [__qaHook.places.id, __qaHook.arena.getObjectByName('End change').visible, !!__qaHook.arena.getObjectByName('Stage')]),
    [undefined, true, false]
  )
  assert.deepEqual(errors, [])
  fs.writeFileSync(dir + 'check.json', JSON.stringify(report, null, 2))
  console.log('OK')
  await ctx.close()
} finally {
  await browser.close()
}
