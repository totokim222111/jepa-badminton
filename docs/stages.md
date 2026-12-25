# 야외 스테이지를 만드는 법

약수터, 산사 앞마당, 아파트 공터, 복지회관은 헤드셋이 실시간으로 계산하기에는 무거운 장면입니다. 나무만 수백 그루이고 잎이 수천만 장입니다. 그래서 Blender의 Cycles로 빛까지 계산한 뒤, **플레이어의 눈이 있는 자리에서 본 모습**을 가벼운 메시와 텍스처로 옮깁니다. 제자리와 한 걸음 안에서는 실제 거리와 시차가 그대로 느껴집니다.

| 층 | 담는 것 | 형태 |
| --- | --- | --- |
| `far` | 건물, 산, 숲, 하늘 | 눈에서 본 360° 그림을 실제 깊이만큼 밀어낸 메시 |
| `ground` | 코트와 마당, 나무 그림자, 낙엽 | 위에서 내려다본 그림. 발밑에는 결(`detail`)을 따로 겹치고 코트 선은 픽셀마다 계산 |
| `mid` | 코트 둘레의 나무와 현수막 | 한 그루씩 따로 찍어 제자리에 세운 그림. 잎 끝이 바람에 흔들린다 |
| `props` | 네트 기둥, 의자, 헌옷수거함처럼 손 닿을 거리의 물건 | 진짜 3D 메시에 빛을 구운 텍스처 |

한 장소의 배경은 삼각형 3만 개, 드로우콜 여섯 개 안팎이고 텍스처는 KTX2로 압축합니다. 실내 체육관이나 네온 경기장을 고르면 내려받지 않습니다.

복식 경기를 WebXR 에뮬레이션으로 진행하며 잰 값입니다(선수, 라켓, 점수판 포함). 예산은 눈당 삼각형 15만 개, 드로우콜 100개입니다. **Quest 2 실기의 프레임 시간은 아직 재지 않았습니다.**

| 장소 | 눈당 삼각형 | 눈당 드로우콜 | 내려받는 크기 |
| --- | ---: | ---: | ---: |
| 약수터 | 131,848 | 41 | 28 MB |
| 산사 앞마당 | 131,980 | 44 | 28 MB |
| 아파트 공터 | 131,643 | 44 | 20 MB |
| 복지회관 | 131,707 | 44 | 25 MB |

- **셔틀이 가장 밝다.** 하늘과 건물은 흰색보다 낮은 밝기에서 멈추고, 셔틀이 오가는 정면에는 흰 물건을 두지 않습니다.
- **그림자의 방향이 같다.** 선수, 라켓, 셔틀의 그림자는 렌더에 쓴 해의 방위와 높이로 눕습니다. 해가 진 아파트 공터에서는 발밑에만 맺힙니다.
- **고양이 심판**은 장소마다 다른 자리에 앉습니다. 바위, 석등, 헌옷수거함, 자판기 위입니다.
- **소리**는 새, 물, 풍경, 거리 소음을 합성해 만들었습니다(`tools/stages/air.py`).

## 에셋

나무, 석탑, 석등, 전각, 바위, 땅의 질감은 [OpenWorld Asset Library](https://openworld-assets.pages.dev/)에서 골랐습니다. CC0와 공공누리 1유형만 씁니다. 사용한 에셋의 `attribution`, `license`, `license_url`, `source_url`은 [CREDITS.txt](../CREDITS.txt)에 자동으로 기록하며 게임의 `credits.txt`에도 들어갑니다. 아파트, 복지회관, 놀이터, 전봇대, 현수막과 간판은 직접 만들었습니다.

## 다시 만들기

Blender 5.2, Python(`numpy`, `opencv-python`, `scipy`, `pillow`, `pygltflib`), [Basis Universal](https://github.com/BinomialLLC/basis_universal)의 `basisu`가 필요합니다.

```sh
node tools/stages/fetch.mjs                  # 에셋을 받아 체크섬을 확인한다
python tools/stages/signs.py                 # 현수막, 간판, 창문
blender -b -P tools/stages/spring.py -- look quick   # 시험 렌더
blender -b -P tools/stages/spring.py -- final        # 네 층을 최종 품질로 굽는다
BASISU=basisu python tools/stages/pack.py spring     # assets/stages/spring
node tools/stages/credits.mjs                # CREDITS.txt
node tools/stages-qa.mjs                     # 게임 안에서 화면과 예산을 확인한다
```

`looks.py`에 장소별 노출, 안개, 발밑의 결이 있고 `tour/stages.js`에 게임이 쓰는 조명, 그림자, 심판 자리가 있습니다.
