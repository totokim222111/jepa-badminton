import * as T from 'three'
import { surface } from './panel.js'
import { base } from './game.js'

// The opening runs inside VR, on a big screen in front of the net. Played on
// the flat page it would use up the press that opens the VR session.
export function opening(scene, s) {
  const video = document.createElement('video')
  video.playsInline = true
  video.preload = 'auto'
  video.src = '/assets/opening.mp4'
  const film = new T.VideoTexture(video)
  film.colorSpace = T.SRGBColorSpace
  // 1280 pixels over 62 degrees: about one per display pixel on Quest 2.
  const screen = new T.Mesh(
    new T.PlaneGeometry(3.84, 2.16),
    new T.MeshBasicMaterial({ map: film, toneMapped: false })
  )
  const frame = new T.Mesh(new T.PlaneGeometry(3.96, 2.28), new T.MeshBasicMaterial({ color: 0x02060d }))
  frame.position.z = -0.01
  const { m: hint, tex, ctx } = surface(scene, 1024, 96, 1.9)
  hint.position.set(0, -1.28, 0.02)
  hint.visible = true
  const group = new T.Group()
  group.add(frame, screen, hint)
  scene.add(group)
  let timer = 0,
    shown = -1,
    playing = false
  const api = {
    get playing() {
      return playing
    },
    get time() {
      return playing ? video.currentTime : 0
    },
    get muted() {
      return video.muted
    },
    // Inside the press. The headset's own prompt can outlast the moment in which
    // a browser lets a page start a video with sound.
    prime() {
      if (!group.parent) return
      video.play().catch(() => {})
      video.pause()
    },
    place(head) {
      group.position.set(0, Math.max(1.35, head.p.y + 0.12), base - 3.2)
    },
    play(head, done) {
      playing = group.visible = true
      api.place(head)
      ctx.fillStyle = '#051322'
      ctx.fillRect(0, 0, 1024, 96)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#ffe337'
      ctx.font = 'bold 46px sans-serif'
      ctx.fillText(s.lang ? 'Pull a trigger to skip' : '트리거를 당기면 건너뜁니다', 512, 50, 980)
      tex.needsUpdate = true
      video.muted = !s.sound
      video.onended = video.onerror = done
      // A stalled download must not keep anyone out of the game.
      timer = setTimeout(done, 15000)
      video.onplaying = () => clearTimeout(timer)
      video.play().catch(done)
    },
    // The page's own video callbacks can stop while a headset session runs.
    draw() {
      const n = Math.floor(video.currentTime * 24)
      if (playing && n !== shown && video.readyState > 1) film.needsUpdate = true
      shown = n
    },
    hold(v) {
      if (playing) v ? video.pause() : video.play().catch(() => {})
    },
    // Plays once a visit, so everything it holds can go.
    stop() {
      if (!playing) return
      playing = false
      clearTimeout(timer)
      video.onended = video.onerror = video.onplaying = null
      video.pause()
      video.removeAttribute('src')
      video.load()
      scene.remove(group)
      for (const m of [frame, screen, hint]) {
        m.geometry.dispose()
        m.material.dispose()
      }
      film.dispose()
      tex.dispose()
    },
    hide: () => (group.visible = false),
  }
  return api
}
