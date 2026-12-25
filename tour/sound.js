import { cues } from '../src/audio/cues.js'
import { cast } from './game.js'

const scripts = [
  {
    start: ['준비됐어? 가볍게 시작하자.', 'Ready? Let’s warm up.'],
    match: ['좋은 승부였어.', 'Good match.'],
    mine: ['이쪽은 내가 맡을게.', 'I’ve got this side.'],
    win: ['한 점, 가져갈게.', 'My point!'],
    lose: ['방금 그 코스, 좋았어.', 'Nice shot.'],
    effort: ['흠.', 'Huh!'],
    wow: ['오, 제법인데?', 'Pretty good!'],
    smash2: ['이번엔 내가 간다!', 'Here I come!'],
    rally: ['계속 가자!', 'Keep going!'],
  },
  {
    start: ['자, 오늘은 내가 이길 거야!', 'Let’s win!'],
    match: ['와, 재밌었다! 또 하자!', 'That was fun!'],
    mine: ['이건 내가 받을게!', 'Mine!'],
    win: ['아싸! 내 점수!', 'Yes!'],
    lose: ['우와! 그걸 어떻게 쳤어?', 'Whoa!'],
    effort: ['얍!', 'Ha!'],
    wow: ['우와, 대박!', 'Amazing!'],
    smash: ['받아라!', 'Take that!'],
    rally2: ['아직 할 수 있어!', 'One more!'],
  },
  {
    say68253: ['잘 부탁드립니다.', 'Ready?'],
    match: ['좋은 경기였습니다.', 'Good game.'],
    mine: ['제가 받을게요.', 'I’ll take it.'],
    say34960: ['잡았습니다.', 'Got it.'],
    lose: ['아, 좋은 공이네요.', 'Nice shot.'],
    effort: ['흠.', 'Hm.'],
    wow: ['정말 예리한 각도였어요.', 'Great angle.'],
    smash: ['지금입니다.', 'Now!'],
    rally: ['아직 안 끝났습니다.', 'Not yet!'],
  },
]
const court = '/src/audio/court.wav',
  handful = '/assets/stages/claps.ogg'
export class Sound {
  constructor(s) {
    this.s = s
    this.busy = null
    this.cache = new Map()
    this.decoded = new Map()
    this.until = 0
    this.ear = { x: 0, z: 0, rx: 1, rz: 0 }
    this.where = null
  }
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.an = this.ctx.createAnalyser()
      this.an.fftSize = 256
      this.values = new Float32Array(256)
      this.an.connect(this.ctx.destination)
      this.load(court)
      this.load(handful)
      this.synth()
      this.preload()
    }
    await this.ctx.resume()
  }
  preload() {
    if (this.s.voice && this.ctx)
      scripts.forEach((set, i) => Object.keys(set).forEach((k) => this.load(this.path(i, k))))
  }
  path(i, k) {
    const dir = this.s.lang && k !== 'effort' ? 'en/' : ''
    return '/assets/voice/' + dir + cast[i] + '-' + k + '.ogg'
  }
  load(url) {
    if (!this.cache.has(url))
      this.cache.set(
        url,
        fetch(url)
          .then((r) => r.arrayBuffer())
          .then((b) => this.ctx.decodeAudioData(b))
          .then((b) => (this.decoded.set(url, b), b))
          .catch(() => null)
      )
    return this.cache.get(url)
  }
  // Two short layers under the recorded hits. A sharp noise front and a low
  // body scale with the swing, so a full smash is more than a louder tap.
  synth() {
    const rate = this.ctx.sampleRate
    const make = (seconds, fn) => {
      const buffer = this.ctx.createBuffer(1, Math.ceil(rate * seconds), rate),
        data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = fn(i / rate, i)
      return buffer
    }
    let low = 0
    this.crack = make(0.045, (t) => {
      const white = Math.random() * 2 - 1
      low += (white - low) * 0.32
      return (white - low) * Math.exp(-t * 165) * 0.8
    })
    let phase = 0
    this.body = make(0.15, (t) => {
      phase += (2 * Math.PI * (58 + 118 * Math.exp(-t * 34))) / rate
      return Math.sin(phase) * Math.exp(-t * 27) * Math.min(1, t * 900)
    })
  }
  // Pan relative to where the head is facing, not to the court.
  listen(p, q) {
    const e = this.ear
    e.x = p.x
    e.z = p.z
    e.rx = 1 - 2 * (q.y * q.y + q.z * q.z)
    e.rz = 2 * (q.x * q.z - q.w * q.y)
  }
  play(buffer, volume, rate, at, offset, duration) {
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain()
    src.buffer = buffer
    src.playbackRate.value = rate
    gain.gain.value = volume
    src.connect(gain)
    if (at && this.ctx.createStereoPanner) {
      const e = this.ear,
        dx = at.x - e.x,
        dz = at.z - e.z
      const pan = this.ctx.createStereoPanner()
      pan.pan.value = Math.max(
        -0.8,
        Math.min(0.8, (0.9 * (dx * e.rx + dz * e.rz)) / Math.max(0.8, Math.hypot(dx, dz)))
      )
      gain.connect(pan).connect(this.ctx.destination)
    } else gain.connect(this.ctx.destination)
    src.start(0, offset, duration)
  }
  // Synchronous on purpose. Awaiting even a finished load would start the
  // sound only after the whole frame, physics and rendering included.
  fx(k, volume = 1, rate = 1, at = null) {
    if (this.where && (k === 'cheer' || k === 'gasp')) return this.clap(volume)
    const buffer = this.decoded.get(court)
    if (!this.s.sound || !this.ctx || !cues[k] || !buffer) return
    const set = cues[k],
      [offset, duration] = set[Math.floor(Math.random() * set.length)]
    this.play(buffer, volume, rate, at, offset, duration)
  }
  clap(volume) {
    const claps = this.decoded.get(handful)
    if (this.s.sound && claps) this.play(claps, volume * 0.8, 0.96 + Math.random() * 0.08, null, 0, claps.duration)
  }
  strike(kind, power, grade, pitch, at, near = true) {
    const level = near ? 1 : 0.6
    this.fx(kind, level * (0.5 + 0.5 * power), pitch * (0.95 + 0.13 * power), at)
    if (!this.s.sound || !this.body) return
    if (grade === 0) return this.play(this.body, level * 0.3, 1.5, at, 0, 0.09)
    this.play(this.body, level * (0.12 + 0.75 * power * power), 1.12 - 0.2 * power, at, 0, 0.15)
    if (power > 0.35)
      this.play(this.crack, level * (power - 0.25) * (grade === 2 ? 0.95 : 0.6), 1, at, 0, 0.045)
  }
  // The air of a place, round and round. No stands outdoors, so no crowd: the
  // few people about clap instead.
  async place(stage, live) {
    this.where = stage
    const url = live && this.s.sound && stage ? '/assets/stages/' + stage.id + '/air.ogg' : null
    if (url === (this.air?.url ?? null) || !this.ctx) return
    const old = this.air,
      now = this.ctx.currentTime
    if (old) {
      this.air = null
      old.gain?.gain.setTargetAtTime(0, now, 0.25)
      old.src?.stop(now + 1.2)
    }
    if (!url) return
    const air = (this.air = { url }),
      buffer = await this.load(url)
    if (this.air !== air || !buffer) return
    const src = (air.src = this.ctx.createBufferSource()),
      gain = (air.gain = this.ctx.createGain())
    src.buffer = buffer
    src.loop = true
    gain.gain.value = 0
    gain.gain.setTargetAtTime(stage.air, this.ctx.currentTime, 0.6)
    src.connect(gain).connect(this.ctx.destination)
    src.start()
  }
  stop() {
    const prev = this.busy
    this.busy = null
    this.until = 0
    prev?.src?.stop()
  }
  async say(i, key) {
    if (!this.ctx || !this.s.voice) return
    if (key === 'match' || key === 'start') this.stop()
    if (this.busy || this.ctx.currentTime < this.until) return
    const k =
      {
        start: i === 2 ? 'say68253' : 'start',
        smash: i === 0 ? 'smash2' : 'smash',
        win: i === 2 ? 'say34960' : 'win',
        rally: i === 1 ? 'rally2' : 'rally',
      }[key] || key
    const text = scripts[i][k]
    if (!text) return
    const job = (this.busy = { i, text })
    const buffer = await this.load(this.path(i, k))
    if (this.busy !== job) return
    if (!buffer) {
      this.busy = null
      return
    }
    const src = (job.src = this.ctx.createBufferSource())
    src.buffer = buffer
    const gain = this.ctx.createGain()
    gain.gain.value = k === 'mine' ? 1.4 : 0.94
    src.connect(gain).connect(this.an)
    src.onended = () => {
      if (this.busy === job) {
        this.busy = null
        this.until = this.ctx.currentTime + 0.28
      }
    }
    src.start()
  }
  mouth(i) {
    if (this.busy?.i !== i) return 0
    this.an.getFloatTimeDomainData(this.values)
    let e = 0
    for (const a of this.values) e += a * a
    return Math.min(1, 6 * Math.sqrt(e / this.values.length))
  }
}
