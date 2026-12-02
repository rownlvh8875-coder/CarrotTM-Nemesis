# 당근 TM 3D 내비 2.8.0 검증 기록

PR #5 병합 커밋 `c10555b`에 버전과 설치 안내를 반영했습니다. APK는 2.8.0, versionCode 25입니다.

| 검증 | 결과 |
| --- | --- |
| `test-lanes.sh`, `test-guidance.sh` | 통과 |
| `test-motion.sh`, `test-turn-countdown.sh`, `test-cues.sh` | 통과 |
| `test-geometry.sh`, `test-daylight.sh`, `UiCadenceTest` | 통과 |
| `test-carrotman.sh`, `test-radar.sh`, `test-bridge.sh`, `test-nav-history.sh` | 통과 |
| `test-maps.sh`, `test-nav-probe.sh` | 통과 |
| `CombinationTest`, `FrameIdentityTest`, `test-navigation.py`, `test-live.py` | 통과 |
| GLB 재변환 및 `cmp` | 기본 1,684면과 이동 중 695면 파일이 각각 저장소의 TM3와 바이트 단위로 일치 |
| APK와 설치 ZIP | 기존 키로 서명. Android APK 인증서 SHA-256이 2.6.0·2.7.0과 일치. HMG-API 작성자 서명도 기존 2.7.0과 일치 |
| USB ZIP 구조 | 최상위의 `NEMESIS.data`, `packages/`와 내부에 포함된 서명된 모드 ZIP 확인 |
| `test-install.sh` | 공식 HMG-API 1.1.0-rc.10 SDK에서 새 설치, 2.7.0 → 2.8.0 업데이트, 제거 통과 |
| Android 4.4.2 에뮬레이터 | 1024×600에서 업데이트 후 새 자차 모델과 미니멀 화면 표시 확인 |

모델 재현 환경은 numpy 2.3.5, trimesh 5.2.2, embreex 4.4.0.post1, vtk 9.3.1, matplotlib 3.10.8입니다. 화면을 돌릴 때 모델 전환과 실제 주행 중 끊김은 실차에서 확인할 항목입니다.

릴리스 커밋 `efe64d8a6225604bc6428cc7642167b045b38438`
