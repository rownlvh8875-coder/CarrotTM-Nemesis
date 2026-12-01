# 당근 TM 3D 내비 2.7.0 검증 기록

태그 `v2.7.0`이 가리키는 릴리스 커밋은 `e10b8a1e102a85e408ecdae5e66c5d0b145a70ff`입니다. PR #2 병합 커밋 `abb3663`을 포함하며 APK 버전은 2.7.0, versionCode는 24입니다.

| 테스트 | 결과 |
| --- | --- |
| `test-radar.sh` | 통과. 패킷 길이, 앞차와 중복 제외, 유효 범위, 최대 6대, 데이터 만료, 파서와 시뮬레이션 |
| `test-lanes.sh`, `test-guidance.sh` | 통과. 차로 추정과 추천 차로, 안내 상태와 복구 |
| `test-motion.sh`, `test-turn-countdown.sh`, `test-cues.sh` | 통과. 움직임 보간, 회전 거리 갱신, 주행 표시 |
| `test-geometry.sh`, `test-daylight.sh`, `UiCadenceTest` | 통과. 장면과 테마, 자동 낮·밤 판정, 화면 갱신 주기 |
| `test-carrotman.sh`, `test-bridge.sh`, `test-nav-history.sh` | 통과. 콤마 중계, 순정 내비 브리지와 수신 기록 |
| `test-maps.sh`, `test-nav-probe.sh` | 통과. 지도 가져오기·갱신, 순정 내비 진단 훅 |
| `CombinationTest`, `FrameIdentityTest`, `test-navigation.py`, `test-live.py` | 통과. 수신 출처 병합, 프레임과 WebSocket |
| `build-apk.sh`, `apksigner verify --print-certs`, `verify-mod.py` | 통과. 공개 2.6.0 APK와 인증서 일치, HMG-API 작성자 서명 검증 |
| `test-install.sh` | 통과. HMG-API 1.1.0-rc.10 SDK에서 새 설치, 2.6.0 → 2.7.0 업데이트, 제거 |
| Android 4.4.2 에뮬레이터 | 통과. 1024×600에서 2.6.0 → 2.7.0 앱 업데이트 후 시뮬레이션의 좌우 회색 차량을 확인 |

두 APK의 Android API 19용 서명 인증서 SHA-256은 `0201d5b9f1fe5a09fe16a5303ab3308878da2d5b59267a31da800f28906bfc48`입니다. HMG-API 작성자 UUID도 `7cbae9f1-4623-8812-9750-2b84c14292ac`로 같습니다.

네메시스 ZIP 최상위에 `NEMESIS.data`와 `packages/`가 있으며 그 안의 모드 ZIP은 배포된 HMG-API 업데이트 ZIP과 바이트 단위로 일치합니다. 실차에서는 주변 차량 배치와 주행 중 렌더링을 확인해야 합니다.
