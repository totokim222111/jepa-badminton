// Synthetic players for the reading model, run through the game itself.
//   node tools/strokes.mjs <out.bin> <players> <first player>
// The racket swings about a moving pivot and goes through the real tracking,
// contact and flight code, so inputs and labels match what the headset sees.
// Each player has their own tells. Their kind, strength and sign vary, and
// some players show none, because the right ones for a real person are unknown.
import fs from 'node:fs'
import { Vector3 as V, Quaternion as Q, Matrix4 } from 'three'
import { Match, defaultSettings, base, shot, hitShuttle, help, spec } from '../tour/game.js'
import { Swing } from '../tour/control.js'
import { sample, CHANNELS, rate as sampling } from '../tour/stroke-model.js'

export const KEEP = 34
export const WIDTH = KEEP * CHANNELS + KEEP + 8
export function lcg(seed) {
  let s = (seed * 2654435761) >>> 0
  const next = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 5; i++) next()
  return next
}
const length = spec(defaultSettings, 10).head,
  yAxis = new V(0, 1, 0)
const smooth = (a, b, t) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
const bump = (c, w, t) => Math.exp(-(((t - c) / w) ** 2))
export function makePlayer(seed, alien = false) {
  const r = lcg(seed + 1),
    n = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()),
    tell = (mean) => (r() < 0.62 ? mean + n() * 0.75 : 0)
  const eye = 1.05 + 0.8 * r(),
    hasFree = r() < 0.92
  // Any motion can be somebody's tell: a random direction for each channel.
  const wild = Array.from({ length: 9 }, () => (r() < 0.22 ? n() : 0))
  return {
    r, n, alien, eye, wild, wildAt: -0.5 + 0.38 * r(), wildFor: 0.08 + 0.12 * r(), held: r() < 0.5,
    set: Array.from({ length: 5 }, () => n() * 0.09),
    grip: { p: new V(0.24, eye - 0.42, base - 0.38), q: new Q() },
    body: { look: { x: 0, y: 0, z: -1 }, at: { x: 0, y: eye, z: base + 0.06 }, free: hasFree ? { x: -0.26, y: eye - 0.52, z: base - 0.2 } : null },
    gaze: tell(0.5), gazeAt: -0.5 + 0.3 * r(), gazeFor: 0.09 + 0.12 * r(), pitch: tell(0.2),
    free: tell(0.4), freeY: tell(0), lean: tell(0.35), prep: tell(0.3), depth: tell(0.2),
    track: 0.45 + 0.5 * r(), when: -0.42 + 0.18 * r(),
    noise: 0.15 + 0.5 * r(), fake: r() < 0.35 ? 0.1 + 0.25 * r() : 0,
    side: n() * 0.25, wide: 0.35 + 0.5 * r(), strong: 0.6 + 0.8 * r(),
    x: n() * 0.06, open: r() * 0.8, settle: -0.03 - 0.11 * r(),
    pace: Math.floor(r() * 3), level: 1 + Math.floor(r() * 3),
  }
}
// One stroke at an incoming shuttle: `pose(t)` moves the racket and the body,
// with t in seconds from contact. `forced` fixes the lateral aim. `faked`
// decides whether the body shows the other side. With `skill`, the player has
// learned where the racket sends the shuttle at that setting and turns the
// face to suit. Without it they swing as the training data was made.
export function intend(p, f, pace, { forced, faked = p.r() < p.fake, skill } = {}) {
  const { r, n } = p
  if (!f.guide || f.net) return null
  const at = Math.min(f.end - 0.05, f.guide.t + n() * 0.03), hit = f.at(at)
  if (hit.z < base - 1.35 || hit.z > base + 0.15 || hit.y < 0.3) return null
  const tc = at / pace, ry = hit.y / p.eye
  const a = forced ?? Math.max(-1, Math.min(1, p.side + n() * p.wide)),
    u = r()
  // Stroke from the height of the shuttle.
  let kind, speed, ny, vy
  if (ry > 1.08) kind = u < 0.5 ? 'smash' : u < 0.82 ? 'clear' : 'drop'
  else if (ry > 0.72) kind = u < 0.62 ? 'drive' : u < 0.86 ? 'clear' : 'drop'
  else kind = u < 0.75 ? 'lift' : 'drop'
  const k = (lo, hi) => (lo + (hi - lo) * r()) * p.strong
  if (kind === 'smash') (speed = k(9, 20)), (ny = -0.02 - 0.3 * r()), (vy = -0.1 - 0.35 * r())
  else if (kind === 'clear') (speed = k(6, 14)), (ny = 0.24 + 0.34 * r()), (vy = 0.05 + 0.4 * r())
  else if (kind === 'lift') (speed = k(4, 10)), (ny = 0.28 + 0.4 * r()), (vy = 0.2 + 0.5 * r())
  else if (kind === 'drop') (speed = 1 + 1.5 * r()), (ny = 0.1 * r()), (vy = -0.1 + 0.3 * r())
  else (speed = k(5, 15)), (ny = -0.06 + 0.2 * r()), (vy = -0.12 + 0.3 * r())
  // Shaft: up for overheads, out to the side for drives, down for lifts.
  const back = hit.x < -0.1 && ry < 1.05
  const tilt = [n(), n(), n()], R = (kind === 'drop' ? 0.55 : 0.7) + 0.35 * r(), share = 0.72 + 0.2 * r()
  const wind = kind === 'drop' ? 0.25 + 0.4 * r() : 0.7 + 1.5 * r(), twist = n() * 0.35 * Math.min(1, speed / 10)
  const rise = ny, off = [(r() - 0.5) * 0.12, (r() - 0.5) * 0.14]
  const natural = (a) => Math.asin(Math.max(-0.9, Math.min(0.9, a * 0.92)))
  function learned(a) {
    const aim = new V(), vel = new V(0.35 * a, vy, -1).normalize().multiplyScalar(speed)
    let best = [natural(a), ny], least = Infinity
    const attempt = (yaw, tilt) => {
      const rise = ny + tilt, face = new V(Math.sin(yaw) * Math.cos(rise), Math.sin(rise), -Math.cos(yaw) * Math.cos(rise))
      aim.copy(face).multiplyScalar(0.82 * Math.max(face.dot(vel), 0.3)).addScaledVector(vel, 0.18)
      const o = shot(defaultSettings, { speed, nx: face.x, ny: face.y, vx: vel.x, vy: vel.y, off: 0 }, hit, () => 0.5),
        f = hitShuttle(hit, o, aim, help(skill))
      const lost = f.net || f.target.z < -6.5 || Math.abs(f.target.x) > 2.45
      const cost = Math.abs(f.target.x - 2.3 * a) + 0.4 * Math.abs(tilt) + (lost ? 9 : 0)
      if (cost < least) (least = cost), (best = [yaw, rise])
    }
    // First the height that works, then the side, then the height once more.
    const lifts = [0, 0.12, 0.26, 0.42, -0.12]
    for (const t of lifts) if (least > 5) attempt(natural(a) * 0.5, t)
    const t = best[1] - ny
    for (let i = -6; i <= 6; i++) attempt(i * 0.18, t)
    if (least > 5) for (const t of lifts) attempt(best[0], t)
    return best
  }
  function plan(a) {
    const [yaw, ny] = skill === undefined ? [natural(a), rise] : learned(a)
    const normal = new V(Math.sin(yaw) * Math.cos(ny), Math.sin(ny), -Math.cos(yaw) * Math.cos(ny)).normalize()
    const vel = new V(0.35 * a + 0.12 * tilt[1], vy, -1).normalize().multiplyScalar(speed)
    const shaft = ry > 1.08 ? new V(0.15 + 0.3 * tilt[0], 1, 0.1) : ry > 0.72 ? new V(back ? -1 : 1, 0.35 + 0.3 * tilt[0], 0) : new V(back ? -0.7 : 0.7, -0.75, 0)
    shaft.addScaledVector(normal, -shaft.dot(normal)).normalize()
    const behind = normal.clone().negate(), X = new V().crossVectors(shaft, behind)
    const face = new Q().setFromRotationMatrix(new Matrix4().makeBasis(X, shaft, behind))
    const across = vel.clone().addScaledVector(shaft, -vel.dot(shaft)), omega = (across.length() * share) / R
    const drift = vel.clone().addScaledVector(across, -share).clampLength(0, 3.2)
    const pivot = new V(hit.x, hit.y, hit.z).add(new V(off[0], off[1], 0).applyQuaternion(face)).addScaledVector(shaft, -R)
    return { shaft, face, omega, drift, pivot, axis: new V().crossVectors(shaft, across).normalize(), tau: Math.max(0.03, wind / Math.max(omega, 0.5)) }
  }
  const turn = new Q(), spin = new Q(), arm = new V()
  function place(out, o, t) {
    turn.setFromAxisAngle(o.axis, o.omega * o.tau * Math.tanh(t / o.tau))
    arm.copy(o.shaft).applyQuaternion(turn)
    out.p.copy(o.pivot).addScaledVector(o.drift, 0.12 * Math.tanh(t / 0.12)).addScaledVector(arm, R - length)
    spin.setFromAxisAngle(yAxis, twist * Math.max(-1.6, Math.min(0.4, t / 0.09)))
    out.q.copy(turn).multiply(o.face).multiply(spin)
  }
  // The backswing only hints at the final direction. The wrist settles it late,
  // and how late depends on the player.
  const real = plan(a), early = plan(Math.max(-1, Math.min(1, p.open * a + (1 - 0.6 * p.open) * (p.side + n() * 0.55))))
  const rest = { p: new V(0.24 + p.x, p.eye - 0.42 + n() * 0.05, base - 0.38 + n() * 0.05), q: new Q().setFromAxisAngle(new V(n() * 0.3 + 1, n() * 0.3, 0).normalize(), -0.5) }
  const ready = -0.62 + 0.25 * r(), restX = 0.24 + p.x + n() * 0.05
  // What the body gives away. A fake shows the other side.
  const show = (faked ? -a : a), scale = () => Math.exp(n() * 0.35 * p.noise * 2), jit = () => n() * p.noise * 0.35
  const cue = { gaze: p.gaze * (show * scale() + jit()), free: p.free * (show * scale() + jit()), lean: p.lean * (show * scale() + jit()), prep: p.prep * (show * scale() + jit()), wild: show * scale() + jit(), alien: show * scale() + jit() }
  // Beyond arm's reach the feet have to go too.
  const walk = Math.sign(hit.x) * Math.max(0, 0.7 * Math.abs(hit.x) - 0.65)
  const wander = [n() * 0.04, n() * 0.06, n() * 0.04]
  const deep = (['clear', 'lift'].includes(kind) ? 1 : kind === 'drop' ? -1 : 0) * (faked ? -1 : 1)
  const w = [r() * 6, r() * 6, r() * 6]
  const grip = p.grip, body = p.body, late = { p: new V(), q: new Q() }, look = new V()
  function pose(t, ball) {
    // Racket.
    place(grip, early, t)
    place(late, real, t)
    const settle = smooth(p.settle - 0.11, p.settle, t)
    grip.p.lerp(late.p, settle)
    grip.q.slerp(late.q, settle)
    const blend = smooth(ready, ready + 0.28, t)
    rest.p.x = restX + cue.prep * 0.1 * smooth(p.when, p.when + 0.2, t)
    grip.p.lerpVectors(rest.p, grip.p, blend)
    grip.q.slerp(rest.q, 1 - blend)
    grip.p.x += n() * 0.0012; grip.p.y += n() * 0.0012; grip.p.z += n() * 0.0012
    // Head: mostly on the shuttle, sometimes with a glance at the target.
    const step = smooth(-0.5, 0, t), ramp = smooth(p.when, p.when + 0.2, t), glance = bump(p.gazeAt, p.gazeFor, t)
    const odd = (p.held ? smooth(p.wildAt - 0.1, p.wildAt + 0.1, t) : bump(p.wildAt, p.wildFor, t)) * cue.wild
    body.at.x = p.x + p.wild[3] * 0.1 * odd + (0.3 * hit.x + walk) * step + 0.11 * cue.lean * ramp + 0.012 * Math.sin(t * 5 + w[0])
    body.at.y = p.eye - (ry < 0.72 ? 0.16 * step : 0) + (ry > 1.08 ? 0.03 * step : 0) + p.wild[4] * 0.06 * odd + 0.006 * Math.sin(t * 7 + w[1])
    body.at.z = base + 0.06 + p.wild[5] * 0.08 * odd - 0.08 * step + 0.012 * Math.sin(t * 4 + w[2])
    const b = ball, d = Math.max(0.5, body.at.z - b.z)
    let hy = p.track * Math.atan2(b.x - body.at.x, d) + 0.36 * cue.gaze * glance + p.wild[0] * 0.25 * odd + p.set[0]
    let hp = p.track * Math.atan2(b.y - body.at.y, d) + 0.16 * p.pitch * deep * glance - 0.06 + p.wild[1] * 0.2 * odd + p.set[1]
    look.set(Math.sin(hy) * Math.cos(hp), Math.sin(hp), -Math.cos(hy) * Math.cos(hp))
    body.look.x = look.x; body.look.y = look.y; body.look.z = look.z
    if (body.free) {
      const point = ry > 1.08 ? smooth(-0.55, -0.32, t) * (1 - smooth(-0.2, 0, t)) : 0
      const swingBack = smooth(-0.25, 0.02, t)
      body.free.x = body.at.x - 0.26 + p.set[2] + wander[0] + p.wild[6] * 0.14 * odd + 0.14 * point + (0.15 * cue.free + 0.02 * n() * 0.2) * ramp - 0.1 * swingBack
      body.free.y = body.at.y - 0.52 + p.set[3] * 1.4 + wander[1] + p.wild[7] * 0.14 * odd + 0.62 * point + 0.12 * p.freeY * deep * ramp
      body.free.z = body.at.z - 0.27 + p.set[4] + wander[2] + p.wild[8] * 0.14 * odd - 0.18 * point + 0.2 * swingBack
      // A tell with a shape the model never trained on, for an honest check.
      if (p.alien) {
        const flick = bump(-0.38, 0.05, t) - bump(-0.24, 0.05, t)
        body.free.x += 0.13 * cue.alien * flick
        body.free.y += 0.13 * cue.alien * flick
      }
    }
  }
  return { pose, tc, a, faked, hit }
}
// One stroke from start to contact, sampled the way the game samples a player.
export function playStroke(p, g, swing, on, options) {
  const { r } = p, s = g.s
  s.pace = p.pace; s.space = options?.space ?? Math.floor(r() * 3); g.eye = p.eye
  g.phase = 'ready'
  const f = g.compose(0, { x: (r() - 0.5) * 4, y: 1 + 1.5 * r(), z: -1.6 - 4 * r() }, false, r() < 0.15)
  const act = intend(p, f, [0.73, 0.88, 1][s.pace], options)
  if (!act) return null
  g.body = p.body; p.body.head = swing.head; p.body.normal = swing.normal
  swing.valid = false
  let started = false, clock = 0, dt = 1 / 72
  g.phase = 'idle'; g.ball = f.at(0); g.flight = null; g.incoming = false; g.nextSwing = 0
  for (let t = Math.min(-1.05, -act.tc); t < 0.09; t += dt) {
    dt = r() < 0.04 ? 1 / 36 : 1 / 72
    act.pose(t, g.ball)
    swing.sync(p.grip, s, dt)
    if (!started && t >= -act.tc) {
      started = true
      g.launch(f, 0)
      g.partnerBall = false
    }
    const prev = new V(g.ball.x, g.ball.y, g.ball.z)
    clock += dt
    if (started) g.tick(dt)
    if (clock >= 1 / sampling) {
      clock %= 1 / sampling
      on(p.body, g, started && g.ball.z >= 0.4 && g.incoming, f.guide, (f.guide.t - g.t) / g.rate)
    }
    if (started && t > -0.09) {
      swing.sweep(g, prev, dt)
      if (!g.incoming) {
        const o = g.flight
        return { x: o.target.x, depth: -o.target.z, speed: o.speed, kind: o.kind, aim: act.a, faked: act.faked }
      }
    }
  }
  return null
}
export function stage(seed) {
  const g = new Match({ ...structuredClone(defaultSettings), level: 3, read: 0 }, () => {}, lcg(seed + 7))
  g.start()
  return g
}
if (process.argv[1]?.endsWith('strokes.mjs')) {
  const [out, players = '40', first = '0', alien] = process.argv.slice(2)
  const each = 24, rows = []
  let tried = 0, kinds = {}
  const frame = new Float32Array(CHANNELS)
  for (let id = +first; id < +first + +players; id++) {
    const p = makePlayer(id, !!alien), g = stage(id), swing = new Swing()
    g.s.level = p.level
    for (let n = 0, miss = 0; n < each && miss < 200; ) {
      let list = [], fresh = 0, last
      tried++
      const o = playStroke(p, g, swing, (body, game, live, contact, wait) => {
        sample(frame, body, game.ball, base, game.eye, 1)
        fresh = live ? fresh + 1 : 0
        last = contact
        list.push([frame.slice(), wait])
        if (list.length > KEEP) list.shift()
      })
      if (!o || list.length < KEEP || fresh < 7) { miss++; continue }
      kinds[o.kind] = (kinds[o.kind] || 0) + 1
      const row = new Float32Array(WIDTH)
      list.forEach(([v, wait], i) => { row.set(v, i * CHANNELS); row[KEEP * CHANNELS + i] = wait })
      row.set([last.x, last.y - g.eye, o.x, o.depth, o.speed, id, fresh, o.faked ? 1 : 0], KEEP * CHANNELS + KEEP)
      rows.push(row); n++
    }
  }
  fs.writeFileSync(out, Buffer.concat(rows.map((r) => Buffer.from(r.buffer))))
  console.log(out, rows.length, 'strokes, tried', tried, JSON.stringify(kinds))
}
