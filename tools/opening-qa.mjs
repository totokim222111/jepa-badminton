// The opening inside VR: plays with sound after a slow permission prompt, waits
// while the headset is off, ends in the lobby and never keeps anyone out.
//   node server.mjs &  node tools/opening-qa.mjs [url]
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] ?? 'http://127.0.0.1:8243/'
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--autoplay-policy=user-gesture-required', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const errors = []
async function enter(slow, block) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('pageerror', (e) => errors.push(e.message))
  if (block) await p.route('**/opening.mp4', (r) => r.abort())
  await p.addInitScript({
    content:
      fs.readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `;window.device=new IWER.XRDevice(IWER.metaQuest2,{stereoEnabled:true});device.installRuntime({forceInstall:true});
      const open=navigator.xr.requestSession.bind(navigator.xr);
      navigator.xr.requestSession=async(...a)=>{await new Promise(r=>setTimeout(r,${slow}));return open(...a)};`,
  })
  await p.goto(url + '?review=1&opening=1', { timeout: 90000 })
  await p.locator('#start:enabled').click({ timeout: 60000 })
  await p.waitForFunction(() => __qaHook.renderer.xr.isPresenting, null, { timeout: 20000 })
  return p
}
const time = (p) => p.evaluate(() => __qaHook.film.time)
const lobby = (p, ms = 5000) => p.waitForFunction(() => __qaHook.ui.page === 'lobby', null, { timeout: ms })

async function whole() {
  const p = await enter(7000)
  await p.waitForFunction(() => __qaHook.film.time > 1, null, { timeout: 15000 })
  assert.equal(await p.evaluate(() => __qaHook.film.muted), false)
  console.log('통과 허용 창이 7초 걸려도 소리와 함께 재생')
  await p.evaluate(() => device.updateVisibilityState('hidden'))
  await p.waitForTimeout(300)
  const at = await time(p)
  await p.waitForTimeout(700)
  assert.equal(await time(p), at)
  await p.evaluate(() => device.updateVisibilityState('visible'))
  await p.waitForFunction((at) => __qaHook.film.time > at + 0.3, at)
  console.log('통과 헤드셋을 벗으면 멈추고 쓰면 이어짐')
  await lobby(p, 40000)
  assert.equal(await p.evaluate(() => __qaHook.film.playing), false)
  console.log('통과 끝나면 로비')
  await p.close()
}
async function missing() {
  const p = await enter(0, true)
  await lobby(p)
  console.log('통과 영상이 없어도 로비')
  await p.close()
}
async function skipped() {
  const p = await enter(0)
  await p.waitForFunction(() => __qaHook.film.time > 0.5, null, { timeout: 15000 })
  await p.evaluate(() => device.controllers.left.updateButtonValue('y-button', 1))
  await lobby(p)
  console.log('통과 Y 버튼으로도 건너뜀')
  await p.close()
}
// One page at a time. Three courts at once can starve a busy PC's GPU.
for (const check of [whole, missing, skipped]) await check()
assert.deepEqual(errors, [])
await browser.close()
