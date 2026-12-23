import { chromium } from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
if (process.platform === 'win32' && !process.env.NODE_OPTIONS?.includes('isolate-chromium.cjs'))
  throw Error('BrowserStation required')
const origin = process.argv[2] || 'http://127.0.0.1:8243/'
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'chrome' } : {}),
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const dir = '.cache/qa/'
fs.mkdirSync(dir, { recursive: true })
const errors = [],
  report = {}
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  p.setDefaultTimeout(17000)
  p.on('pageerror', (e) => {
    if (errors.length < 5) {
      errors.push(e.message)
      console.error(e.stack)
    }
  })
  p.on('console', (m) => {
    if (m.type() === 'error' && errors.length < 5) {
      errors.push(m.text().slice(0, 220))
      console.error(m.text().slice(0, 220))
    }
  })
  const snap = async (n) => {
    await p.waitForTimeout(400)
    await p.screenshot({ path: dir + n + '.png' })
  }
  const metric = () =>
    p.evaluate(() => {
      const h = __qaHook,
        r = h.renderer,
        eyes = r.xr.isPresenting ? r.xr.getCamera().cameras.length : 1
      const times = h.lastFrames.slice(-24),
        info = r.info.render
      return {
        eyes,
        calls: info.calls / eyes,
        tris: info.triangles / eyes,
        textures: r.info.memory.textures,
        timeline: times.map((t) => Math.round(t * 10) / 10),
        avgMs: times.reduce((a, b) => a + b) / times.length,
        maxMs: Math.max(...times),
        tracked: h.hands.map((x) => x.tracked),
        phase: h.game.phase,
        score: h.game.score,
      }
    })
  const clearTimings = () =>
    p.evaluate(() => {
      __qaHook.lastFrames.length = 0
    })
  const sample = async () => {
    await p.waitForFunction(() => __qaHook.lastFrames.length >= 24)
    return metric()
  }
  const label = (text) =>
    p.waitForFunction((v) => document.querySelector('#start span').textContent === v, text, { timeout: 60000 })
  // Without a headset: one page that says so, and no court to download.
  const loads = []
  p.on('request', (r) => loads.push(r.url()))
  await p.goto(origin)
  await label('VR ONLY')
  assert(await p.locator('#start').isDisabled())
  assert.match(await p.locator('#note').innerText(), /헤드셋/)
  assert(await p.locator('#watch').isVisible())
  assert(!loads.some((u) => /\.(glb|mp4)$/.test(u)), 'the game loaded without a headset')
  await snap('headset')
  await p.setViewportSize({ width: 390, height: 844 })
  await snap('headset-phone')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390)
  await p.setViewportSize({ width: 1280, height: 720 })
  // Someone who played before the defaults changed.
  await p.evaluate(() =>
    localStorage.setItem('aerostrike-vr-3', JSON.stringify({ space: 2, pace: 0, guide: 1, skill: 0.2, tension: 26 }))
  )
  await p.addInitScript({
    content:
      fs.readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      ';window.device=new IWER.XRDevice(IWER.metaQuest2,{stereoEnabled:true});device.installRuntime({forceInstall:true});',
  })
  // One press on START goes straight into VR. The opening runs in there.
  await p.goto(origin + '?review=1&opening=1')
  await label('PRESS START')
  report.loadMs = await p.evaluate(() => Math.round(performance.now()))
  console.log('ready to press after', report.loadMs, 'ms')
  assert(await p.locator('#watch').isHidden())
  await snap('title')
  assert.equal(await p.evaluate(() => __qaHook.lastFrames.length), 0, 'the court ran behind the title')
  report.settings = await p.evaluate(() => {
    const { space, pace, guide, skill, tension, length, size } = __qaHook.s
    return { space, pace, guide, skill, tension, length, size }
  })
  assert.deepEqual(report.settings, { space: 1, pace: 2, guide: 0, skill: 0.5, tension: 26, length: 80, size: 120 })
  await p.locator('#start').click()
  await p.waitForFunction(() => __qaHook.renderer.xr.isPresenting)
  await p.waitForFunction(() => __qaHook.film.time > 1.5)
  await snap('xropening')
  assert.equal(await p.evaluate(() => __qaHook.ui.page), 'opening')
  const act = (k) => p.evaluate((k) => __qaHook.action(k), k)
  const button = async (id, value, hand = 'right') => {
    await p.evaluate(
      ([id, value, hand]) => device.controllers[hand].updateButtonValue(id, value),
      [id, value, hand]
    )
    await p.waitForTimeout(180)
  }
  await button('trigger', 1)
  await button('trigger', 0)
  assert.deepEqual(await p.evaluate(() => [__qaHook.ui.page, __qaHook.film.playing]), ['lobby', false])
  await p.waitForFunction(() => __qaHook.hands.every((h) => h.tracked))
  await snap('xrlobby')
  const checkVoices = async (lang) => {
    const voices = await p.evaluate(async (lang) => {
      const { sound } = __qaHook
      const urls = Array.from(sound.cache.keys()).filter(
        (u) => u.includes('/voice/') && u.includes('/en/') === !!lang
      )
      const buffers = await Promise.all(urls.map((u) => sound.load(u)))
      return buffers.filter((v) => v?.duration > 0.09).length
    }, lang)
    assert.equal(voices, lang ? 24 : 27)
    return voices
  }
  report.ko = await checkVoices(0)
  await act('lang')
  report.en = await checkVoices(1)
  await snap('xrlobby-en')
  await act('lang')
  for (const page of ['gear', 'setup', 'guidePage']) {
    await act(page)
    await snap('xr' + page)
    await act('back')
  }
  await p.evaluate(() => {
    __qaHook.s.mode = 1
    __qaHook.show('lobby')
  })
  await snap('xrmenu')
  // Point the controller ray at Grip fit on the doubles lobby, then squeeze.
  await p.evaluate(() => {
    const h = __qaHook,
      c = device.controllers.right
    c.quaternion.set(0, 0, 0, 1)
    c.position.set(0, h.head.p.y - 0.09 + ((512 - 137 - (5.5 * 850) / 8 + 4) * 1.48) / 1024, -0.38)
  })
  await p.waitForTimeout(220)
  await button('trigger', 1)
  await button('trigger', 0)
  await p.waitForFunction(() => __qaHook.ui.page === 'fit')
  await act('calibrate')
  await button('trigger', 1)
  await p.evaluate(() => (device.controllers.right.position.x += 0.05))
  await p.waitForTimeout(180)
  await button('trigger', 0)
  report.grip = await p.evaluate(() => __qaHook.s.grip)
  console.log('grip', report.grip)
  await p.evaluate(() => device.controllers.right.position.set(0.34, 1.36, -0.42))
  await act('back')
  await clearTimings()
  await act('play')
  report.xr = await sample()
  console.log('xr', report.xr)
  await clearTimings()
  report.xrSteady = await sample()
  await snap('xrmatch')

  await button('trigger', 1)
  await button('trigger', 0)
  await p.waitForFunction(() => __qaHook.game.count >= 1)
  report.xrFlight = await metric()
  assert.equal(report.xrFlight.phase, 'flight')
  assert(report.xrFlight.tris <= 150000 && report.xrFlight.calls <= 100)
  await p.waitForFunction(() => __qaHook.game.incoming && __qaHook.game.phase === 'flight')
  report.xrRally = await metric()
  assert(report.xrRally.tris <= 150000 && report.xrRally.calls <= 100)
  await p.screenshot({ path: dir + 'xrswing.png' })
  // The shuttle keeps its size, so it looks smaller the further away it is.
  const spread = await p.evaluate(async () => {
    const seen = []
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 30))
      seen.push([__qaHook.game.ball.z, __qaHook.bird.scale.x])
    }
    return { size: [...new Set(seen.map((v) => v[1]))], far: Math.max(...seen.map((v) => v[0])) - Math.min(...seen.map((v) => v[0])) }
  })
  assert(spread.size.length === 1 && spread.size[0] < 1.3, 'the shuttle changes size: ' + spread.size)
  report.umpire = await p.evaluate(() => {
    const { umpire, game } = __qaHook
    return { turn: umpire.turn.toArray(), height: umpire.mesh.geometry.boundingBox.max.y, phase: game.phase }
  })
  await p.waitForFunction(() => __qaHook.cadence.total >= 72)
  await button('y-button', 1, 'left')
  await button('y-button', 0, 'left')
  await p.waitForFunction(() => __qaHook.ui.page === 'pause')
  await snap('xrpause')
  report.xrCadence = await p.evaluate(() => {
    const h = __qaHook
    return {
      ...h.cadence.summary(),
      pressure: h.cadence.pressure,
      label: h.ui.data.rows.find(r => r.note?.startsWith('XR '))?.note,
    }
  })
  assert.match(report.xrCadence.label, /FPS.*P95/)
  assert(report.xrCadence.n >= 72 && report.xrCadence.n <= 360)
  assert(report.xr.tris <= 115000 && report.xrRally.tris <= 115000)
  report.paused = await p.evaluate(() => __qaHook.game.clock)
  await p.waitForTimeout(240)
  assert.equal(report.paused, await p.evaluate(() => __qaHook.game.clock))
  await act('resume')
  report.swings = []
  for (const hand of [0, 1]) {
    await p.evaluate((hand) => {
      const h = __qaHook
      h.action('end')
      Object.assign(h.s, { mode: 2, hand, pace: 0, opponent: hand + 1 })
      h.action('play')
      const ctrl = device.controllers[hand ? 'left' : 'right']
      ctrl.quaternion.set(0, 0, 0, 1)
      const session = h.renderer.xr.getSession()
      let attempts = 0,
        last = 0
      // Move the hand by elapsed time. A busy PC renders fewer frames, and a
      // fixed distance per frame would turn the same swing into a slow push.
      function track(ms) {
        const frames = Math.max(1, Math.min(8, (ms - last) / (1000 / 72)))
        last = ms
        if (h.ui.page || h.s.hand !== hand || h.game.hits || ++attempts > 850) return
        const g = h.game,
          b = g.ball,
          c = h.swing.head
        if (g.phase === 'flight') {
          const cap = 0.065 * frames,
            move = (d) => Math.max(-cap, Math.min(cap, d))
          const guide = g.flight.guide
          if (guide) {
            ctrl.position.x += move(guide.x - c.x)
            ctrl.position.y += move(guide.y - c.y)
            ctrl.position.z += move(
              guide.z - c.z + Math.max(-0.24, Math.min(0.24, (guide.t - g.t - 0.036) * 2.45))
            )
          }
        }
        session.requestAnimationFrame(track)
      }
      session.requestAnimationFrame(track)
    }, hand)
    await p.waitForFunction(() => __qaHook.game.hits > 0, null, { timeout: 40000 }).catch(() => {})
    report.swings.push(
      await p.evaluate(() => {
        const h = __qaHook
        return {
          hand: h.s.hand,
          hits: h.game.hits,
          shot: h.game.last,
          phase: h.game.phase,
          velocity: h.swing.velocity.length(),
          head: h.swing.head.toArray(),
          ball: h.game.ball.z,
        }
      })
    )
    console.log('swing', report.swings.at(-1))
    await act('pause')
  }
  await act('resume')
  // Leaving VR keeps the match. One press goes back into it, without the opening.
  const kept = await p.evaluate(() => __qaHook.game.hits)
  await act('exit')
  await label('CONTINUE')
  await snap('continue')
  await p.evaluate(() => {
    const xr = navigator.xr,
      open = xr.requestSession
    xr.requestSession = async () => {
      xr.requestSession = open
      throw Error('refused')
    }
  })
  await p.locator('#start').click()
  await p.waitForFunction(() => document.getElementById('note').textContent.includes('시작하지 못했습니다'))
  await snap('refused')
  await p.locator('#start').click()
  await p.waitForFunction(() => __qaHook.renderer.xr.isPresenting && __qaHook.hands.every((h) => h.tracked))
  await snap('xrback')
  assert.deepEqual(
    await p.evaluate(() => [__qaHook.ui.page, __qaHook.game.hits, __qaHook.film.playing]),
    ['pause', kept, false]
  )
  await act('exit')
  await label('CONTINUE')
  assert(report.swings.every((x) => x.hits > 0))
  // Shots really played with a tracked controller were learned and kept.
  report.learned = await p.evaluate(() => ({
    game: __qaHook.game.reader.habits.map((h) => h.n),
    stored: JSON.parse(localStorage.getItem('aerostrike-vr-habits'))?.map((h) => h.m[0]),
  }))
  console.log('learned', report.learned)
  assert(report.learned.game.some((n) => n > 0))
  assert.deepEqual(report.learned.stored, report.learned.game)
  assert(report.grip[0].some((v) => v !== 0))
  assert.equal(report.xr.eyes, 2)
  assert.deepEqual(errors, [])
  assert(report.xr.tris <= 150000 && report.xrRally.tris <= 150000)
  assert(report.xr.calls <= 100 && report.xrRally.calls <= 100)
  report.errors = errors
  fs.writeFileSync(dir + 'check.json', JSON.stringify(report, null, 2))
  console.log('OK')
  await ctx.close()
} finally {
  await browser.close()
}
