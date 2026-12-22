// The arcade title. PRESS START plays the opening once, then opens the lobby.
// Both sit on top of the page, so the court keeps loading underneath.
export function titleScreen({ english, quiet, done }) {
  const root = document.getElementById('title'),
    start = document.getElementById('start'),
    shell = document.getElementById('shell')
  let video = null,
    timer = 0
  shell.inert = true
  start.querySelector('span').textContent = 'PRESS START'
  if (english) {
    start.setAttribute('aria-label', 'Start JEPA Badminton')
    document.getElementById('source').textContent = 'Based on AeroStrike v2 by yangwei251003 (MIT)'
  }
  function close() {
    if (!root.isConnected) return
    clearTimeout(timer)
    window.removeEventListener('keydown', key, true)
    if (video) {
      video.onended = video.onerror = video.onplaying = null
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    root.remove()
    shell.inert = false
    done()
  }
  function play() {
    if (video) return
    video = document.createElement('video')
    video.playsInline = true
    video.disablePictureInPicture = true
    video.muted = quiet()
    video.src = '/assets/opening.mp4'
    video.setAttribute('aria-label', 'JEPA Badminton opening')
    video.onended = video.onerror = video.onclick = close
    // A stalled download must not keep anyone out of the game.
    timer = setTimeout(close, 15000)
    video.onplaying = () => clearTimeout(timer)
    const skip = document.createElement('button')
    skip.id = 'skip'
    skip.textContent = english ? 'SKIP ▶▶' : '건너뛰기 ▶▶'
    skip.onclick = close
    root.replaceChildren(video, skip)
    root.className = 'opening'
    skip.focus({ preventScroll: true })
    video.play().catch(close)
  }
  // Runs before the game's own keys: Escape would open the pause menu.
  function key(e) {
    if (e.key === 'Tab') return
    if (['Escape', 'Enter', 'Space'].includes(e.code) && !e.repeat && document.activeElement?.id !== 'source') {
      e.preventDefault()
      video ? close() : play()
    }
    e.stopImmediatePropagation()
  }
  window.addEventListener('keydown', key, true)
  start.onclick = play
}
