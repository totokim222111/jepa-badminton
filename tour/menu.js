export const names = ['지피짱|Jipi', '젬짱|Gem', '클로드짱|Claude']
export const terms = {
  single: '단식|Singles',
  pair: '복식|Doubles',
  practice: '연습|Practice',
  play: '경기 시작|Play',
  pause: '일시 정지|Pause',
  resume: '계속하기|Resume',
  end: '경기 종료|End match',
  back: '돌아가기|Back',
  vr: 'VR 입장|Enter VR',
  exit: 'VR 종료|Exit VR',
  lobby: '경기 준비|Lobby',
  again: '다시 대결|Rematch',
  align: '정면 맞춤|Recenter',
  gear: '라켓 설정|Racket',
  fit: '손 맞춤|Grip fit',
  setup: '환경 설정|Settings',
  classic: '클래식|Classic',
  guidePage: '조작법|Controls',
  lang: 'English|한국어',
  opponent: '상대|Opponent',
  partner: '파트너|Partner',
  drill: '연습구|Feeds',
  level: '난이도|Difficulty',
  goal: '목표 점수|Play to',
  mode: '경기|Mode',
  balance: '밸런스|Balance',
  weight: '무게|Weight',
  shaft: '샤프트|Shaft',
  tension: '장력|Tension',
  length: '길이|Length',
  size: '헤드 크기|Head size',
  hand: '라켓 손|Hand',
  space: '수비 범위|Coverage',
  pace: '비행 속도|Pace',
  voice: '캐릭터 음성|Voices',
  sound: '효과음|Effects',
  guide: '타점 안내|Hit guide',
  read: '몸짓 읽기|Reads my moves',
  forget: '버릇 기억 지우기|Forget my habits',
  forgetAsk: '상대들이 익힌 내 버릇이 모두 사라집니다. 한 번 더 누르면 지웁니다.|Every rival forgets your habits. Press again to confirm.',
  forgot: '버릇 기억을 지웠습니다.|Your habits are forgotten.',
  waiting: '손을 내리고 코트를 보면 서브해요|Lower your hand and face the court',
  fooled: '속였다!|Sold the fake!',
  tricks: '속임|Fakes',
  known: '읽힘|Read',
  theme: '코트|Court',
  reset: '기본값|Reset',
  grabbing: '손을 옮긴 뒤 트리거를 놓으세요.|Move your hand, then release the trigger.',
  saved: '보정을 저장했습니다.|Grip saved.',
  limit: '35 cm 안에서 다시 맞추세요.|Try again within 35 cm.',
  calibrate: '트리거로 맞추기|Fit with trigger',
  cancel: '취소|Cancel',
  clear: '클리어|Clear',
  drive: '드라이브|Drive',
  lift: '리프트|Lift',
  drop: '드롭|Drop',
  smash: '스매시|Smash',
  serve: '서비스|Serve',
  in: '인|In',
  out: '아웃|Out',
  netFault: '네트|Net',
  win: '승리|Victory',
  loss: '패배|Defeat',
  point: '득점|Point won',
  lost: '실점|Point lost',
  ally: '파트너가 받아요|Partner’s shot',
  rally: '랠리|Rally',
  record: '최장 랠리|Best rally',
  fast: '최고 속도|Top launch speed',
  returns: '리턴|Returns',
  feeds: '피드|Feeds',
  wait: '서비스 준비|Get ready',
  swing: '스윙하세요|Swing now',
  chance: '찬스! 높은 타점에서 내려치세요|Chance! Hit it down from high up',
  clean: '정타|Clean',
  edge: '빗맞음|Off-centre',
  newBest: '최고 기록|New best',
  unable: 'VR 기기를 연결한 뒤 다시 시도하세요.|Connect a VR headset and try again.',
  loading: '코트 준비 중…|Preparing court…',
  failed: '로딩 실패 · 다시 시도|Load failed · Retry',
}
const labels = {
  mode: ['single', 'pair', 'practice'],
  opponent: ['무작위|Random', ...names],
  partner: ['자동|Auto', ...names],
  drill: ['혼합|Mixed', '스매시 연습|Smash setup', '드라이브|Drives', '스매시 수비|Smash defense'],
  level: ['JEPA 맞춤|JEPA Auto', '입문|Rookie', '중급|Club', '마스터|Master'],
  balance: ['헤드 헤비|Head heavy', '이븐|Even', '헤드 라이트|Head light'],
  weight: ['3U · 87 g', '4U · 82 g', '5U · 77 g'],
  shaft: ['유연함|Flexible', '단단함|Stiff'],
  hand: ['오른손|Right', '왼손|Left'],
  space: ['제자리|Stationary', '한 걸음|One step', '넓게|Wide'],
  pace: ['느리게|Slow', '편하게|Comfort', '실시간|Real time'],
  theme: ['아레나|Arena', '사이버|Cyber'],
}
const ranges = {
  goal: [5, 11, 15, 21],
  length: [56, 80, 0.5, ' cm'],
  size: [80, 155, 5, '%'],
  tension: [20, 32, 1, ' lb'],
}
const keys = ['gear', 'fit', 'setup', 'classic']
const icons = [
  'M5 18l-3 3m3-3 4-5c-3-7 6-14 11-10 6 6-5 16-11 10m-5 4 3 3',
  'M5 13V7a1.5 1.5 0 0 1 3 0v4-7a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v9l2-3c2-2 4 0 2 3l-4 7H9l-6-7q-2-5 2-1z',
  'M2 6h6m4 0h10M2 12h12m4 0h4M2 18h3m4 0h13M8 4v4m10 2v4M5 16v4',
  'M4 20 20 4M8 4h12v12',
]
export const tr = (s, key) => {
  const [ko, en] = (terms[key] ?? key).split('|')
  return s.lang && en ? en : ko
}
export function change(s, key, d) {
  if (key.startsWith('g:')) {
    const i = Number(key[2]),
      g = s.grip[s.hand],
      max = i < 3 ? 350 : 180
    g[i] = Math.max(-max, Math.min(max, g[i] + d))
    return
  }
  if (key === 'goal') {
    s.goal = ranges.goal[(ranges.goal.indexOf(s.goal) + d + 4) % 4]
    return
  }
  if (ranges[key]) {
    const [a, b, step] = ranges[key]
    s[key] = Math.max(a, Math.min(b, s[key] + step * d))
    return
  }
  const n = labels[key]?.length || 2
  do {
    s[key] = (s[key] + d + n) % n
  } while (key === 'partner' && s.partner && s.partner === s.opponent)
  if (key === 'opponent' && s.opponent === s.partner) s.partner = 0
}
export function layout(s, page, g, xr, supported, notice) {
  const t = (k) => tr(s, k),
    rows = [],
    action = (...items) => rows.push({ buttons: items.map((key) => ({ key, label: t(key) })) })
  const note = (key) => rows.push({ note: t(key) })
  const field = (k) => {
    const i = Number(k[2]),
      grip = k.startsWith('g:')
    let name = grip ? 'XYZ'[i % 3] + ' ' + t(i < 3 ? '위치|Position' : '각도|Angle') : t(k)
    const opts = labels[k] || ['끄기|Off', '켜기|On']
    let val = grip
      ? s.grip[s.hand][i] + (i < 3 ? ' mm' : '°')
      : ranges[k]
        ? s[k] + (k === 'goal' ? '' : ranges[k][3])
        : t(opts[s[k]])
    if (k === 'level' && !s.level) val += ' ' + Math.round(s.skill * 100)
    if (xr && k === 'opponent' && s.opponent)
      val += ' · ' + t(['올라운드|All-round', '공격|Attack', '수비|Defense'][s.opponent - 1])
    rows.push({ name, val, k })
  }
  const fields = (...arr) => arr.forEach(field)
  if (page === 'lobby') {
    if (xr) field('mode')
    field('opponent')
    if (s.mode === 1) field('partner')
    if (s.mode !== 2) fields('level', 'goal')
    else fields('drill', 'space', 'pace')
    if (xr) {
      action('gear', 'fit', 'setup')
      action('align', 'guidePage', 'lang')
      action('play', 'exit')
    } else action(...(supported ? ['vr', 'play'] : ['play', 'vr']))
  } else if (page === 'gear') {
    fields('balance', 'weight', 'shaft', 'tension', 'length', 'size')
    note(
      [
        '스매시 위력 증가 · 연속 동작은 느리게|More power, slower recovery',
        '공수 균형 · 낮은 장력은 넓은 스윗스팟|Balanced play. Lower tension widens the sweet spot.',
        '빠른 연속 리턴 · 스매시 위력 감소|Faster recovery, lighter smashes',
      ][s.balance]
    )
    action('back', 'reset')
  } else if (page === 'fit') {
    field('hand')
    for (let i = 0; i < 6; i++) field('g:' + i)
    if (notice) note(notice)
    action('back', xr ? 'calibrate' : 'vr', 'reset')
  } else if (page === 'calibrate') {
    note(notice || '라켓 손의 트리거를 누르면 채가 멈춥니다.|Hold the racket trigger to freeze the racket.')
    note('손을 손잡이에 맞춘 뒤 놓으세요.|Align your hand with the grip, then release.')
    action('cancel')
  } else if (page === 'setup') {
    fields('space', 'pace', 'theme', 'voice', 'sound', 'guide', 'read')
    if (notice) note(notice)
    action('forget')
    action('back', 'lang', 'reset')
  } else if (page === 'pause') {
    note(
      g.mode === 1
        ? t('파트너|Partner') +
            ' · ' +
            t(names[g.lineup[2]]) +
            '   /   ' +
            t(names[g.lineup[0]]) +
            ' + ' +
            t(names[g.lineup[1]])
        : names[g.lineup[0]]
    )
    note(g.score.join('  –  '))
    action('resume', 'end')
    action('gear', 'fit', 'setup')
    if (xr) action('align', 'guidePage', 'exit')
    else action('vr', 'guidePage')
  } else if (page === 'over') {
    note(g.score.join('  –  '))
    note(t('record') + '  ' + g.best + '     ' + t('fast') + '  ' + Math.round(g.top) + ' km/h')
    if (g.hits)
      note(
        t('clean') +
          '  ' +
          Math.round((g.clean / g.hits) * 100) +
          '%     ' +
          t('newBest') +
          '  ' +
          Math.round(Math.max(s.record || 0, g.top)) +
          ' km/h'
      )
    if (g.fakes + g.reads) note(t('tricks') + '  ' + g.fakes + '     ' + t('known') + '  ' + g.reads)
    action('again', 'lobby')
  } else {
    note('주변을 비우고 스트랩을 착용하세요.|Clear your play space and secure the straps.')
    note(
      'VR · 트리거로 서브하거나 반대 손 트리거로 셔틀을 띄워 치세요.|VR · Trigger serves. Toss with the other trigger and swing.'
    )
    note('Y 또는 B로 일시 정지 · 정면 맞춤으로 코트 정렬|Y or B pauses. Recenter aligns the court.')
    note(
      '왼쪽 메뉴로 VR이 종료되면 다시 입장해 경기를 이어 가세요.|If the left menu button exits VR, re-enter to resume.'
    )
    note(
      '라켓을 위로 열면 클리어, 살짝 치면 드롭, 높게 내려치면 스매시.|Open the face to clear, tap to drop, swing down high to smash.'
    )
    if (!xr)
      note(
        '마우스·터치로 코스를 조준하고 타점에서 누르세요. 우클릭은 드롭, Esc는 메뉴입니다.|Aim and click or tap at contact. Right click drops. Esc opens the menu.'
      )
    action('back')
  }
  return { title: t(page === 'over' ? (g.winner ? 'loss' : 'win') : page), rows }
}
export function html(ui, s, featured) {
  const { page, data } = ui,
    t = (k) => tr(s, k),
    main = page === 'lobby'
  const button = (k, label = t(k), css = '') =>
    '<button class="' + css + '" data-key="' + k + '">' + label + '</button>'
  const el = (id) => document.getElementById(id)
  el('shell').hidden = !page
  el('hud').hidden = !!page
  if (!page) {
    el('pause').textContent = t('pause')
    return
  }
  document.documentElement.lang = s.lang ? 'en' : 'ko'
  document.title = t('JEPA Badminton · VR 배드민턴|JEPA Badminton · VR')
  for (const b of document.querySelectorAll('nav button')) b.textContent = t(b.dataset.key)
  const title = main
    ? '<h1>JEPA <b>BADMINTON</b></h1><div class="tabs">' +
      labels.mode.map((k, i) => button('mode:' + i, t(k), s.mode === i ? 'on' : '')).join('') +
      '</div>'
    : '<h2>' + data.title + '</h2>'
  el('panel').className = main ? '' : 'detail'
  const step = (r, d) =>
    '<button data-key="' +
    r.k +
    '" data-dir="' +
    d +
    '" aria-label="' +
    r.name +
    ' ' +
    (d < 0 ? '−' : '+') +
    '">' +
    (d < 0 ? '‹' : '›') +
    '</button>'
  el('panel').innerHTML =
    title +
    data.rows
      .map((r) =>
        r.note
          ? '<p>' + r.note + '</p>'
          : r.buttons
            ? '<div class="actions">' +
              r.buttons
                .map((b, i) =>
                  button(
                    b.key,
                    b.label,
                    i === 0 && ['play', 'vr', 'resume', 'back', 'again'].includes(b.key) ? 'primary' : ''
                  )
                )
                .join('') +
              '</div>'
            : '<div class="row"><span>' +
              r.name +
              '</span>' +
              step(r, -1) +
              '<strong>' +
              r.val +
              '</strong>' +
              step(r, 1) +
              '</div>'
      )
      .join('')
  el('athlete').innerHTML =
    main && !s.opponent
      ? '<strong>' + t('무작위|Random') + '</strong><span>' + t('경기마다 추첨|Draw on start') + '</span>'
      : main
        ? '<strong>' +
          t(names[featured]) +
          '</strong><span>' +
          t(['올라운드|All-round', '공격형|Attack', '수비형|Defense'][featured]) +
          '</span>'
        : ''
  el('athlete').hidden = !main
  el('athlete').style.borderColor = ['#66f4d2', '#ffbf42', '#ff9a81'][featured]
  document.querySelector('footer').innerHTML = keys
    .map((k, i) => {
      const label = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[i] + '"/></svg>' + t(k)
      return k === 'classic'
        ? '<a href="/classic/" title="Classic · EN / 中文">' + label + '</a>'
        : button(k, label)
    })
    .join('')
}
