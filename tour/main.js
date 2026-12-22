import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { venue } from '../src/venue.js'
import { makeBird } from '../src/view.js'
import { makeRacket } from '../src/arms/racket.js'
import { makeImpact } from '../src/impact.js'
import { clamp } from '../src/flight.js'
import { loadCast } from './actors.js'
import { Match, defaultSettings, base, eyeLevel } from './game.js'
import { makeTrail, liveStrings, vibration } from './feel.js'
import { pose, anchor, transform, applyGrip, solveGrip, buttonMenu, shape, Swing } from './control.js'
import { Sound } from './sound.js'
import { names, tr, layout, html, change } from './menu.js'
import { Cadence } from './cadence.js'
import { spatial } from './panel.js'
import { titleScreen } from './title.js'

const $ = (id) => document.getElementById(id)
const s = structuredClone(defaultSettings),
  storage = 'aerostrike-vr-3'
try {
  Object.assign(s, JSON.parse(localStorage.getItem(storage) || '{}'))
} catch {}
function save() {
  try {
    localStorage.setItem(storage, JSON.stringify(s))
  } catch {}
}
const params = new URLSearchParams(location.search),
  review = params.has('review')
let seed = 477
const rng = () =>
  review ? (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 : Math.random()
const t = (k) => tr(s, k)
// What each rival remembers about this player. It never leaves the browser.
const memory = 'aerostrike-vr-habits'
let habits
try {
  habits = JSON.parse(localStorage.getItem(memory) || 'null')
} catch {}
const game = new Match(s, event, rng, Array.isArray(habits) ? habits : [])
// Called after every rally and on every way out. Headsets come off mid-match.
// Nothing new means no write, so an idle tab cannot undo what another learned.
const taught = () => game.reader.habits.reduce((n, h) => n + h.n, 0)
let kept = taught()
function remember() {
  const n = taught()
  if (n === kept) return
  try {
    localStorage.setItem(memory, JSON.stringify(game.reader.habits.map((h) => h.save())))
    kept = n
  } catch {}
}
window.addEventListener('pagehide', remember)
const sound = new Sound(s)
const V = T.Vector3
const canvas = $('court'),
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
const scene = new T.Scene(),
  rig = new T.Group(),
  camera = new T.PerspectiveCamera(68, 1, 0.022, 65),
  arena = new T.Group()
const xr = renderer.xr
xr.enabled = true
xr.setReferenceSpaceType('local-floor')
xr.setFramebufferScaleFactor(0.85)
const cadence = new Cadence()
scene.add(rig, arena)
rig.add(camera)
const hemi = new T.HemisphereLight(0xfff6f1, 0xc9e4ff, 1.43),
  sun = new T.DirectionalLight(0xfff1d9, 1.55)
sun.position.set(-4, 7, 5)
const rim = new T.DirectionalLight(0xaccfff, 1.9)
rim.position.set(5, 3, -6)
scene.add(hemi, sun, rim)
const panel = spatial(scene, s),
  bat = makeRacket(true),
  bird = makeBird(arena),
  burst = makeImpact(arena)
scene.add(bat)
// Preserve the original 16 vanes and cork, but draw the entire shuttle in one pass.
function batchBird(head) {
  const pieces = head.children.map((o) => {
    o.updateMatrix()
    const g = o.geometry.applyMatrix4(o.matrix),
      tint = o.material.color
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    o.material.dispose()
    return g
  })
  const geo = mergeGeometries(pieces)
  pieces.forEach((g) => g.dispose())
  head.clear()
  head.add(
    new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ vertexColors: true, emissive: 0x77746c, side: T.DoubleSide })
    )
  )
}
batchBird(bird.head)
const trail = makeTrail(arena),
  strings = liveStrings(bat)
const marker = new T.Mesh(
  new T.RingGeometry(0.138, 0.154, 36),
  new T.MeshBasicMaterial({
    color: 0x68ffcf,
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    opacity: 0.79,
    depthWrite: false,
  })
)
arena.add(marker)
// A hairline ring closes on the fixed one over the last half second.
const cue = new T.Mesh(new T.RingGeometry(0.146, 0.15, 40), marker.material.clone())
arena.add(cue)
const pad = marker.clone()
pad.rotation.x = -Math.PI / 2
arena.add(pad)
const actors = []
const ui = { page: 'lobby', data: null }
let xrActive = false,
  needAnchor = false,
  active = false,
  supported = false,
  ready = false,
  notice = '',
  featured = 0,
  returnTo = 'lobby',
  shadow
let lastTime = 0,
  elapsed = 0,
  frozen = false,
  menuPressed = false,
  heldGrip = null,
  sessionSpace,
  missTime = 0
const raw = pose(),
  head = pose(),
  grip = pose(),
  swing = new Swing()
const hands = [0, 1].map(() => ({ aim: pose(), pose: pose(), down: false, ray: null, tracked: false }))
const aim = { x: 0.44, y: 0.36, until: 0, kind: 'drive', swung: -1 }
const prev = new V(),
  direction = new V(),
  up = new V(0, 1, 0),
  lastFrames = []
let footstep = 0,
  noticeTimer,
  swishAt = 0,
  impactAt = -1,
  best = false
function status(msg = '') {
  clearTimeout(noticeTimer)
  $('status').textContent = msg
  if (msg) noticeTimer = setTimeout(() => ($('status').textContent = ''), 3900)
}
function pulse(strength, duration, i = s.hand) {
  const pad = hands[i].pad
  if (!pad) return
  const vib = pad.hapticActuators?.[0]
  if (vib?.pulse) vib.pulse(strength, duration)?.catch(() => {})
  else
    pad.vibrationActuator
      ?.playEffect?.('dual-rumble', { duration, strongMagnitude: strength, weakMagnitude: strength })
      ?.catch(() => {})
}
function thump(o) {
  let wait = 0
  for (const [strength, ms] of vibration(o)) {
    if (wait) setTimeout(() => xrActive && !ui.page && pulse(strength, ms), wait)
    else pulse(strength, ms)
    wait += ms + 3
  }
}
function event(type, a, b, edge) {
  if (type === 'voice') sound.say(a, b)
  if (type === 'rest') remember()
  if (type === 'point') {
    sound.fx(game.message === 'netFault' ? 'cord' : 'land', 0.63, 1, game.ball)
    save()
    sound.fx(a ? 'gasp' : 'cheer', 0.43)
    if (b) show('over')
  }
  if (type === 'contact') {
    // First on the timeline: the hand and the ear. The flight is solved after.
    const o = b
    thump(o)
    sound.strike(o.kind, o.power, o.grade, 1 + (s.tension - 24) * 0.017 - o.edge * 0.12, game.ball)
    strings.strike(o, swing.velocity, grip.q)
    aim.swung = impactAt = elapsed
    return
  }
  if (type !== 'impact') return
  const me = a === -1,
    at = b.at(0),
    hard = b.kind === 'smash',
    power = clamp((b.speed - 10) / 65, 0.16, 1)
  impactAt = elapsed
  best = false
  if (!me || b.kind === 'serve') {
    sound.strike(b.kind, power, 1, 1, at, me)
    if (me) pulse(0.42, 26)
  }
  burst.fire(at, hard ? 3 : me ? 2 : 0, hard ? 0.55 + 0.45 * power : power, me ? 0.48 : 1.24)
  const runner = game.actors[a]
  if (runner && Math.hypot(runner.vx, runner.vz) > 2.4) sound.fx('brake', 0.16, 1, runner)
  if (game.count && game.count % 10 === 0) sound.fx('cheer', 0.2)
  if (me && b.kind !== 'serve' && b.speed * 3.6 > (s.record || 0)) {
    best = (s.record || 0) > 0
    s.record = Math.round(b.speed * 3.6)
  }
}
function resize() {
  if (xr.isPresenting) return
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
function show(page, note = '', align = false) {
  if (page && ['lobby', 'pause', 'over'].includes(page)) returnTo = page
  if (page) {
    cadence.break()
    remember()
  }
  ui.page = page
  notice = note
  if (page !== 'calibrate') heldGrip = null
  featured = active ? game.lineup[0] : Math.max(0, s.opponent - 1)
  ui.data = page ? layout(s, page, game, xrActive, supported, notice) : null
  if (page === 'pause' || page === 'over') {
    const label = cadence.label(s.lang)
    if (label) ui.data.rows.splice(2, 0, { note: label })
  }
  if (xrActive) {
    $('shell').hidden = $('hud').hidden = true
    panel.show(ui, head, align)
  } else {
    html(ui, s, featured)
    for (const btn of document.querySelectorAll('[data-key="play"],[data-key="vr"]')) btn.disabled = !ready
  }
  $('poster').hidden = active || xrActive
  if (page === 'pause' || page === 'lobby') sound.stop()
  if (page) swing.valid = false
  if (!ready) status(t('loading'))
  aim.until = 0
}
function toggle() {
  const p = ui.page
  if (!p) show('pause')
  else if (p === 'pause') show('')
  else if (p === 'lobby' || p === 'over') show(p)
  else show(returnTo)
}
function action(key, d = 0) {
  if (!key) return
  sound.unlock().catch(() => {})
  if (d) {
    change(s, key, d)
    save()
    if (!s.voice) sound.stop()
    else if (key === 'voice') sound.preload()
    if (key === 'theme') window.__applyCyberVenue?.(s.theme)
    if (key === 'hand' && active && game.mode === 1) {
      game.actors[2].hx = s.hand ? 1.39 : -1.39
      game.ready()
    }
    show(ui.page)
    return
  }
  if (key.startsWith('mode:')) {
    s.mode = +key[5]
    save()
    show('lobby')
    return
  }
  switch (key) {
    case 'lang':
      s.lang ^= 1
      sound.stop()
      sound.preload()
      save()
      show(ui.page)
      break
    case 'pause':
      toggle()
      break
    case 'resume':
      show('')
      break
    case 'back':
      show(returnTo)
      break
    case 'end':
    case 'lobby':
      active = false
      game.phase = 'idle'
      show('lobby')
      break
    case 'again':
    case 'play':
      if (!ready) return
      active = true
      cadence.reset()
      if (xrActive) xr.setFoveation(0.65)
      game.start()
      show('')
      break
    case 'vr':
      enterXR()
      break
    case 'exit':
      xr.getSession()?.end()
      break
    case 'align':
      needAnchor = true
      break
    case 'cancel':
      show('fit')
      break
    case 'forget':
      if (notice !== 'forgetAsk') {
        show('setup', 'forgetAsk')
        break
      }
      for (const h of game.reader.habits) h.clear()
      remember()
      show('setup', 'forgot')
      break
    case 'reset': {
      if (ui.page === 'fit') s.grip[s.hand] = [0, 0, 0, 0, 0, 0]
      else
        for (const k of ui.page === 'gear'
          ? ['weight', 'balance', 'shaft', 'length', 'size', 'tension']
          : ['space', 'pace', 'theme', 'sound', 'voice', 'guide', 'read', 'skill'])
          s[k] = defaultSettings[k]
      window.__applyCyberVenue?.(s.theme)
      save()
      show(ui.page)
      break
    }
    default:
      show(key)
  }
}
function bindUI() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    const { key, dir } = btn.dataset,
      keyboard = e.detail === 0
    action(key, Number(dir))
    if (keyboard)
      document.querySelector('[data-key="' + key + '"]' + (dir ? '[data-dir="' + dir + '"]' : ''))?.focus()
  })
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', (e) => {
    if (e.repeat || xrActive) return
    if (e.key === 'Escape') {
      toggle()
      return
    }
    if (e.code === 'Space' && !ui.page) {
      e.preventDefault()
      flatHit(false)
    }
  })
  window.addEventListener('blur', () => {
    if (!ui.page && !xrActive) show('pause')
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !ui.page) show('pause')
  })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  function point(e) {
    aim.x = e.clientX / innerWidth
    aim.y = e.clientY / innerHeight
  }
  canvas.addEventListener('pointermove', point)
  canvas.addEventListener('pointerdown', (e) => {
    if (xrActive || ui.page) return
    point(e)
    flatHit(e.button === 2 || e.shiftKey)
  })
}
function flatHit(drop) {
  if (!ready || ui.page) return
  if (game.phase === 'ready' && !game.auto) {
    game.serve({ nx: aim.x - 0.5, speed: drop ? 1 : 4 })
    return
  }
  if (game.phase !== 'flight' || !game.incoming || game.partnerBall) return
  aim.kind = drop ? 'drop' : aim.y < 0.32 ? 'smash' : aim.y > 0.66 ? 'clear' : 'drive'
  aim.until = elapsed + 0.26
  aim.swung = elapsed
  sound.fx('swipe', 0.34)
}
async function enterXR() {
  if (!ready || xrActive) return
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor'],
    })
    session.addEventListener('visibilitychange', () => {
      if (session.visibilityState !== 'visible' && !ui.page) show('pause')
    })
    await xr.setSession(session)
    sessionSpace = xr.getReferenceSpace()
    sessionSpace.addEventListener('reset', recenter)
    if (session.supportedFrameRates?.includes(72)) session.updateTargetFrameRate?.(72).catch(() => {})
    cadence.reset()
    xr.setFoveation(0.65)
    xrActive = true
    needAnchor = true
    menuPressed = false
    lastTime = 0
    if (!ui.page) show('pause')
  } catch (e) {
    status(t('unable'))
    if (xr.getSession()) xr.getSession().end()
  }
}
function recenter() {
  needAnchor = true
  if (!ui.page) show('pause')
}
xr.addEventListener('sessionend', () => {
  sessionSpace?.removeEventListener('reset', recenter)
  sessionSpace = null
  xrActive = false
  game.eye = eyeLevel
  heldGrip = null
  swing.valid = false
  panel.hide()
  rig.position.set(0, 0, 0)
  rig.quaternion.identity()
  rig.updateMatrixWorld(true)
  resize()
  show(active ? (game.phase === 'over' ? 'over' : 'pause') : 'lobby')
})
const gaze = new V(),
  body = { head: swing.head, normal: swing.normal, at: head.p, look: null, free: null }
function input(frame, dt, rawDT) {
  if (!frame || !sessionSpace) return
  const viewer = frame.getViewerPose(sessionSpace)
  if (!viewer) {
    if (!ui.page) show('pause')
    return
  }
  if (needAnchor && anchor(rig, viewer.transform)) {
    needAnchor = false
    transform(head, viewer.transform, rig)
    game.eye = clamp(head.p.y, 1.02, 1.92)
    show(ui.page || 'pause', '', true)
  }
  transform(head, viewer.transform, rig)
  // Standing, seated or short: shots arrive relative to the current eye level.
  // Slow enough that a crouch during a rally does not move the target.
  game.eye += (clamp(head.p.y, 1.02, 1.92) - game.eye) * Math.min(1, dt * 0.7)
  let menu = false
  for (const h of hands) {
    h.tracked = false
    h.ray = null
    h.pad = null
  }
  for (const src of frame.session.inputSources) {
    if (!src.gamepad || src.handedness === 'none') continue
    const h = hands[src.handedness === 'right' ? 0 : 1]
    h.pad = src.gamepad
    menu ||= buttonMenu(src)
    const ray = (ui.page || menu) && frame.getPose(src.targetRaySpace, sessionSpace)
    if (ray) h.ray = transform(h.aim, ray.transform, rig)
    const p = src.gripSpace && frame.getPose(src.gripSpace, sessionSpace)
    if (p) {
      transform(h.pose, p.transform, rig)
      h.tracked = true
    }
  }
  if (menu && !menuPressed) toggle()
  menuPressed = menu
  const hand = hands[s.hand]
  if (hand.tracked) {
    missTime = 0
    raw.p.copy(hand.pose.p)
    raw.q.copy(hand.pose.q)
    applyGrip(grip, raw, s.grip[s.hand])
  } else {
    swing.valid = false
    heldGrip = null
    if (!ui.page && (missTime += dt) > 0.6) show('pause')
  }
  const picks = panel.point(hands, pulse)
  for (const [i, h] of hands.entries()) {
    const pressed = !!h.pad?.buttons[0]?.pressed
    if (pressed && !h.down) {
      const pick = picks[i]
      if (ui.page === 'calibrate' && i === s.hand && hand.tracked) {
        heldGrip = { p: grip.p.clone(), q: grip.q.clone() }
        show('calibrate', 'grabbing')
      } else if (ui.page && pick) {
        pulse(0.22, 24, i)
        action(pick.key, pick.d)
      } else if (!ui.page && h.tracked) {
        // The racket face aims a trigger serve. Point it at the floor to drop it short.
        if (i === s.hand)
          game.serve({ speed: swing.normal.y < -0.55 ? 1.5 : 5.5, nx: swing.normal.x, ny: 0 })
        else game.release(h.pose.p)
      }
    }
    if (i === s.hand && heldGrip && h.down && !pressed) {
      const result = solveGrip(raw, heldGrip)
      if (result) {
        s.grip[i] = result
        save()
      }
      show('fit', result ? 'saved' : 'limit')
    }
    h.down = pressed
  }
  if (heldGrip) {
    grip.p.copy(heldGrip.p)
    grip.q.copy(heldGrip.q)
  }
  // Everything a rival across the net could see of the player. Quest 2 has
  // no eye tracking, so the gaze is the direction of the head.
  const other = hands[s.hand ^ 1]
  body.look = gaze.set(0, 0, -1).applyQuaternion(head.q)
  body.free = other.tracked ? other.pose.p : null
  game.body = hand.tracked ? body : null
  if (hand.tracked && !ui.page) {
    swing.sync(grip, s, rawDT)
    const speed = swing.velocity.length()
    if (speed > 3.7 && elapsed > swishAt) {
      sound.fx('swipe', Math.min(0.62, 0.1 + speed * 0.027), Math.min(1.5, 0.85 + speed * 0.026))
      swishAt = elapsed + 0.31
    }
  }
}
function desktop(dt) {
  const menu = !active,
    portrait = innerWidth <= 800 && innerHeight > innerWidth
  camera.position.set(0, menu ? 1.35 : 1.76, menu ? 2.65 : base)
  camera.rotation.set(menu ? -0.03 : -0.15, 0, 0)
  camera.fov = menu ? (portrait ? 49 : 36) : portrait ? 86 : 73
  camera.updateProjectionMatrix()
  head.p.copy(camera.position)
  head.q.copy(camera.quaternion)
  if (menu) return
  const reach = s.hand ? -1 : 1,
    k = Math.sin(Math.PI * clamp((elapsed - aim.swung) / 0.31))
  const x = game.incoming && game.phase === 'flight' ? game.ball.x : reach * 0.32
  grip.p.set(x + reach * (0.14 - 0.22 * k), 1.12 + (1 - aim.y) * 0.16, base - 0.52 - 0.16 * k)
  grip.q.setFromEuler(new T.Euler(-0.54 - 0.66 * k, (0.5 - aim.x) * 1.3, reach * (0.29 - 0.72 * k)))
  swing.sync(grip, s, dt)
  // No body on a flat screen. Only the racket can be read.
  body.look = body.free = null
  game.body = body
  if (
    !ui.page &&
    aim.until >= elapsed &&
    game.incoming &&
    game.phase === 'flight' &&
    !game.partnerBall &&
    game.ball.z > base - 1.28 &&
    game.ball.z < base + 0.09
  ) {
    const power = aim.kind === 'smash' ? 17 : aim.kind === 'drop' ? 1.6 : 8
    if (
      game.swing({
        nx: (aim.x - 0.5) * 1.96,
        ny: aim.kind === 'clear' ? 0.46 : 0,
        speed: power,
        vx: 0,
        vy: aim.kind === 'smash' ? -4 : 0,
        off: Math.abs(game.ball.z - base + 0.72) * 0.95,
      })
    )
      aim.until = 0
  }
}
function hud() {
  const g = game,
    voice = sound.busy,
    drill = g.mode === 2
  const score = drill
    ? t('returns') + ' ' + g.hits + '   ' + t('feeds') + ' ' + g.score[1]
    : t(g.mode === 1 ? 'pair' : 'single') + '   ' + g.score.join('  –  ') + '   / ' + g.goal
  const mark = best ? 'newBest' : g.tell || (g.grade === 2 ? 'clean' : g.grade === 0 ? 'edge' : '')
  const stat = g.last
    ? t(g.last) + '  ' + Math.round(g.speed) + ' km/h' + (mark ? '  ·  ' + t(mark) : '')
    : ''
  const sub = voice ? t(names[voice.i]) + '   ' + voice.text[s.lang] : ''
  let hint = ''
  if (g.phase === 'ready')
    hint = g.auto
      ? t(g.waiting ? 'waiting' : 'wait')
      : xrActive
        ? t('트리거 또는 스윙으로 서브|Trigger or swing to serve')
        : t('클릭 · 탭으로 서브|Click or tap to serve')
  if (g.phase === 'point')
    hint = t(g.message) + '  ·  ' + (drill ? t('rally') + ' ' + g.count : t(g.winner ? 'lost' : 'point'))
  if (g.phase === 'flight' && g.incoming) {
    if (g.partnerBall) hint = t('ally')
    else if (g.flight.chance) hint = t('chance')
    else if (s.guide && g.flight.guide && g.ball.z > base - 1.96) hint = t('swing')
  }
  if (xrActive) panel.status(score, hint || stat, sub)
  else
    for (const [id, text] of Object.entries({ score, hint, caption: sub, stat }))
      if ($(id).textContent !== text) $(id).textContent = text
}
const lobby = { x: 0, z: 0, vx: 0, vz: 0 }
function render(dt) {
  const lobbyView = !active && !xrActive
  arena.visible = !lobbyView
  bat.visible = !lobbyView && (!xrActive || hands[s.hand].tracked)
  for (const a of actors) {
    a.group.visible = false
    a.group.scale.setScalar(1)
  }
  if (lobbyView) {
    const dy = camera.position.z * Math.tan((camera.fov * Math.PI) / 360)
    const mobile = innerWidth <= 800 && innerHeight > innerWidth
    lobby.x = dy * camera.aspect * (mobile ? 0.26 : 0.46)
    actors[featured].detail(0)
    actors[featured].draw(lobby, null, 0, elapsed, dt, 0, true)
    actors[featured].group.position.y = mobile ? 0.5 : 0.145
    actors[featured].group.scale.setScalar(mobile ? 0.91 : 1)
  } else {
    shape(bat, s)
    bat.position.copy(grip.p)
    bat.quaternion.copy(grip.q)
    strings.draw(dt)

    const g = game,
      b = g.ball
    bird.obj.visible = active && !ui.page
    const moving = g.phase === 'flight' || g.phase === 'point'
    if (moving && Math.hypot(b.vx, b.vy, b.vz) > 0.35) {
      direction.set(-b.vx, -b.vy, -b.vz).normalize()
      bird.obj.quaternion.setFromUnitVectors(up, direction)
      if (g.phase === 'flight') bird.head.rotation.y = elapsed * 47
    } else if (!moving) bird.obj.quaternion.identity()
    const far = 1.15 + clamp((base - b.z - 1) / 7) * 1.85
    bird.obj.position.copy(b)
    bird.obj.scale.setScalar(far)
    if (bird.obj.visible) trail.draw(g, xrActive ? head.p : camera.position, far)
    else trail.mesh.visible = false
    // No ring on a ball that is going out. Reading it is part of the rally.
    const target = g.phase === 'flight' && g.incoming && !g.partnerBall && g.flight.guide
    marker.visible = active && !ui.page && !!s.guide && !!target
    cue.visible = false
    if (marker.visible) {
      const wait = (target.t - g.t) / g.rate
      marker.position.set(target.x, target.y, target.z)
      cue.visible = wait > 0 && wait < 0.55
      cue.position.copy(marker.position)
      cue.scale.setScalar(1 + Math.max(0, wait) * 1.5)
      marker.material.color.setHex(g.flight.chance ? 0xffcf5a : 0x68ffcf)
      cue.material.color.copy(marker.material.color)
      cue.material.opacity = 0.85 * clamp((0.55 - wait) * 4)
      marker.material.opacity = clamp((base - b.z - 0.45) * 0.65, 0.18, 0.72)
    }
    pad.visible = marker.visible
    pad.position.set(marker.position.x, 0.012, marker.position.z)
    shadow?.setVisible(active)
    if (xrActive && !active && ui.page === 'lobby' && s.opponent) {
      lobby.x = s.hand ? 1.71 : -1.71
      lobby.z = base - 2.54
      actors[featured].detail(0)
      actors[featured].draw(lobby, null, 0, elapsed, dt, 0, true)
      actors[featured].group.rotation.y = s.hand ? -0.46 : 0.46
      shadow.setVisible(true)
      shadow.update([lobby], { x: 0, z: 0, y: 0, hidden: true })
      lobby.z = 0
    }
    if (active) {
      shadow.update(g.actors, b)
      g.actors.forEach((a, i) => {
        const athlete = actors[a.id]
        // Stable roles avoid switching topology mid-stroke as players move.
        // Only the distant pair need reduced detail at normal cadence.
        const level = i === 2 ? (cadence.pressure ? 1 : 0) : (cadence.pressure ? 3 : 2)
        athlete.detail(xrActive && g.mode === 1 ? level : 0)
        if (athlete.resolved === a || (ui.page && athlete.shown === a)) {
          athlete.resolved = null
          athlete.group.visible = true
        } else athlete.draw(a, g, i, elapsed, dt, sound.mouth(a.id), false, xrActive)
        athlete.shown = a
      })
      // Repainting the board uploads a texture. Keep it off the contact frame.
      if (!ui.page && elapsed - impactAt > 0.03) hud()
    }
    burst.draw(dt, camera)
  }
  renderer.render(scene, camera)
}
function frame(ms, xrf) {
  if (!ready || frozen) return
  const rawDT = lastTime ? (ms - lastTime) / 1000 : 1 / 72,
    dt = clamp(rawDT, 0.001, 0.05)
  lastTime = ms
  elapsed += dt
  if (review) {
    lastFrames.push(rawDT * 1000)
    if (lastFrames.length > 240) lastFrames.shift()
  }
  if (xrActive) input(xrf, dt, rawDT)
  else desktop(dt)
  if (!ui.page && active) {
    if (xrActive && cadence.sample(ms)) xr.setFoveation(cadence.pressure ? 0.9 : 0.65)
    prev.copy(game.ball)
    sound.listen(head.p, head.q)
    const flight = game.flight,
      phase = game.phase
    game.tick(dt)
    if (game.incoming && !game.partnerBall && flight === game.flight && game.last === 'smash')
      if (prev.z < base - 0.2 && game.ball.z >= base - 0.2) sound.fx('pass', 0.55, 1, game.ball)
    if (xrActive && swing.valid && flight === game.flight && phase === game.phase) swing.sweep(game, prev, dt)
    if (game.actors.some((a) => Math.hypot(a.vx, a.vz) > 2.6) && elapsed > footstep) {
      sound.fx('foot', 0.23)
      footstep = elapsed + 0.28
    }
  }
  render(dt)
}
async function boot() {
  bindUI()
  resize()
  show('lobby')
  const support = navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)
  const [tex, players] = await Promise.all([
    new T.TextureLoader().loadAsync('/src/arena.png'),
    loadCast(renderer),
  ])
  actors.push(...players)
  // Resolve the same pose used for this rendered frame before awarding an AI return.
  game.contactCheck = (a, i, dt) => {
    const athlete = actors[a.id]
    athlete.draw(a, game, i, elapsed, dt, sound.mouth(a.id), false, xrActive)
    athlete.resolved = a
    return athlete.onStrings()
  }
  supported = !!(await support)
  shadow = venue(arena, tex, true, true)
  window.__applyCyberVenue(s.theme)
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromScene(room, 0.04, 0.1, 60, { size: 64 }).texture
  pmrem.dispose()
  room.dispose()
  bat.traverse((m) => {
    if (m.material?.isMeshStandardMaterial) {
      m.material.envMap = env
      m.material.envMapIntensity = 0.46
    }
  })
  actors.forEach((a) => scene.add(a.group))
  for (const a of actors) {
    a.group.visible = true
    a.draw(lobby, null, 0, 0, 0.01, 0, true)
    a.root.traverse((o) => {
      if (o.material?.map) renderer.initTexture(o.material.map)
    })
    await renderer.compileAsync(a.group, camera, scene)
    a.group.visible = false
  }
  await renderer.compileAsync(scene, camera)
  // Force the first skinned draws, texture uploads and program variants off screen.
  canvas.style.visibility = 'hidden'
  camera.position.set(0, 1.64, base)

  for (const a of actors) {
    a.group.visible = true
    a.group.getObjectByName('Swing').visible = true
  }
  bat.position.set(0.24, 1.1, base - 0.62)
  // Otherwise their first draw lands on the first hit.
  trail.mesh.visible = cue.visible = true
  for (const level of [0, 1, 2, 3]) {
    for (const a of actors) a.detail(level)
    renderer.render(scene, camera)
    await new Promise(resolve => requestAnimationFrame(resolve))
  }
  for (const a of actors) a.detail(0)
  for (const a of actors) a.group.getObjectByName('Swing').visible = false
  render(0.01)
  canvas.style.visibility = ''
  await new Promise((resolve) => requestAnimationFrame(resolve))
  ready = true
  status()
  show(ui.page)
  renderer.setAnimationLoop(frame)
  if (review)
    window.__qaHook = {
      game,
      cadence,
      s,
      actors,
      scene,
      arena,
      renderer,
      camera,
      bat,
      ui,
      sound,
      head,
      grip,
      rig,
      action,
      show,
      hands,
      swing,
      strings,
      trail,
      lastFrames,
      freeze: (v) => {
        frozen = v
      },
      step: (dt) => {
        elapsed += dt
        game.tick(dt)
        render(dt)
      },
      render: (dx = 0, dy = 0) => {
        camera.setViewOffset(innerWidth, innerHeight, dx, dy, innerWidth, innerHeight)
        render(0)
        camera.clearViewOffset()
      },
      flatHit,
    }
}
if (review && !params.has('title')) $('title').remove()
else titleScreen({ english: s.lang === 1, quiet: () => !s.sound, done: () => ui.page && show(ui.page) })
boot().catch((e) => {
  console.error(e)
  $('status').innerHTML = '<button>' + t('failed') + '</button>'
  $('status').onclick = () => location.reload()
})
