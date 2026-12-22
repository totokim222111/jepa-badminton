import { clamp } from '../src/flight.js'
import { StrokeJEPA, BodyJEPA, sample, ridge, version, CHANNELS, HISTORY } from './stroke-model.js'

// What a rival has learned about one player, updated after every shot. This is a
// ridge regression on the frozen body latent, so a few dozen rallies are
// enough and nothing leaves the headset.
const D = 17,
  OUT = 3,
  forget = 0.985
// Lateral metres / 2.5, depth around 4.8 m, launch pace. Shared with train.py.
export const encode = (x, depth, speed) => [x / 2.5, (depth - 4.8) / 1.6, speed / 40 - 1]
const spread = 0.36
const L = new Float64Array(D * D)
export class Habit {
  constructor(saved) {
    this.a = new Float64Array(D * D)
    this.b = new Float64Array(D * OUT)
    this.w = new Float64Array(D * OUT)
    this.y = new Float32Array(OUT)
    this.clear()
    if (saved?.v !== version || saved.a?.length !== D * D || saved.b?.length !== D * OUT || saved.m?.length !== 6) return
    if (![...saved.a, ...saved.b, ...saved.m].every(Number.isFinite)) return
    this.a.set(saved.a)
    this.b.set(saved.b)
    if (!this.solve()) return this.clear()
    ;[this.n, this.mean, this.miss, this.range, this.debt, this.guile] = saved.m
  }
  clear() {
    this.a.fill(0)
    this.b.fill(0)
    this.w.fill(0)
    for (let i = 0; i < D; i++) this.a[i * D + i] = ridge
    this.n = 0
    // Running mean of lateral placement, its spread, and how far the
    // guesses made before each shot turned out to be from the truth.
    this.mean = 0
    this.range = spread
    this.miss = spread
    this.debt = 0
    // How much worse this player's racket is to read than the average one.
    this.guile = 1
  }
  save() {
    const round = (a) => Array.from(a, (x) => Number(x.toPrecision(6)))
    return { v: version, a: round(this.a), b: round(this.b), m: round([this.n, this.mean, this.miss, this.range, this.debt, this.guile]) }
  }
  // Adds this player's habits to the guess for an average player.
  guess(latent, prior) {
    for (let o = 0; o < OUT; o++) {
      let y = prior[o] + this.w[16 * OUT + o]
      for (let i = 0; i < 16; i++) y += latent[i] * this.w[i * OUT + o]
      this.y[o] = clamp(y, -1.2, 1.2)
    }
    return this.y
  }
  // Share of the lateral spread that earlier guesses explained.
  get trust() {
    return clamp(1 - this.miss / this.range)
  }
  score(guess, x) {
    const k = Math.max(0.07, 1 / (this.n + 4))
    this.miss += k * ((guess - x) ** 2 - this.miss)
    this.range += k * (Math.max(0.03, (x - this.mean) ** 2) - this.range)
    this.mean += k * (x - this.mean)
    this.n++
  }
  // Older shots fade, and the ridge is topped up as they do, so the system
  // stays well conditioned however long someone plays.
  learn(latent, prior, y) {
    const { a, b } = this
    for (let i = 0; i < D; i++) {
      const u = i < 16 ? latent[i] : 1
      for (let j = 0; j < D; j++) a[i * D + j] = forget * a[i * D + j] + u * (j < 16 ? latent[j] : 1)
      a[i * D + i] += (1 - forget) * ridge
      for (let o = 0; o < OUT; o++) b[i * OUT + o] = forget * b[i * OUT + o] + u * (y[o] - prior[o])
    }
    this.solve()
  }
  // Cholesky, 17 x 17.
  solve() {
    const { a, b, w } = this
    for (let i = 0; i < D; i++)
      for (let j = 0; j <= i; j++) {
        let s = a[i * D + j]
        for (let k = 0; k < j; k++) s -= L[i * D + k] * L[j * D + k]
        if (i === j && !(s > 1e-6)) return false
        L[i * D + j] = i === j ? Math.sqrt(s) : s / L[j * D + j]
      }
    for (let o = 0; o < OUT; o++) {
      for (let i = 0; i < D; i++) {
        let s = b[i * OUT + o]
        for (let k = 0; k < i; k++) s -= L[i * D + k] * w[k * OUT + o]
        w[i * OUT + o] = s / L[i * D + i]
      }
      for (let i = D - 1; i >= 0; i--) {
        let s = w[i * OUT + o]
        for (let k = i + 1; k < D; k++) s -= L[k * D + i] * w[k * OUT + o]
        w[i * OUT + o] = s / L[i * D + i]
      }
    }
    return true
  }
}

// People act on what they saw about 140 ms ago.
const LAG = 5
export class Reader {
  constructor(saved = []) {
    this.stroke = new StrokeJEPA()
    this.body = new BodyJEPA()
    this.habits = [0, 1, 2].map((i) => new Habit(saved?.[i]))
    this.ring = new Float32Array(CHANNELS * HISTORY)
    this.contact = { x: 0, y: 0, wait: 0 }
    this.count = 0
    this.reset()
  }
  // A new incoming shuttle.
  reset() {
    this.fresh = 0
    this.marks = []
    this.beliefs = [[], []]
  }
  // Look at the player once. Returns false until there is enough to go on.
  see(body, ball, base, eye, sign) {
    this.ring.copyWithin(0, CHANNELS)
    sample(this.ring.subarray(CHANNELS * (HISTORY - 1)), body, ball, base, eye, sign)
    this.tracked = !!body.look
    this.free = body.free ? 1 : 0
    this.count = body.look ? this.count + 1 : 0
  }
  // Combine a learned habit, body language and the racket into one belief
  // about where the shot will land, each weighted by how sure it is.
  believe(ids, skill, contact, wait, eye, sign) {
    this.fresh++
    const s = this.fresh >= 6 ? this.stroke.infer(this.ring) : null
    const seen = this.tracked && this.count >= HISTORY && wait < 0.6 && wait > 0.03
    if (seen) {
      this.contact.x = contact.x * sign
      this.contact.y = contact.y - eye
      this.contact.wait = wait
      const { out, latent } = this.body.infer(this.ring, this.contact, this.free)
      const last = this.marks.length
      if ((!last && wait < 0.36) || (last === 1 && wait < 0.19))
        this.marks.push({ latent: latent.slice(), out: out.slice() })
    }
    ids.forEach((id, i) => {
      const h = this.habits[id]
      let k = 1 / h.range,
        x = h.mean * k,
        z = 0,
        kz = 1 / 0.3
      if (seen && h.trust > 0.02) {
        const y = h.guess(this.body.latent, this.body.out),
          c = h.trust / h.miss
        x += y[0] * c
        k += c
        z += y[1] * c * 0.5
        kz += c * 0.5
      }
      if (s) {
        // Reading strings at speed takes a trained eye.
        const c = 1 / (h.guile * (s.sigma / 1.7) ** 2 + 0.02 + 0.5 * (1 - skill) ** 2)
        x += (s.x / 2.5) * c
        k += c
        z += ((s.depth - 4.8) / 1.6) * c
        kz += c
      }
      const list = this.beliefs[i]
      list.push({ x: (x / k) * 2.5 * sign, z: -4.8 - (z / kz) * 1.6, sure: clamp(1 - 1 / (k * h.range)), racket: s && { x: s.x / 2.5, v: (s.sigma / 1.7) ** 2 } })
      if (list.length > LAG + 1) list.shift()
    })
  }
  // What rival i is acting on now.
  belief(i) {
    const list = this.beliefs[i]
    return list.length > LAG ? list[0] : null
  }
  learn(ids, target, speed, sign) {
    if (!this.marks.length) return
    const y = encode(target.x * sign, -target.z, speed)
    if (!y.every(Number.isFinite) || !this.marks.every((m) => m.latent.every(Number.isFinite))) return
    ids.forEach((id, i) => {
      const h = this.habits[id],
        r = this.belief(i)?.racket
      if (r) h.guile = clamp(h.guile * (0.92 + 0.08 * Math.min(6, (r.x - y[0]) ** 2 / r.v / h.guile)), 0.7, 12)
      const late = this.marks.at(-1)
      h.score(h.guess(late.latent, late.out)[0], y[0])
      for (const m of this.marks) h.learn(m.latent, m.out, y)
    })
  }
}
