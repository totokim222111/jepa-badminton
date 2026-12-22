# AeroStrike VR

[Quest와 일반 브라우저에서 플레이](https://aerostrike-remix.pages.dev/) · [클래식 2.5](https://aerostrike-remix.pages.dev/classic/) · [타격감과 균형](docs/feel.md) · [검증 기록](docs/verification.md)

## 처음 한 경기

1. 주변을 비우고 손목 스트랩을 착용합니다. Quest 브라우저에서 **VR 입장**을 누릅니다. 단식은 상대를, 복식은 상대 한 명과 내 파트너를 정합니다. 나머지 한 명은 상대 팀에 합류합니다. **무작위**는 경기 시작 때 다시 뽑습니다.
2. 컨트롤러로 버튼을 가리켜 트리거를 누릅니다. **정면 맞춤**은 지금 바라보는 수평 방향으로 네트를 정렬합니다. 고개를 돌려도 코트는 따라오지 않습니다.
3. **손 맞춤**에서 좌우를 고릅니다. **트리거로 맞추기**를 열고 라켓 손의 트리거를 누르면 채가 멈춥니다. 실제 손을 손잡이와 겹치고 트리거를 놓습니다. 축별 최대 35 cm까지 허용합니다. XYZ 위치는 1 mm, 각도는 1° 단위입니다. 양손을 따로 저장합니다.
4. **연습**에서 혼합, 스매시 연습, 드라이브, 스매시 수비 중 하나를 고릅니다. 스매시 연습은 앞쪽 약 2 m 높이로 띄워 줍니다. 민트색 원에 가는 원이 겹칠 때 스윙합니다. 라켓 손의 트리거로 바로 서브할 수 있습니다. 라켓 면을 바닥으로 기울이면 짧은 서브가 됩니다. 반대 손 트리거로 셔틀을 띄우고 직접 칠 수도 있습니다.
5. 살짝 치면 드롭, 위로 열어 올리면 클리어, 높은 타점에서 빠르게 내리면 스매시입니다. **세게 휘두를수록 셔틀이 빨라지고, 높은 곳에서 칠수록 낼 수 있는 최고 속도가 올라갑니다.** 상대를 몰아붙이면 짧고 높은 공이 옵니다. 노란 원과 “찬스!”가 보이면 내려치세요. 네트와 라인 판정은 실제 비행 경로를 씁니다. 상대도 네트에 걸리거나 아웃시킵니다. 원이 표시되지 않는 공은 나가는 공입니다. 경기 점수는 5·11·15·21점 중 선택합니다. 듀스는 2점 차 또는 각각 9·20·21·30점에서 끝납니다.
6. VR 안에서 멈출 때는 **왼손 Y** 또는 **오른손 B**를 누릅니다. 왼쪽 메뉴 버튼 입력을 제공하는 환경에서는 이 버튼도 지원합니다. [Meta 브라우저](https://developers.meta.com/vr/documentation/web/webxr-hands/)에서 왼쪽 메뉴 버튼으로 VR이 종료되면 경기가 자동으로 멈춥니다. 같은 탭에서 **VR 입장 → 계속하기**로 돌아옵니다. 새로고침하면 현재 경기가 사라집니다.

기본 언어는 한국어입니다. English를 누르면 메뉴, 조작 안내, 대사 음성과 자막이 바뀝니다. 마우스나 터치에서는 가로로 코스를 정하고 타점에서 클릭하거나 탭합니다. 위쪽은 강타, 아래쪽은 클리어, 우클릭 또는 Shift와 클릭은 드롭입니다. Esc로 일시 정지합니다.

## 제자리 플레이와 라켓

- **제자리 / 한 걸음 / 넓게**는 상대가 보낼 좌우 범위를 바꿉니다. 카메라의 강제 이동이나 흔들림은 없습니다. 상대는 공기 저항을 반영한 비행 계산으로 플레이어 앞의 타점을 맞춥니다. 타점 높이는 현재 눈높이에 맞추므로 앉아서도 할 수 있습니다. 복식에서는 같은 편이 받을 셔틀을 미리 구분합니다.
- 4U 이븐 밸런스, 유연한 샤프트, 24 lb가 기본입니다. 헤드 헤비와 3U는 힘을, 헤드 라이트와 5U는 다음 스윙까지의 회복을 우선합니다. 높은 텐션은 방향 오차와 스윗스팟을 함께 줄입니다. 실제 컨트롤러 질량이 변하지는 않습니다.
- 길이 56~80 cm, 헤드 80~155%, 장력 20~32 lb를 설정할 수 있습니다. 헤드와 프레임 사이의 충돌 판정은 라켓 헤드의 이전 위치부터 현재 위치까지 회전을 보간합니다.
- 지피짱은 올라운드형, 젬짱은 공격형, 클로드짱은 수비형입니다. 준비 자세와 선호 타점, 스매시 선택, 이동 속도, 수비 범위가 다릅니다. 지피짱은 재킷을 벗은 버전입니다. 세 명의 3D 모델은 [AI 캐릭터 시트](https://github.com/totokim222111/ai-character-sheets/tree/main/3d-models)의 게임용 최종본을 사용했습니다.
- [JEPA Table Tennis](https://github.com/totokim222111/jepa-table-tennis)의 경량 예측 구조를 확장했습니다. 상대는 라켓뿐 아니라 머리 방향과 빈손을 보고 코스를 짐작하며, 칠수록 내 버릇을 익힙니다. 다른 곳을 보고 치면 역동작에 걸립니다. 난이도는 그대로 두고 반응만 바꿉니다([플레이어를 읽는 상대](docs/reader.md)). 맞춤 난이도는 득실점과 랠리 길이로 조절합니다. 브라우저에서만 계산하며 추적 자료를 서버에 올리지 않습니다.

## 캐릭터 움직임

[세 캐릭터가 라켓을 쥔 손의 수정 전후 비교](docs/grip-review.png) · [지피 백핸드, 젬 점프 스매시, 클로드 낮은 수비 영상](docs/shot-review.mp4)

몸통과 골반이 먼저 회전하고 어깨와 팔꿈치를 따라 라켓이 가속합니다. 서버가 셔틀을 손에서 놓고, 앞뒤로 발을 바꾸며 뛰어올라 스매시하거나, 디딤발을 고정하고 낮은 공을 받아냅니다. 포핸드·백핸드는 접근 방향에 따라 바꿉니다. 셔틀이 해당 캐릭터의 스트링 면에 닿지 않으면 AI도 헛스윙합니다. 빠르게 휘두를 때만 라켓이 지나간 자리에 75 ms 동안 잔상이 보입니다.

세 선수의 관절과 타점을 확인하려면 게임을 로컬에서 실행하고 별도 터미널에서 `node tools/poses.mjs swing`을 실행합니다. 측면은 `node tools/poses.mjs side http://127.0.0.1:8243/ side`입니다. FFmpeg가 필요합니다. 같은 시각에 세 선수가 타격하는 검사용 상황이며 게임의 뼈대와 렌더러를 그대로 씁니다.

## Quest 2 프레임 확인

게임은 지원 기기에 72 Hz를 요청합니다. 복식에서 네트 건너편 두 선수의 메시를 가볍게 그리며, 지연이 지속되면 파트너의 메시와 주변부 해상도도 조절합니다. 스윙, 타격 판정, 발 위치와 셔틀은 프레임마다 갱신합니다.

한 랠리 후 **Y 또는 B**로 일시 정지하면 최근 최대 360개 XR 프레임 간격의 평균 FPS와 P95, 지연 횟수가 보입니다. P95는 간격의 95%가 그 값 이하라는 뜻입니다. 지연은 72 Hz에서 한 프레임 시간의 1.5배인 20.83 ms를 넘은 간격입니다. 표시는 72개 표본부터 시작하며 메뉴 시간은 제외합니다. [측정 방법과 결과](docs/performance.md)에서 PC 측정과 실기 확인 범위를 구분했습니다.

## 빌드와 테스트

Node 24에서 `npm ci`, `npm test`, `npm start`를 실행합니다. 로컬 주소는 http://127.0.0.1:8243/ 입니다. Chrome과 격리된 테스트 환경이 있는 경우 서버를 켠 상태에서 `npm run qa`로 WebXR 에뮬레이션까지 확인합니다. Windows는 BrowserStation 격리 프리로드가 필요합니다.

`npm run build`의 정적 배포 폴더는 `dist/`입니다. 새 경기 모드는 로컬 1인 대 AI입니다. 예전 대회·공방과 멀티플레이 UI는 [클래식](docs/classic.md)에 남겨 두었습니다. 클래식은 영어·중국어로 동작하며 친구 방은 별도 WebSocket 서버가 필요합니다. Pages 정적 배포에서는 온라인 방을 제공하지 않습니다.

## 원본과 참고작

[원작](https://github.com/yangwei251003/aerostrike-v2)의 MIT 라이선스와 [음향 출처](src/audio/CREDITS.md)를 유지합니다. 비행, 승점, 코트, 라켓 및 셔틀 형상과 타격 효과를 재사용합니다. 로비 배경은 원작에 포함된 영상에서 가져온 한 프레임입니다. 캐릭터 모델의 출처와 파일 해시는 [모델 목록](docs/models.json)에 기록했습니다. JEPA Table Tennis의 한국어 음성 24개를 재사용했습니다. 파트너 콜 3개와 영어 대사는 로컬 Drama 3로 합성했습니다. 기합은 두 언어에서 공유합니다.

[Shuttle Smash](https://www.meta.com/experiences/shuttle-smash/1450523291480610/)의 좁은 공간 플레이와 반복 연습, [Badminton Elite VR](https://www.meta.com/experiences/badminton-elite-vr/1450072961531360/)의 자유로운 서브와 타점별 샷을 참고했습니다.

## Quick start in English

Choose **English**, then **Enter VR**. Use the controller ray and trigger to select options. Recenter facing the net. Under Grip fit, hold the racket trigger to freeze it, move your real hand onto the handle and release. Start in Practice. Serve with the racket trigger, or toss with the opposite trigger and swing. Touch the shuttle gently to drop, open the face to clear or hit down high for a smash. Use Y or B to pause in VR. If the left menu button closes VR, the match pauses automatically. Re-enter from the same tab, then choose Resume. English includes voice lines and captions.
