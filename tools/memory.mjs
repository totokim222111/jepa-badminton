// Does what a rival learned survive every way of leaving? Needs a running server:
//   node server.mjs &  node tools/memory.mjs http://127.0.0.1:8243/
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = (process.argv[2] ?? 'http://127.0.0.1:8243/') + '?review=1'
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
await context.addInitScript({
  content:
    fs.readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
    ';window.device=new IWER.XRDevice(IWER.metaQuest2,{stereoEnabled:true});device.installRuntime({forceInstall:true});',
})
const errors = []
async function open() {
  const p = await context.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url)
  await ready(p)
  return p
}
const ready = (p) => p.waitForFunction(() => window.__qaHook && !document.querySelector('[data-key=play]')?.disabled, null, { timeout: 60000 })
const shots = (p) => p.evaluate(() => __qaHook.game.reader.habits.map((h) => [h.n, +Math.hypot(...h.w).toFixed(4)]))
const stored = (p) => p.evaluate(() => (JSON.parse(localStorage.getItem('aerostrike-vr-habits')) ?? []).map((h) => h.m[0]))
// Eight shots with a tell, through the same calls the game makes.
const teach = (p) =>
  p.evaluate(() => {
    const h = __qaHook.game.reader.habits[0]
    for (let i = 0; i < 8; i++) {
      const u = Float32Array.from({ length: 16 }, () => Math.random() * 2 - 1)
      h.score(h.guess(u, [0, 0, 0])[0], u[0] * 0.7)
      h.learn(u, [0, 0, 0], [u[0] * 0.7, 0, 0])
    }
  })
async function start(p, mode) {
  await p.evaluate((mode) => {
    __qaHook.s.mode = mode
    __qaHook.action('vr')
  }, mode)
  await p.waitForFunction(() => __qaHook.renderer.xr.isPresenting && __qaHook.hands.every((h) => h.tracked), null, { timeout: 20000 })
  await p.evaluate(() => __qaHook.action('play'))
  await p.waitForFunction(() => !__qaHook.ui.page)
}
const ways = {
  '랠리 종료(경기)': [0, (p) => p.evaluate(() => __qaHook.game.finish(0, 'out'))],
  '랠리 종료(연습)': [2, (p) => p.evaluate(() => __qaHook.game.finish(1, 'out'))],
  '일시정지': [0, (p) => p.evaluate(() => __qaHook.action('pause'))],
  '헤드셋 벗기': [0, (p) => p.evaluate(() => device.updateVisibilityState('hidden'))],
  'VR 종료': [0, (p) => p.evaluate(() => __qaHook.renderer.xr.getSession().end())],
  '탭 새로고침': [0, null],
}
let p = await open()
for (const [name, [mode, leave]] of Object.entries(ways)) {
  await start(p, mode)
  await teach(p)
  const before = await shots(p)
  if (leave) {
    await leave(p)
    await p.waitForTimeout(250)
    assert.equal((await stored(p))[0], before[0][0], name + ': not saved on the spot')
  }
  await p.reload()
  await ready(p)
  assert.deepEqual(await shots(p), before, name)
  console.log('통과', name, before[0][0] + '타')
}
await start(p, 0)
await teach(p)
const last = await shots(p)
await p.close({ runBeforeUnload: true })
await new Promise((r) => setTimeout(r, 600))
p = await open()
assert.deepEqual(await shots(p), last, 'closing the tab')
console.log('통과 탭 닫기', last[0][0] + '타')

// A tab left open in the lobby must not write its old copy back.
const idle = await open()
await start(p, 0)
await teach(p)
await p.evaluate(() => __qaHook.action('pause'))
const newest = await shots(p)
await idle.reload()
await idle.close({ runBeforeUnload: true })
await p.reload()
await ready(p)
assert.deepEqual(await shots(p), newest, 'an idle tab overwrote newer habits')
console.log('통과 다른 탭이 덮어쓰지 않음')

await p.evaluate(() => (__qaHook.action('forget'), __qaHook.action('forget')))
await p.reload()
await ready(p)
assert.deepEqual((await shots(p)).map((h) => h[0]), [0, 0, 0], 'forgetting')
console.log('통과 버릇 기억 지우기')

const cost = await p.evaluate(() => {
  const h = __qaHook.game.reader.habits, t = performance.now()
  for (let i = 0; i < 100; i++) localStorage.setItem('cost', JSON.stringify(h.map((x) => x.save())))
  localStorage.removeItem('cost')
  return (performance.now() - t) / 100
})
console.log('저장 1회', cost.toFixed(2), 'ms')
assert.deepEqual(errors, [])
await browser.close()
