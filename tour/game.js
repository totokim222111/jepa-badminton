import { clamp, mix } from '../src/flight.js'
import { won } from '../src/rules.js'
import { Reader } from './reader.js'
import { rate as sampling } from './stroke-model.js'
import { strike, arc, loose, range, paceFor, deliver, stray, settle, endRally, cork, depthLimit, launchSpeed, swingPower } from './shuttle.js'

export const cast = ['chatjip', 'gemhwang', 'claude']
export const base = 4.55
export const defaultSettings = {
  lang: 0,
  mode: 0,
  drill: 0,
  opponent: 1,
  partner: 0,
  goal: 11,
  level: 0,
  skill: 0.5,
  hand: 0,
  space: 1,
  pace: 2,
  balance: 1,
  weight: 1,
  shaft: 0,
  tension: 24,
  length: 67.5,
  size: 115,
  voice: 1,
  sound: 1,
  guide: 0,
  read: 1,
  theme: 0,
  grip: [
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
  ],
}
// `nerve` is how much of a guess a rival bets on before the shot is hit.
export const styles = [
  { smash: 0.42, drop: 0.38, speed: 1, reach: 1, power: 1, nerve: 0.85 },
  { smash: 0.86, drop: 0.13, speed: 1.03, reach: 0.91, power: 1.13, nerve: 1.35 },
  { smash: 0.17, drop: 0.25, speed: 1.12, reach: 1.13, power: 0.9, nerve: 0.45 },
]
export function choose(s, random) {
  const ids = [0, 1, 2]
  const pick = (value) =>
    ids.splice(
      value && ids.includes(value - 1) ? ids.indexOf(value - 1) : Math.floor(random() * ids.length),
      1
    )[0]
  const mate = s.mode === 1 && s.partner ? pick(s.partner) : null,
    lead = pick(s.opponent),
    ally = mate ?? pick(0)
  return s.mode === 1 ? [lead, ids[0], ally] : [lead]
}
export function spec(s, speed) {
  const heavy = 1 - s.balance,
    mass = 1 - s.weight,
    stiff = s.shaft,
    strings = (s.tension - 24) / 6
  return {
    power:
      1 +
      0.078 * heavy +
      0.043 * mass +
      (stiff ? (speed > 5 ? 0.08 : -0.09) : speed < 4 ? 0.09 : 0) -
      0.035 * strings,
    control: 1 + 0.16 * strings + 0.06 * stiff,
    sweet: 0.78 - 0.2 * strings,
    recovery: 0.21 + 0.032 * heavy + 0.02 * mass,
    rx: (0.099 * s.size) / 100,
    ry: (0.128 * s.size) / 100,
    head: (0.456 * s.length) / 67.5,
  }
}
// Heights scale with the player's eyes, so a seated or a short player gets
// the same shots as somebody of average height.
export const eyeLevel = 1.62
export function shot(s, stroke, hit, random, eye = eyeLevel) {
  const { speed, nx, ny, vx, vy } = stroke,
    gear = spec(s, speed)
  const edge = clamp((stroke.off - gear.sweet) * 2.3)
  const effort = speed * gear.power * (1 - 0.32 * edge)
  const power = clamp(swingPower(effort), 0.08, 1)
  const kind =
    hit.y >= Math.max(1.42, 1.04 * eye) && speed > 5.5 && vy < 1.9 && ny < 0.31
      ? 'smash'
      : speed < 2.65
        ? 'drop'
        : ny > 0.19 || vy > 2.1
          ? 'clear'
          : hit.y < 0.69 * eye
            ? 'lift'
            : 'drive'
  const span = s.mode === 1 ? 3.05 : 2.59
  const quick = kind === 'drive' || kind === 'lift'
  const handling = quick ? 1 + 0.14 * (s.balance - 1) + 0.08 * (s.weight - 1) : 1
  const scatter = (0.07 + 0.58 * edge) / (gear.control * handling)
  const x = clamp(nx * 2.5 + vx * 0.19, -span + 0.09, span - 0.09) + (random() - 0.5) * scatter * 2
  const deep = kind === 'clear' || kind === 'lift'
  // Flat shots land where their speed takes them. A lob has a chosen depth.
  const d = deep ? 4.5 + 1.95 * power + (random() - 0.5) * scatter * 2 : 5
  return {
    kind,
    power,
    launch: launchSpeed[kind]?.(effort) ?? 0,
    loft: deep ? (kind === 'lift' ? 1.75 : 1.5) - 0.5 * power : 0,
    gap: (kind === 'smash' ? 0.07 : 0.11) - 0.3 * edge,
    target: { x, z: -d },
    edge,
    grade: edge > 0.02 ? 0 : stroke.off < gear.sweet * 0.55 ? 2 : 1,
    gear,
  }
}
// How much the game bends a real swing towards a good shot. The room around the
// frame is in metres, the turn in radians and the pace is a factor. A beginner
// gets all of it. At the top a shot goes where the strings point.
export const help = (skill) => ({
  room: 0.092 * (0.015 / 0.092) ** skill,
  turn: 1.2 * (0.1 / 1.2) ** skill,
  pace: 4 * (1.12 / 4) ** skill,
})
// `aim` is the direction the strings sent the shuttle in. A stroke without one,
// such as a trigger serve, is steered all the way.
export function hitShuttle(from, o, aim, { turn, pace } = help(0)) {
  const f = o.loft
    ? arc(from, o.target, cork, o.kind, o.loft)
    : strike(from, o.target, o.kind, o.launch, o.gap)
  if (!aim) return f
  const near = (want, real) => clamp(want, real - turn, real + turn)
  const rise = Math.atan(f.slope),
    side = Math.atan2(f.target.x - from.x, from.z - f.target.z)
  const up = clamp(near(rise, Math.atan2(aim.y, Math.hypot(aim.x, aim.z))), -1.4, 1.4),
    across = clamp(near(side, Math.atan2(aim.x, -aim.z)), -1.3, 1.3)
  // The angle comes first. Then the pace that still lands it, within reason.
  let speed = f.speed
  if (up !== rise) {
    const slope = Math.tan(up),
      room = o.loft
        ? Math.hypot(f.target.x - from.x, from.z - f.target.z)
        : (depthLimit + from.z) / Math.cos(across)
    speed = o.loft || range(from, o.launch, slope) > room ? paceFor(from, slope, room) : o.launch
  }
  speed = clamp(speed, o.launch / pace, o.launch * pace)
  return up === rise && across === side && speed === f.speed ? f : loose(from, across, speed, Math.tan(up), o.kind)
}
export function feed(from, x, y, kind, power, depth = base - 0.72, span) {
  return deliver(from, x, y, kind, kind === 'smash' ? 28 + 40 * power : 20 + 17 * power, depth, span)
}
export function adapt(skill, win, count) {
  return clamp(skill + (win ? 0.048 : -0.072) + (count >= 7 ? 0.014 : count <= 1 ? -0.018 : 0), 0.04, 0.97)
}
const home = (id, x, z) => ({ id, x, z, hx: x, hz: z, vx: 0, vz: 0, stride: 0, hit: null, lean: 0 })
const credit = 0.015
const approach = (x, y, v) => x + clamp(y - x, -v, v)

export class Match {
  constructor(settings, emit = () => {}, random = Math.random, habits) {
    this.s = settings
    this.emit = emit
    this.rand = random
    this.reader = new Reader(habits)
    // Where the player's racket, head, gaze and free hand are right now.
    this.body = null
    this.sight = 0
    this.score = [0, 0]
    this.clock = 0
    this.phase = 'idle'
    this.ball = { x: 0, y: 1, z: base - 0.62 }
    this.actors = []
    this.eye = eyeLevel
  }
  start() {
    const s = this.s
    this.lineup = choose(s, this.rand)
    this.mode = s.mode
    this.goal = s.goal
    this.score = [0, 0]
    this.best = 0
    this.top = 0
    this.hits = 0
    this.clean = 0
    this.grade = -1
    this.server = 0
    this.clock = 0
    this.winner = -1
    this.side = [0, 0]
    this.fakes = this.reads = 0
    this.nextSwing = 0
    this.actors =
      this.mode === 1
        ? [
            home(this.lineup[0], -0.98, -4.37),
            home(this.lineup[1], 1.06, -3.4),
            home(this.lineup[2], s.hand ? 1.39 : -1.39, 2.32),
          ]
        : [home(this.lineup[0], 0, -4.1)]
    this.ready()
    this.emit('voice', this.lineup[0], 'start')
  }
  get skill() {
    return [this.s.skill, 0.1, 0.5, 0.88][this.s.level]
  }
  get sign() {
    return this.s.hand ? -1 : 1
  }
  // The pace setting buys time to read an incoming shuttle. Your own shot
  // leaves at close to full speed at every setting.
  get rate() {
    const r = [0.73, 0.88, 1][this.s.pace]
    return this.phase === 'flight' && !this.incoming ? Math.min(1, r + 0.14) : r
  }
  ready() {
    this.phase = 'ready'
    this.t = 0
    this.count = 0
    this.flight = null
    this.plan = null
    this.reader.reset()
    this.tell = ''
    this.held = 0
    this.nextSwing = this.clock
    this.message = ''
    this.last = ''
    this.incoming = this.partnerBall = false
    for (const a of this.actors) a.hit = a.read = a.slip = null
    this.ball = { x: this.sign * 0.24, y: 1.14, z: base - 0.77 }
    this.auto = this.mode === 2 || this.server === 1 || (this.mode === 1 && this.side[0] === 1)
    if (this.auto) {
      const who = this.server === 0 && this.mode === 1 ? 2 : this.mode === 1 ? this.side[1] : 0
      this.serving = who
      const a = this.actors[who]
      a.vx = a.vz = 0
      this.placeServe()
    }
  }
  placeServe() {
    const a = this.actors[this.serving],
      sign = this.serving === 2 ? -1 : 1
    // Keep the cork under the fingertips, then let it fall for 180 ms.
    const fall = clamp(this.t - 1.14, 0, 0.18)
    const u = clamp(this.t / 0.78)
    const present = u * u * (3 - 2 * u)
    this.ball = {
      x: a.x + sign * (0.088 - 0.2 * present - 0.55 * fall),
      z: a.z + sign * (0.29 + 0.119 * present + 0.58 * fall),
      y: 1.12 + 0.099 * present - 4.905 * fall * fall,
    }
  }
  serve(stroke) {
    if (this.phase !== 'ready' || this.auto) return false
    const { speed = 5, nx = 0, ny = 0 } = stroke || {}
    const cross = this.score[0] % 2 ? 1 : -1
    const x = cross * (0.68 + clamp(Math.abs(nx)) * 1.55)
    // A soft touch drops just past the service line. An open face goes high.
    const z = -2.55 - 3.35 * clamp((speed - 1.4) / 6.5)
    const f = arc(this.ball, { x, z }, cork, 'serve', ny > 0.24 && speed > 2.6 ? 1.15 : 0.4)
    this.launch(f, -1)
    return true
  }
  release(p) {
    if (this.phase !== 'ready' || this.auto) return
    this.phase = 'toss'
    this.t = 0
    this.toss = {
      x: clamp(p.x, -0.84, 0.84),
      y: clamp(p.y, 1.05, 1.62),
      z: clamp(p.z, base - 1, base - 0.28),
    }
    this.ball = { ...this.toss }
  }
  swing(stroke) {
    if (this.clock < this.nextSwing) return false
    if (this.phase === 'ready' || this.phase === 'toss') {
      if (this.phase === 'toss') this.phase = 'ready'
      return this.serve(stroke)
    }
    if (
      this.phase !== 'flight' ||
      !this.incoming ||
      this.partnerBall ||
      this.ball.z < 0.15 ||
      this.t >= this.flight.end
    )
      return false
    const from = stroke.at ? { ...this.ball, ...stroke.at } : this.ball
    const o = shot(this.s, stroke, from, this.rand, this.eye)
    // Sound and vibration go out before the flight is solved.
    o.spot = stroke.spot
    this.emit('contact', -1, o)
    this.ball = from
    const f = hitShuttle(from, o, stroke.aim, help(this.skill))
    this.nextSwing = this.clock + o.gear.recovery
    this.hits++
    if (o.grade === 2) this.clean++
    this.grade = o.grade
    this.top = Math.max(this.top, f.speed * 3.6)
    this.launch(f, -1, o.edge)
    // Spend what is left of this frame in the new flight.
    if (stroke.rest) this.ball = f.at((this.t = Math.min(stroke.rest * this.rate, f.end * 0.4)))
    return true
  }
  get rivals() {
    return this.mode === 1 ? [0, 1] : [0]
  }
  // Watch the player at a fixed rate, whatever the headset is running at.
  look(dt) {
    const b = this.body
    if (!b || !this.s.read) return
    this.sight += dt
    if (this.sight < 1 / sampling) return
    this.sight %= 1 / sampling
    this.reader.see(b, this.ball, base, this.eye, this.sign)
    const p = this.phase === 'flight' && this.incoming && !this.partnerBall && this.flight.guide
    if (!p || this.ball.z < 0.4) return
    const ids = this.rivals.map((i) => this.actors[i].id)
    this.reader.believe(ids, this.skill, p, (p.t - this.t) / this.rate, this.eye, this.sign)
    for (const i of this.rivals) this.actors[i].read = this.reader.belief(i)
  }
  // Was the rival's guess right? A good guess starts them early. A fake leaves
  // them moving the wrong way. `debt` is this player's usual balance of the
  // two, so reading changes single shots and not the difficulty.
  judge(f) {
    const p = this.plan,
      a = p && this.actors[p.i],
      r = a?.read
    if (r && p.i !== 2) {
      const h = this.reader.habits[a.id],
        bet = this.bet(a),
        miss = Math.abs(f.target.x - r.x),
        shock = bet * clamp(miss / 1.3 - 0.42, -0.42, 1),
        saved = Math.hypot(p.tx - a.gx, p.tz - a.gz) - Math.hypot(p.tx - a.x, p.tz - a.z),
        gain = saved / p.speed - 0.2 * shock
      // A late start costs more than an early one gains, hence the small credit.
      p.delay = Math.max(0.02, p.delay + 0.2 * shock + h.debt - credit)
      h.debt += 0.08 * (clamp(gain, -0.2, 0.2) - h.debt)
      // Only a real commitment to the wrong side counts as a fake sold.
      if (bet > 0.2 && miss > 1 && (r.x - a.hx) * (f.target.x - a.hx) < 0) {
        a.slip = { at: this.clock, x: r.x, z: r.z }
        this.tell = 'fooled'
        this.fakes++
        if (this.rand() < 0.45) this.emit('voice', a.id, 'wow')
      } else if (bet > 0.2 && miss < 0.5 && Math.abs(f.target.x - a.hx) > 0.7) {
        this.tell = 'known'
        this.reads++
      }
    }
    this.reader.learn(this.rivals.map((i) => this.actors[i].id), f.target, f.speed, this.sign)
  }
  // How far a rival commits to a guess. After losing ground to a few bad ones
  // they stop biting and wait for the shot.
  bet(a) {
    if (!a.read) return 0
    const burnt = clamp(1 + this.reader.habits[a.id].debt / (0.07 * styles[a.id].nerve ** 1.5), 0.15, 1)
    return a.read.sure * styles[a.id].nerve * (0.55 + 0.45 * this.skill) * burnt
  }
  launch(f, index, edge = 0) {
    this.flight = f
    this.phase = 'flight'
    this.t = 0
    this.ball = f.at(0)
    this.count++
    this.best = Math.max(this.best, this.count)
    this.incoming = index === 0 || index === 1
    this.partnerBall = this.incoming && this.mode === 1 && (f.guide || f.target).x * this.sign < -0.96
    this.last = f.kind
    this.speed = f.speed * 3.6
    if (index >= 0) {
      this.grade = -1
      const a = this.actors[index]
      if (!a.hit || a.hit.at !== this.clock) a.hit = { p: this.ball, at: this.clock, motion: 'serve' }
      a.hit.kind = f.kind
    }
    this.emit('impact', index, f, edge)
    this.plan = null
    if (!this.incoming || this.partnerBall) this.planReturn()
    if (index === -1) {
      if (f.kind !== 'serve') this.judge(f)
    } else this.tell = ''
    for (const a of this.actors) a.read = null
    this.reader.reset()
  }
  planReturn() {
    const f = this.flight
    if (f.net || Math.abs(f.target.x) > (this.mode === 1 ? 3.05 : 2.59) || Math.abs(f.target.z) > 6.7) return
    const partner = this.partnerBall
    const indices = partner ? [2] : this.mode === 1 ? [0, 1] : [0]
    let best = Infinity
    for (const i of indices) {
      const a = this.actors[i],
        style = styles[a.id],
        skill = partner ? 0.76 : this.skill
      const aimHeight = a.id === 1 ? 2.27 : a.id === 2 ? 1.18 : 1.78
      const dir = partner ? -1 : 1
      const delay = 0.25 - 0.175 * skill
      for (const p of f.frames) {
        if (p.t <= f.crossing || p.vy > 0 || p.y < 0.65 || p.y > 2.34) continue
        // The right racket arm is on local -X. Approach on the other foot for a backhand.
        const high = p.y > 1.73,
          low = p.y < 1.09
        const back = !high && (p.x - a.x) * dir > 0.16
        const motion = high ? 'overhead' : back ? (low ? 'backLow' : 'backhand') : low ? 'low' : 'drive'
        const tx = p.x + dir * (high ? 0.32 : back ? -0.56 : low ? 0.81 : 0.55)
        const tz = p.z - dir * (high ? 0.36 : low ? 0.74 : 0.61)
        const dist = Math.hypot(tx - a.x, tz - a.z)
        const speed = style.speed * (3.45 + skill * 3.35)
        const late = Math.max(0, dist - speed * Math.max(0, p.t / this.rate - delay))
        const cost =
          late * 2 +
          dist * 0.32 +
          Math.abs(p.y - aimHeight) * 0.56 +
          (a.id === 1 && Math.abs(p.z) < 2 ? 0.25 : 0)
        if (cost < best) {
          best = cost
          this.plan = {
            i,
            p,
            tx,
            tz,
            motion,
            delay,
            speed,
            reach: style.reach * (0.46 + skill * 0.33),
            skill,
          }
        }
      }
    }
    if (partner && this.plan) this.emit('voice', this.actors[2].id, 'mine')
  }
  // Choose and solve an AI shot. Called ahead of contact so that the frame
  // on which the racket meets the shuttle has no search left to do.
  compose(i, from, serve = false, weak = false) {
    const a = this.actors[i],
      style = styles[a.id],
      skill = this.skill,
      r = this.rand,
      eye = this.eye
    if (i === 2) {
      const x = (r() - 0.5) * 4
      return !serve && from.y > 1.7 && r() < style.smash
        ? strike(from, { x, z: -4.6 }, 'smash', 57 * style.power, 0.1)
        : arc(from, { x, z: -4.4 - r() * 1.6 }, cork, serve ? 'serve' : 'clear', serve ? 0.42 : 1.15)
    }
    const drill = this.mode === 2
    const teammate = !drill && !weak && this.mode === 1 && !serve && r() < 0.33
    const wide = this.s.space === 2
    const span = (wide ? 1.3 + 0.45 * skill : [0.34, 0.74][this.s.space] * (0.62 + 0.38 * skill)) * (weak ? 0.5 : 1)
    // Wide means the corners: two or three steps to either side.
    const place = (u) => (wide ? Math.sign(u) * (0.35 + 0.65 * Math.abs(u)) : u) * span
    let x = teammate ? -this.sign * (1.53 + r() * 0.53) : place(r() * 2 - 1) + 0.1 * this.sign
    // A player leaning to one side leaves the other open.
    const off = !drill && !teammate && !serve && this.s.read && this.body?.look ? this.body.at.x : 0
    if (off * x > 0 && r() < clamp(Math.abs(off) * 2.4 - 0.15, 0, 0.75)) x = -x
    const high = from.y > 1.74
    const smash = high && r() < style.smash * (0.44 + 0.56 * skill)
    const drillType = this.s.drill || [2, 1, 3][(this.score[1] + this.count) % 3]
    const kind = drill
      ? ['', 'lift', 'drive', 'smash'][drillType]
      : serve
        ? 'serve'
        : weak
          ? 'lift'
          : smash
            ? 'smash'
            : r() < style.drop
              ? 'drop'
              : r() < 0.48
                ? 'clear'
                : 'drive'
    // Neither a smash nor a serve leaves time for the last step.
    if (wide && (serve || kind === 'smash')) x *= 0.72
    const y = eye * { lift: 1.3, smash: 0.65, clear: 1.24, drop: 0.7, serve: 0.9, drive: 0.85 }[kind]
    const power = clamp((0.28 + 0.68 * skill) * style.power)
    const f = feed(from, x, y, kind, power, teammate ? 2.69 : base - 0.72, this.mode === 1 ? 2.95 : 2.5)
    f.teammate = teammate
    f.chance = weak
    return f
  }
  returnBall(i, serve = false, f = this.compose(i, this.ball, serve)) {
    const a = this.actors[i]
    this.launch(f, i)
    if (i !== 2 && !f.teammate && !serve && this.rand() < 0.39)
      this.emit('voice', a.id, f.kind === 'smash' ? 'smash' : this.count > 6 ? 'rally' : 'effort')
  }
  // How hard was this ball to reach? Distance, arrival speed and time all
  // count. A stretched rival misses, errs or leaves a short ball to attack.
  strain(p, err) {
    const v = Math.hypot(p.p.vx, p.p.vy, p.p.vz),
      time = p.p.t / this.rate
    return (
      (0.45 * clamp(err / p.reach) ** 2 +
        0.62 * clamp((v - 7.5) / 9) +
        0.42 * clamp((0.62 - time) / 0.38)) *
      (1.34 - 0.62 * p.skill)
    )
  }
  finish(team, reason) {
    this.phase = 'point'
    this.message = reason
    this.t = 0
    this.winner = team
    this.plan = null
    if (this.flight) this.ball = endRally(this.ball, this.flight.net)
    this.emit('rest')
    if (this.mode === 2) {
      this.score[0] = this.hits
      this.score[1]++
      return
    }
    if (this.server !== team && this.mode === 1) this.side[team] ^= 1
    this.server = team
    const points = ++this.score[team]
    if (!this.s.level) this.s.skill = adapt(this.s.skill, team === 0, this.count)
    if (won(points, this.score[1 - team], this.goal)) this.phase = 'over'
    const partner = this.mode === 1 && team === 0 && this.rand() < 0.5
    const speaker = partner ? 2 : this.mode === 1 && this.rand() < 0.5 ? 1 : 0
    this.emit('point', team, this.phase === 'over')
    this.emit(
      'voice',
      this.actors[speaker].id,
      this.phase === 'over' ? 'match' : partner ? 'wow' : team ? 'win' : 'lose'
    )
  }
  move(dt) {
    for (const [i, a] of this.actors.entries()) {
      const plan = this.plan?.i === i ? this.plan : null
      let x = a.hx,
        z = a.hz,
        speed = 2.45
      if (this.phase === 'ready' && this.auto && this.serving === i) {
        x = a.x
        z = a.z
      }
      if (plan && this.t / this.rate >= plan.delay) {
        x = plan.tx
        z = plan.tz
        speed = plan.speed
      } else if (plan) {
        // Sold a fake: the weight is already on the wrong foot.
        const slip = a.slip && this.clock - a.slip.at < 0.4
        x = slip ? a.slip.x : a.x
        z = a.z
      } else if (i !== 2 && a.read) {
        const k = this.bet(a)
        x += clamp(a.read.x - a.hx, -1.4, 1.4) * k
        z += clamp(a.read.z - a.hz, -0.9, 0.9) * k
        speed += 1.6 * k
      }
      // Shift the weight before the feet move.
      const lean = plan ? (a.slip && this.clock - a.slip.at < 0.3 ? a.lean : 0) : a.read && i !== 2 ? clamp((a.read.x - a.x) * 1.2, -1, 1) * clamp(this.bet(a) * 1.8) : 0
      a.lean += (lean - a.lean) * Math.min(1, dt * 11)
      if (this.mode === 1 && i < 2 && !plan && this.plan && this.plan.i < 2) {
        const side = this.plan.tx > 0 ? -1 : 1
        x = side * 1.26
        z = this.plan.tz < -3.7 ? -2.5 : -4.85
      }
      if (!plan && a.hit && this.clock - a.hit.at < 0.15) {
        x = a.x
        z = a.z
      }
      const dx = x - a.x,
        dz = z - a.z,
        d = Math.hypot(dx, dz)
      const k = Math.min(speed / Math.max(d, 0.001), 15)
      a.vx = approach(a.vx, dx * k, dt * 37)
      a.vz = approach(a.vz, dz * k, dt * 37)
      a.x += a.vx * dt
      a.z += a.vz * dt
      // Where this rival would be without the guess.
      if (a.read && !plan) {
        const hx = a.hx - a.gx,
          hz = a.hz - a.gz,
          step = Math.min(1, (2.45 * dt) / Math.max(0.001, Math.hypot(hx, hz)))
        a.gx += hx * step
        a.gz += hz * step
      } else {
        a.gx = a.x
        a.gz = a.z
      }
      a.stride += Math.hypot(a.vx, a.vz) * dt * 5.2
    }
  }
  busy() {
    const b = this.body
    return !!b?.look && (b.look.z > -0.25 || (!!b.free && b.free.y > b.at.y + 0.12))
  }
  tick(dt) {
    if (this.phase === 'idle' || this.phase === 'over') return
    this.clock += dt
    this.look(dt)
    this.move(dt)
    if (this.phase === 'ready') {
      if (this.auto) {
        // Nobody serves at a player who is looking away or holding up a hand.
        this.waiting = this.t < 1.05 && this.held < 9 && this.busy()
        if (this.waiting) {
          this.held += dt
          return
        }
        this.t += dt
        this.placeServe()
        if (this.t >= 1.32) this.returnBall(this.serving, true)
      }
      return
    }
    if (this.phase === 'point') {
      this.ball = settle(this.ball, dt)
      if ((this.t += dt) > 1.65) this.ready()
      return
    }
    if (this.phase === 'toss') {
      this.t += dt
      this.ball.y = this.toss.y + 0.76 * this.t - 4.905 * this.t * this.t
      if (this.ball.y < 0.32) this.ready()
      return
    }
    const f = this.flight
    this.t += dt * this.rate
    this.ball = f.at(Math.min(this.t, f.end))
    const p = this.plan
    // Decide late, on what the player is doing now, but not on the contact frame.
    if (p && !p.reply && (p.p.t - this.t) / this.rate < 0.14) p.reply = this.compose(p.i, p.p)
    if (p && this.t >= p.p.t) {
      const a = this.actors[p.i],
        err = Math.hypot(a.x - p.tx, a.z - p.tz)
      // Keep the chosen stroke going through impact, even on a miss.
      a.hit = { at: this.clock, p: p.p, motion: p.motion }
      this.plan = null
      p.reply ??= this.compose(p.i, p.p)
      if (err < p.reach && (!this.contactCheck || this.contactCheck(a, p.i, dt))) {
        const load = this.mode === 2 || p.i === 2 ? 0 : this.strain(p, err)
        const luck = this.rand(),
          whiff = 0.5 * load * load,
          error = whiff + 0.3 * load + 0.11 * (1 - p.skill) ** 1.5,
          weak = error + 0.75 * load
        if (!load || luck >= whiff) {
          this.ball = p.p
          this.returnBall(
            p.i,
            false,
            !load || luck >= weak
              ? p.reply
              : luck < error
                ? stray(p.p, p.reply.kind, this.mode === 1 ? 3.05 : 2.59, this.rand)
                : this.compose(p.i, p.p, false, true)
          )
          return
        }
      }
    }
    if (this.t >= f.end) {
      const out = Math.abs(f.target.x) > (this.mode === 1 ? 3.05 : 2.59) || Math.abs(f.target.z) > 6.7
      const fault = f.net || out
      this.finish(Number(this.incoming !== fault), f.net ? 'netFault' : out ? 'out' : 'in')
    }
  }
}
