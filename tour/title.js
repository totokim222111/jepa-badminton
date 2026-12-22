// The only flat page. PRESS START opens the VR session itself: the browser
// allows that only straight from a press, so nothing may come in between.
import { tr } from './menu.js'

const pages = {
  loading: ['LOADING'],
  start: ['PRESS START'],
  resume: ['CONTINUE', 'paused'],
  unable: ['PRESS START', 'unable'],
  headset: ['VR ONLY', 'headset'],
  failed: ['RETRY', 'failed'],
}
export function titlePage(s, press) {
  const el = (id) => document.getElementById(id),
    root = el('title'),
    start = el('start')
  let page = 'loading'
  start.onclick = () => (page === 'failed' ? location.reload() : press())
  return (next) => {
    page = next
    const [label, note] = pages[page]
    document.documentElement.lang = s.lang ? 'en' : 'ko'
    document.title = tr(s, 'JEPA Badminton · VR 배드민턴|JEPA Badminton · VR')
    start.disabled = page === 'loading' || page === 'headset'
    start.querySelector('span').textContent = label
    root.classList.toggle('noted', !!note)
    el('note').textContent = note ? tr(s, note) : ''
    // Without a headset the opening is all there is to see here.
    el('watch').hidden = page !== 'headset'
    el('watch').textContent = tr(s, 'watch')
    el('source').textContent = tr(s, 'source')
  }
}
