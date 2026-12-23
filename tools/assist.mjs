// The same swings at three skill levels: how much does the game still help?
//   node tools/assist.mjs [swings]
// Each swing aims at the right spot with the right face, then gets the errors
// of a careful, an ordinary or a rough hand. It goes through the real racket
// tracking and flight. The errors are assumptions, not measured players.
import { pathToFileURL } from 'node:url'
import { Vector3 as V, Quaternion as Q, Matrix4 } from 'three'
import { Match, defaultSettings, shot, hitShuttle, help, base, spec } from '../tour/game.js'
import { Swing, pose } from '../tour/control.js'

const reach = spec(defaultSettings, 10).head
const lcg = (s) => () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
// place: metres across the face, time: seconds, face: degrees, pace: share of the speed.
export const hands = {
  careful: { place: 0.035, time: 0.006, face: 5, pace: 0.12 },
  ordinary: { place: 0.06, time: 0.011, face: 9, pace: 0.22 },
  rough: { place: 0.09, time: 0.018, face: 15, pace: 0.35 },
}
export function trial(skill, hand, count, seed = 5) {
  const r = lcg(seed),
    n = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()),
    e = hands[hand],
    out = { in: 0, net: 0, out: 0, miss: 0 }
  for (let i = 0; i < count; i++) {
    // Nothing random here may depend on the skill, or the swings would differ.
    const g = new Match({ ...structuredClone(defaultSettings), level: 0, skill, space: 1 }, () => {}, () => 0.5)
    g.start()
    const from = { x: (r() - 0.5) * 3, y: 1.2 + 1.2 * r(), z: -2 - 3.5 * r() },
      at = (r() - 0.5) * 1.1,
      u = r(),
      probe = new Match({ ...g.s, skill: 0.5 }, () => {}, lcg(1 + Math.floor(u * 1e6)))
    probe.start()
    const feed = probe.compose(0, from)
    const f = feed.guide && !feed.net ? feed : null,
      want = [r(), r(), n(), n(), n(), n(), n(), n()]
    if (!f) continue
    const hit = f.guide,
      high = hit.y > 1.72,
      low = hit.y < 1.12
    // What this player means to do, and the face that would do it unaided.
    const speed = (high ? 9 + 9 * want[0] : low ? 6 + 5 * want[0] : 7 + 6 * want[0]) * Math.max(0.4, 1 + e.pace * want[2])
    const lob = low || (high && want[1] < 0.35),
      yaw = at * 0.35
    let pitch = lob ? 0.85 : high ? -0.15 : 0.05
    for (let k = 0; k < 3 && !lob; k++) {
      const o = shot(g.s, { speed, nx: Math.sin(yaw), ny: Math.sin(pitch), vx: 0, vy: speed * Math.sin(pitch), off: 0 }, hit, () => 0.5)
      pitch = Math.atan(hitShuttle(hit, o).slope)
    }
    const rise = pitch + (e.face * Math.PI * want[3]) / 180,
      turn = yaw + (e.face * Math.PI * want[4]) / 180
    const face = new V(Math.sin(turn) * Math.cos(rise), Math.sin(rise), -Math.cos(turn) * Math.cos(rise))
    const shaft = new V(0.2, low ? -1 : 1, 0).addScaledVector(face, -new V(0.2, low ? -1 : 1, 0).dot(face)).normalize(),
      behind = face.clone().negate()
    const q = new Q().setFromRotationMatrix(new Matrix4().makeBasis(new V().crossVectors(shaft, behind), shaft, behind))
    const across = new V(e.place * want[5], e.place * want[6], 0).applyQuaternion(q),
      late = e.time * want[7]
    // Straight through the ball in the last hundredths of a second.
    const swing = new Swing(),
      grip = pose(),
      prev = new V()
    g.launch(f, 0)
    g.partnerBall = false
    g.t = Math.max(0, hit.t - 0.12)
    g.ball = f.at(g.t)
    let done = false
    for (let k = 0; k < 20 && !done; k++) {
      prev.copy(g.ball)
      g.t += 1 / 72
      g.ball = f.at(g.t)
      grip.q.copy(q)
      grip.p.set(0, -reach, 0).applyQuaternion(q).add(hit).add(across).addScaledVector(face, speed * Math.max(-0.1, Math.min(0.05, g.t - hit.t - late)))
      swing.sync(grip, g.s, 1 / 72)
      done = swing.sweep(g, prev, 1 / 72)
    }
    if (!done) out.miss++
    else if (g.flight.net) out.net++
    else if (Math.abs(g.flight.target.x) > 2.59 || g.flight.target.z < -6.7) out.out++
    else out.in++
  }
  return out
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const count = Number(process.argv[2] || 1500)
  console.log('hand      skill  room   turn   in    net   out   miss')
  for (const hand of Object.keys(hands))
    for (const skill of [0, 0.5, 1]) {
      const o = trial(skill, hand, count),
        total = o.in + o.net + o.out + o.miss,
        h = help(skill)
      console.log(
        hand.padEnd(9), String(skill).padEnd(5), (h.room * 100).toFixed(1).padStart(4) + ' cm', Math.round((h.turn * 180) / Math.PI).toString().padStart(3) + '°  ',
        ...['in', 'net', 'out', 'miss'].map((k) => (Math.round((o[k] / total) * 100) + '%').padEnd(5))
      )
    }
}
