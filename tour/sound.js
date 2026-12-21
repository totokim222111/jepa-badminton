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
export class Sound {
  constructor(s) {
    this.s = s
    this.busy = null
    this.cache = new Map()
    this.until = 0
  }
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.an = this.ctx.createAnalyser()
      this.an.fftSize = 256
      this.values = new Float32Array(256)
      this.an.connect(this.ctx.destination)
      this.load('/src/audio/court.wav')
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
          .catch(() => null)
      )
    return this.cache.get(url)
  }
  async fx(k, volume = 1, rate = 1, x = 0) {
    if (!this.s.sound || !this.ctx || !cues[k]) return
    const buffer = await this.load('/src/audio/court.wav')
    if (!buffer) return
    const set = cues[k],
      [offset, duration] = set[Math.floor(Math.random() * set.length)]
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain()
    src.buffer = buffer
    src.playbackRate.value = rate
    gain.gain.value = volume
    src.connect(gain)
    if (x && this.ctx.createStereoPanner) {
      const pan = this.ctx.createStereoPanner()
      pan.pan.value = Math.max(-0.72, Math.min(0.72, x * 0.32))
      gain.connect(pan).connect(this.ctx.destination)
    } else gain.connect(this.ctx.destination)
    src.start(0, offset, duration)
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
