import fs from 'node:fs'
import { chromium } from 'playwright'
if (process.platform === 'win32' && !process.env.NODE_OPTIONS?.includes('isolate-chromium.cjs'))
  throw Error('BrowserStation required')
const [name = 'profile', origin = 'http://127.0.0.1:8243/'] = process.argv.slice(2)
if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('Invalid label')
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'win32' ? { channel: 'chrome' } : {}),
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  await p.addInitScript({
    content:
      fs.readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      ';window.device=new IWER.XRDevice(IWER.metaQuest2,{stereoEnabled:true});device.installRuntime({forceInstall:true});',
  })
  await p.goto(origin + '?review=1')
  await p.waitForFunction(() => !!window.__qaHook, null, { timeout: 90000 })
  await p.locator('[data-key="vr"]').first().click()
  await p.waitForFunction(() => __qaHook.hands.every((h) => h.tracked))
  const report = await p.evaluate(async (pressured) => {
    const h = __qaHook,
      r = h.renderer,
      g = h.game,
      xr = r.xr.getSession()
    h.freeze(true)
    Object.assign(h.s, { mode: 1, opponent: 1, partner: 2, level: 2, goal: 21 })
    h.action('play')
    if (pressured) {
      for (let i = 0; i <= 144; i++) h.cadence.sample((i * 1000) / 36)
      if (!h.cadence.pressure) throw Error('Expected reduced geometry')
      r.xr.setFoveation(0.9)
    }
    const gl = r.getContext(),
      ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const samples = [],
      pending = [],
      gpu = []
    const render = r.render.bind(r)
    let draw = 0,
      solve = 0,
      pass = 0
    r.render = (...args) => {
      let query
      if (ext && pending.length < 24 && pass === 2) {
        query = gl.createQuery()
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
      }
      const t = performance.now()
      render(...args)
      draw += performance.now() - t
      if (query) {
        gl.endQuery(ext.TIME_ELAPSED_EXT)
        pending.push(query)
      }
    }
    for (const a of h.actors) {
      const fn = a.draw
      a.draw = (...args) => {
        const t = performance.now(),
          z = fn(...args)
        solve += performance.now() - t
        return z
      }
    }
    const hits = []
    const next = () => new Promise((resolve) => xr.requestAnimationFrame(resolve))
    let last = await next()
    // Separate XR callbacks without game work, repeatable match and idle control.
    for (const [mode, n] of [
      [0, 64],
      [1, 56],
      [2, 320],
      [3, 64],
    ]) {
      pass = mode
      for (let i = 0; i < n; i++) {
        const ms = await next(),
          gap = ms - last
        last = ms
        draw = solve = 0
        if (ext && pending.length) {
          if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            while (pending.length) gl.deleteQuery(pending.shift())
          } else
            while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
              const q = pending.shift()
              gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
              gl.deleteQuery(q)
            }
        }
        const begin = performance.now()
        if (mode === 1 || mode === 2) {
          const count = g.count
          if (g.phase === 'ready') g.serve()
          if (g.incoming && !g.partnerBall && g.phase === 'flight' && g.ball.z > 3.69)
            g.swing({ speed: 6, nx: g.hits % 2 ? 0.69 : -0.67, ny: 0.05, off: 0.24, vx: 1, vy: -1 })
          h.step(1 / 72)
          if (g.count > count) hits.push(g.last)
        }
        const cpu = performance.now() - begin
        if (mode !== 1 && i > 0)
          samples.push({
            mode,
            gap,
            solve,
            draw,
            cpu,
            other: cpu - draw - solve,
            tris: r.info.render.triangles / 2,
            calls: r.info.render.calls / 2,
          })
      }
    }
    for (const q of pending) gl.deleteQuery(q)
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const sorted = (a) => a.slice().sort((a, b) => a - b)
    const stats = (a) => {
      if (!a.length) return null
      const s = sorted(a),
        pct = (p) => +s[Math.ceil(p * s.length) - 1].toFixed(3)
      return { n: s.length, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), max: pct(1) }
    }
    const play = samples.filter((x) => x.mode === 2)
    const metrics = Object.fromEntries(
      ['gap', 'solve', 'draw', 'cpu', 'other', 'tris', 'calls'].map((k) => [k, stats(play.map((x) => x[k]))])
    )
    const vp = r.xr.getCamera().cameras[0].viewport
    const details = {
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'hidden',
      eye: [vp.z, vp.w],
      empty: stats(samples.filter((x) => x.mode !== 2).map((x) => x.gap)),
      ...metrics,
      gpu: stats(gpu),
      hits,
    }
    await xr.end()
    return details
  }, process.argv[4] === 'pressure')
  if (errors.length) throw Error(errors.slice(0, 3).join(' / '))
  fs.mkdirSync('.cache/qa', { recursive: true })
  fs.writeFileSync('.cache/qa/' + name + '.json', JSON.stringify(report, null, 2))
  console.log(report)
  await p.close()
} finally {
  await browser.close()
}
