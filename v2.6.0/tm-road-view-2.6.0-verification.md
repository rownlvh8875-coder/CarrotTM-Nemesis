# 당근 TM 3D 내비 2.6.0 검증 기록

소스는 PR #1의 병합 커밋 `c3f5957`을 포함한 릴리스 커밋 `26641ac`입니다. APK 버전은 2.6.0이고 versionCode는 23입니다.

| 테스트 | 결과 |
| --- | --- |
| `test-lanes.sh` | 통과. 차로 추정, 시뮬레이션 및 옆 차로 강조 조건 |
| `test-guidance.sh` | 통과. 안내 상태, 지연·복구, 중복 거리 처리 |
| `test-motion.sh` | 통과. 주행 움직임 보간 |
| `test-geometry.sh` | 통과. 지도 투영과 장면 테마 |
| `test-daylight.sh` | 통과. 일출·일몰과 낮 테마 |
| `test-turn-countdown.sh` | 통과. 회전 거리 갱신·보간과 취소 |
| `test-cues.sh` | 통과. 차량·안전운전 표시 |
| `test-carrotman.sh` | 통과. 서비스 5 디코딩, 패킷 유효성, GRT 상태 파일과 병합 |
| `UiCadenceTest` | 통과. 30·20·15 FPS 전환 및 복구 |
| `test-bridge.sh` | 통과. Android API 19 SDK로 컴파일해 GRT 브리지 주소·안내·신선도를 검사 |
| `test-nav-history.sh`, `NavHistoryTest` | 통과. API 19 `android.jar`로 컴파일했고 Android 4.4.2 Dalvik에서도 실행 |
| `test-maps.sh` | 통과. 지도 가져오기·저장·홈 Wi-Fi 갱신과 PC 지도 다운로드 |
| `CombinationTest`, `FrameIdentityTest` | 통과. 수신 출처 병합과 프레임 갱신 |
| `test-navigation.py`, `test-live.py` | 통과. 내비 패킷, WebSocket 재연결, `carrotNavi` 지원·미지원 |
| `test-nav-probe.sh` | 통과. 진단 훅 등록 범위·오류 처리 |
| `build-apk.sh`, `verify-mod.py` | 통과. `MainActivity`·`NavHud`를 포함한 APK 빌드 및 기존 키 서명 검증 |
| `test-install.sh` | 통과. 공식 HMG-API 1.1.0-rc.10 SDK 엔진에서 신규 설치, 2.5.0 → 2.6.0 업데이트, 제거 |
| Android 4.4.2 에뮬레이터 | 통과. 1024×600에서 2.5.0 → 2.6.0 업데이트, 전체화면 시뮬레이션 실행 |
| Android 4.4.2 모의 수신 | 통과. GRT 상태 파일의 160 m 안내에 모의 `carrotMan` WebSocket 패킷을 더해 회전 거리 여러 건을 갱신. 수신 기록에서 중계 상태와 제한속도·안전운전 안내의 출처를 확인. 화면용 차로 수·추천 차로는 생성되지 않음. |

README의 WebSocket 테스트 컴파일 명령에 `CarrotManNav.java`를 추가했습니다. `NavHistoryTest`의 테스트용 저장소에서 API 19에 없는 `Map.getOrDefault`를 같은 동작의 코드로 교체했습니다. 기존 테스트의 검증 항목은 모두 실행했습니다.

## 실차 확인

1. `설정 → 내비 수신 기록`의 출처 목록에서 `콤마 carrotMan (GRT 중계)`가 `수신`인지 확인합니다.
2. 제한속도와 안전운전 안내가 나오는 구간에서 같은 화면의 두 항목에 `carrotMan` 출처가 표시되는지 확인합니다.
3. 교차로에 접근할 때 회전 거리가 약 2초마다 크게 튀는 대신 더 자주 갱신되는지 확인합니다.
