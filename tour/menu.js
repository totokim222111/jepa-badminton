import { stages } from './stages.js'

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
  exit: 'VR 종료|Exit VR',
  lobby: '경기 준비|Lobby',
  again: '다시 대결|Rematch',
  align: '정면 맞춤|Recenter',
  gear: '라켓 설정|Racket',
  fit: '손 맞춤|Grip fit',
  setup: '환경 설정|Settings',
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
  shaken: '자세가 흔들려요|Off balance',
  spent: '상대가 지쳤어요|Running on empty',
  tricks: '속임|Fakes',
  known: '읽힘|Read',
  theme: '장소|Place',
  onTheWay: '가는 중|on the way',
  lostWay: '그 장소를 불러오지 못했습니다. 다시 골라 주세요.|That place did not load. Pick it again.',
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
  // The flat title page.
  headset: 'VR 헤드셋 전용 게임입니다. Quest 브라우저에서 이 주소를 열어 주세요.|This game needs a VR headset. Open this address in the Quest browser.',
  paused: '경기가 멈춰 있습니다. 누르면 VR에서 이어집니다.|Your match is paused. Press to go on in VR.',
  unable: 'VR을 시작하지 못했습니다. 헤드셋을 확인하고 다시 눌러 주세요.|VR did not start. Check the headset and press again.',
  failed: '코트를 불러오지 못했습니다. 다시 눌러 주세요.|The court did not load. Press to try again.',
  watch: '오프닝 보기|Watch the opening',
  source: '원작 AeroStrike v2 · yangwei251003 (MIT)|Based on AeroStrike v2 by yangwei251003 (MIT)',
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
  theme: stages.map((p) => p.name),
}
const ranges = {
  goal: [5, 11, 15, 21],
  length: [56, 92, 0.5, ' cm'],
  size: [80, 155, 5, '%'],
  tension: [20, 32, 1, ' lb'],
}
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
export function layout(s, page, g, notice, travelling) {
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
    if (k === 'theme' && travelling) val += ' · ' + t('onTheWay')
    if (k === 'opponent' && s.opponent)
      val += ' · ' + t(['올라운드|All-round', '공격|Attack', '수비|Defense'][s.opponent - 1])
    rows.push({ name, val, k })
  }
  const fields = (...arr) => arr.forEach(field)
  if (page === 'lobby') {
    fields('mode', 'opponent')
    if (s.mode === 1) field('partner')
    if (s.mode !== 2) fields('level', 'goal')
    else fields('drill', 'space', 'pace')
    field('theme')
    if (notice) note(notice)
    action('gear', 'fit', 'setup')
    action('align', 'guidePage', 'lang')
    action('play', 'exit')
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
    action('back', 'calibrate', 'reset')
  } else if (page === 'calibrate') {
    note(notice || '라켓 손의 트리거를 누르면 채가 멈춥니다.|Hold the racket trigger to freeze the racket.')
    note('손을 손잡이에 맞춘 뒤 놓으세요.|Align your hand with the grip, then release.')
    action('cancel')
  } else if (page === 'setup') {
    fields('space', 'pace', 'voice', 'sound', 'guide', 'read')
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
    action('align', 'guidePage', 'exit')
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
      '트리거로 서브하거나 반대 손 트리거로 셔틀을 띄워 치세요.|Trigger serves. Toss with the other trigger and swing.'
    )
    note('Y 또는 B로 일시 정지 · 정면 맞춤으로 코트 정렬|Y or B pauses. Recenter aligns the court.')
    note(
      '왼쪽 메뉴로 VR이 종료되면 다시 입장해 경기를 이어 가세요.|If the left menu button exits VR, re-enter to resume.'
    )
    note(
      '점수판 위 막대는 상대의 체력. 몰아붙이거나 속이면 무너져요.|The bar over the score is your rival’s stamina. Press or fool them to break it.'
    )
    note(
      '라켓을 위로 열면 클리어, 살짝 치면 드롭, 높게 내려치면 스매시.|Open the face to clear, tap to drop, swing down high to smash.'
    )
    action('back')
  }
  return { title: t(page === 'over' ? (g.winner ? 'loss' : 'win') : page), rows }
}
