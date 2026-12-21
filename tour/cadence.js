// Measure real XR callback intervals, never the clamped simulation step.
// Fixed storage: summaries are calculated only on menu open, outside play.
export class Cadence {
  constructor() {
    this.gaps = new Float32Array(360)
    this.reset()
  }
  reset() {
    this.total = 0
    this.pressure = false
    this.break()
  }
  break() {
    this.last = undefined
    this.count = this.late = this.good = this.bad = 0
  }
  sample(ms) {
    const prior = this.last
    this.last = ms
    if (prior == null || ms <= prior) return false
    const gap = ms - prior
    this.gaps[this.total++ % this.gaps.length] = gap
    if (gap > 1500 / 72) this.late++
    if (++this.count < 72) return false
    // Two consecutive slow windows to step down. Six clean windows to
    // restore detail. A serve or a single hitch cannot cause LOD flutter.
    this.bad = this.late >= 3 ? this.bad + 1 : 0
    this.good = this.late === 0 ? this.good + 1 : 0
    this.count = this.late = 0
    const priorLevel = this.pressure
    if (this.bad >= 2) this.pressure = true
    if (this.good >= 6) this.pressure = false
    return this.pressure !== priorLevel
  }
  summary() {
    const n = Math.min(this.total, this.gaps.length)
    if (n < 72) return null
    const data = this.gaps.slice(0, n).sort()
    const duration = data.reduce((sum, gap) => sum + gap, 0)
    const late = data.reduce((sum, gap) => sum + (gap > 1500 / 72), 0)
    return { n, fps: (n * 1000) / duration, p95: data[Math.ceil(n * 0.95) - 1], max: data[n - 1], late }
  }
  label(english) {
    const s = this.summary()
    if (!s) return ''
    const late = english ? 'Late' : '지연'
    return `XR  ${s.fps.toFixed(1)} FPS  ·  P95 ${s.p95.toFixed(1)} ms  ·  ${late} ${s.late}/${s.n}`
  }
}
