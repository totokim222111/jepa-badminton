import * as T from 'three'

export function surface(scene, w, h, width) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.generateMipmaps = false
  tex.minFilter = T.LinearFilter
  const m = new T.Mesh(
    new T.PlaneGeometry(width, (width * h) / w),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  )
  m.renderOrder = 6
  m.visible = false
  scene.add(m)
  return { m, tex, ctx: c.getContext('2d') }
}
export function spatial(scene, s) {
  const panel = surface(scene, 1024, 1024, 1.48),
    board = surface(scene, 1024, 256, 4.75)
  // Beside the court, away from the racket hand and above the partner's head.
  // Over the net it covered four in ten incoming shots.
  // The umpire sits just to the left of it.
  board.m.scale.setScalar(0.66)
  function placeBoard() {
    const side = s.hand ? 1 : -1
    board.m.position.set(3.75 * side, 2.75, -2.2)
    board.m.rotation.y = -0.5 * side
  }
  const ray = new T.Raycaster(),
    vec = new T.Vector3()
  const cursors = [0, 1].map(() => {
    const dot = new T.Mesh(
      new T.SphereGeometry(0.013, 10, 8),
      new T.MeshBasicMaterial({ color: 0xffdf6a, depthTest: false, transparent: true })
    )
    const beam = new T.Line(
      new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -1)]),
      new T.LineBasicMaterial({ color: 0x8cfce7, transparent: true, opacity: 0.75 })
    )
    dot.renderOrder = 9
    dot.visible = beam.visible = false
    scene.add(dot, beam)
    return { dot, beam }
  })
  let boxes = [],
    focus = [],
    last = '',
    info,
    page
  function place(head) {
    const flat = vec.set(0, 0, -1).applyQuaternion(head.q)
    flat.y = 0
    flat.normalize()
    panel.m.position.copy(head.p).addScaledVector(flat, 1.65)
    panel.m.position.y = Math.max(0.81, head.p.y - 0.09)
    panel.m.lookAt(head.p.x, panel.m.position.y, head.p.z)
    panel.m.updateMatrixWorld(true)
  }
  function paint() {
    boxes = []
    const { ctx: c, tex } = panel
    c.fillStyle = '#061624'
    c.fillRect(0, 0, 1024, 1024)
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.fillStyle = '#68f7dc'
    c.font = 'italic 48px Barlow, sans-serif'
    c.fillText('JEPA BADMINTON', 54, 65)
    c.textAlign = 'right'
    c.font = 'bold 42px sans-serif'
    c.fillStyle = 'white'
    c.fillText(info.title, 970, 65, 510)
    const dy = Math.min(135, 850 / info.rows.length),
      h = dy - 9
    const text = (x, y, label, max, color = '#fff', size = 37) => {
      c.font = 'bold ' + size + 'px sans-serif'
      c.fillStyle = color
      c.fillText(label, x, y, max)
    }
    const btn = (x, y, w, key, label, d = 0, on = false) => {
      const active = focus.includes(boxes.length)
      boxes.push({ x, y, w, h, key, d })
      c.fillStyle = active ? '#61f8d6' : on ? '#cf3824' : '#17364d'
      c.fillRect(x, y, w, h)
      c.textAlign = 'center'
      text(x + w / 2, y + h / 2, label, w - 20, active ? '#061524' : 'white', d ? 54 : 37)
    }
    info.rows.forEach((r, i) => {
      const y = 137 + i * dy,
        cy = y + h / 2
      c.textAlign = 'center'
      if (r.note) {
        c.font = 'bold 33px sans-serif'
        const words = r.note.split(' '),
          lines = ['']
        for (const w of words) {
          if (c.measureText(lines.at(-1) + ' ' + w).width > 880) lines.push('')
          lines[lines.length - 1] += ' ' + w
        }
        lines.forEach((line, l) =>
          text(512, cy + (l - (lines.length - 1) / 2) * 40, line, 920, '#e6f6ff', 33)
        )
      } else if (r.buttons) {
        const w = 936 / r.buttons.length
        r.buttons.forEach((b, j) =>
          btn(50 + j * w, y, w - 10, b.key, b.label, 0, ['play', 'back', 'again', 'resume'].includes(b.key))
        )
      } else {
        c.textAlign = 'left'
        text(56, cy, r.name, 284, '#b8d9ec')
        btn(354, y, 118, r.k, '−', -1)
        text(662, cy, r.val, 346, '#91ffe5', 38)
        btn(856, y, 118, r.k, '+', 1)
      }
    })
    tex.needsUpdate = true
  }
  function show(ui, head, align = false) {
    const placeAgain = align || ui.page !== page || !panel.m.visible
    page = ui.page
    info = ui.data
    panel.m.visible = !!page
    board.m.visible = !page
    if (!page) placeBoard()
    panel.m.scale.setScalar(page === 'calibrate' ? 0.58 : 1)
    if (page) {
      if (placeAgain) place(head)
      if (placeAgain && page === 'calibrate') panel.m.position.y += 0.55
      paint()
    } else cursors.forEach(({ dot, beam }) => (dot.visible = beam.visible = false))
  }
  function point(hands, pulse) {
    if (!page) return []
    const next = hands.map((h, i) => {
      const { dot, beam } = cursors[i]
      dot.visible = beam.visible = false
      if (!h.ray) return -1
      ray.set(h.ray.p, vec.set(0, 0, -1).applyQuaternion(h.ray.q))
      const hit = ray.intersectObject(panel.m, false)[0]
      if (!hit) return -1
      dot.visible = beam.visible = true
      dot.position.copy(hit.point)
      beam.position.copy(h.ray.p)
      beam.quaternion.copy(h.ray.q)
      beam.scale.z = hit.distance
      const x = hit.uv.x * 1024,
        y = (1 - hit.uv.y) * 1024
      return boxes.findIndex((b) => x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 3 && y <= b.y + b.h + 3)
    })
    if (next.join() !== focus.join()) {
      next.forEach((k, i) => {
        if (k >= 0 && k !== focus[i]) pulse(0.12, 16, i)
      })
      focus = next
      paint()
    }
    return next.map((i) => boxes[i])
  }
  // `gauges` is what each rival has left in the legs, 0 to 1.
  function status(score, hint, sub, gauges = []) {
    const key = [score, hint, sub, gauges].join()
    if (key === last) return
    last = key
    const c = board.ctx
    c.clearRect(0, 0, 1024, 256)
    c.fillStyle = '#051322ee'
    c.fillRect(0, 0, 1024, sub ? 250 : 174)
    gauges.forEach((left, i) => {
      const w = (1024 - 24 * (gauges.length - 1)) / gauges.length,
        x = i * (w + 24)
      c.fillStyle = '#ffffff2e'
      c.fillRect(x, 0, w, 19)
      c.fillStyle = left > 0.5 ? '#70ffdf' : left > 0.25 ? '#ffcf5a' : '#ff7a6b'
      c.fillRect(x, 0, w * left, 19)
    })
    c.textAlign = 'center'
    c.fillStyle = '#70ffdf'
    c.font = 'bold 67px sans-serif'
    c.fillText(score.replaceAll('\n', '  '), 512, 75, 990)
    c.fillStyle = '#fff'
    c.font = 'bold 58px sans-serif'
    c.fillText(hint, 512, 146, 970)
    if (sub) {
      c.fillStyle = '#ffe1ad'
      c.fillText(sub, 512, 219, 960)
    }
    board.tex.needsUpdate = true
  }
  return {
    show,
    point,
    status,
    hide() {
      panel.m.visible = board.m.visible = false
      cursors.forEach(({ dot, beam }) => (dot.visible = beam.visible = false))
    },
  }
}
