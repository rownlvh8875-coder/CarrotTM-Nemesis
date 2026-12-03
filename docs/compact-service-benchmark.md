# 추가 compact 서비스의 수신량과 전체 화면 FPS

Android 4.4.2(API 19) ARMv7 에뮬레이터 한 대에서 rc.5와 rc.6에 같은 60초 합성 주행을 연결했다. 두 앱 모두 전체 화면 `OrbitActivity`에서 실제 WebSocket을 열고 기기 내부 TMR 순환 기록을 켰다. 각 회차는 앱 데이터를 비운 상태에서 시작했다. 화면은 1024×600, 160 dpi, 메모리는 512 MiB, Dalvik 힙은 96 MiB이며 GPU 가속은 껐다. 주행 중 지도 자동 다운로드는 꺼 두었다. 호스트는 Linux x86-64와 AMD EPYC 9V74, 에뮬레이터는 Android SDK tools 25.2.5의 classic QEMU였다.

## 입력과 기록 검증

송신기는 `recording-first-publication`의 `dee6cc5`에 고정했다. 두 버전에 33점 도로 모델, 변화하는 속도·주변 차량·안내를 넣었다. rc.6의 추가 입력은 시험 알림, GPS 고정 및 정확도, 종방향 계획의 첫 샘플과 차체 자세 측정값이다. 아래 건수는 매 회차 앱이 실제 기록한 서비스 프레임 수다. 바이트는 8바이트 CVS1 헤더를 포함한 서비스 프레임 합이다.

| 서비스 | 주기(ms) | rc.5 건수 | rc.6 건수 | rc.6 바이트 |
|---|---:|---:|---:|---:|
| carState | 16 | 3,750 | 3,750 | 281,250 |
| modelV2 | 50 | 1,200 | 1,200 | 1,995,600 |
| radarState | 50 | 1,200 | 1,200 | 583,800 |
| carrotMan | 100 | 600 | 600 | 78,600 |
| carrotNavi (별도 WebSocket) | 500 | 120 | 120 | 65,760 |
| selfdriveState | 200 | 0 | 300 | 6,060 |
| gpsLocationExternal | 500 | 0 | 120 | 7,800 |
| longitudinalPlan | 50 | 0 | 1,200 | 61,200 |
| livePose | 50 | 0 | 1,200 | 142,800 |

각 버전에서 주 연결 3,900건, 내비 연결 120건을 받았다. 추가 2,820개 프레임은 기존 주 연결의 배치에 들어갔다. 원본 수신량은 60초당 **3,056,610 → 3,285,750바이트**, **50,943.5 → 54,762.5 B/s**였다. 증가분은 229,140바이트(+7.50%)로, 추가 CVS1 프레임 217,860바이트와 프레임 길이 필드 11,280바이트다. 두 빌드 모두 동일하게 WebSocket 바이너리 메시지 페이로드(CVB1 헤더 포함)를 집계했다. TCP·WebSocket 헤더, TMR 헤더 및 성능 레코드는 집계에서 제외했다.

회차마다 TMR의 출처 1·2에서 메시지 전체를 읽어 송신기의 같은 순번 메시지와 바이트 단위로 대조했다. 공통 서비스 다섯 개도 각각 CVS1 바이트를 순서대로 이어 SHA-256을 계산해 버전 간 동일성을 확인했다.

## 전체 화면 측정

앱의 기존 렌더링 진단값(출처 3)을 사용했다. 첫 패킷 수신 11초 뒤부터 마지막 패킷 1초 전까지 끝난 측정 구간 중 연속 프레임 간격이 있는 구간을 썼다. 활성 FPS는 모든 연속 간격의 개수를 총 간격(각 구간의 평균 간격 µs × 간격 수, 초 단위로 변환)으로 나눈 값이다. 아래 표의 수신 간격은 첫 패킷에서 마지막 패킷까지 앱의 단조 시계 경과 시간이다.

| 빌드 · 회차 | 활성 FPS | 연속 간격 수 | 측정 구간 수 | 수신 간격(초) | 실측 수신 B/s | 종료 직후 PSS(KiB) |
|---|---:|---:|---:|---:|---:|---:|
| rc.5 · 1 | 6.32 | 307 | 45 | 59.981 | 50,959.6 | 14,041 |
| rc.5 · 2 | 7.41 | 357 | 45 | 59.983 | 50,957.9 | 14,088 |
| rc.5 · 3 | 6.25 | 300 | 43 | 59.984 | 50,957.1 | 14,964 |
| rc.6 · 1 | 7.02 | 330 | 44 | 59.982 | 54,778.9 | 15,249 |
| rc.6 · 2 | 7.02 | 335 | 44 | 59.995 | 54,767.1 | 14,196 |
| rc.6 · 3 | 7.13 | 338 | 44 | 59.984 | 54,777.1 | 15,045 |

회차별 활성 FPS의 중앙값은 **6.32 → 7.02 FPS**(+0.70 FPS, +11.1%)였다. 범위는 rc.5 6.25~7.41, rc.6 7.02~7.13 FPS였다. 표본은 빌드당 세 회이며 호스트 부하와 소프트웨어 에뮬레이션의 영향을 받는다. 헤드유닛의 FPS 변화는 같은 입력으로 차량에서 측정해야 확인할 수 있다. PSS는 스트림을 닫은 뒤 앱 프로세스를 종료하기 전의 단일 표본이다.

측정 APK의 SHA-256은 rc.5 `2316771503d1daa6ff9e6b69644472156d0bfb43666e70b3d35d605f6f68c948`, rc.6 `b13dc4f3ac5e56c7af7c78790880bf334e2a9fc8cfe160f15eee0cb9625e37bc`이다. rc.5 1회차 뒤에 개발 중간본으로 두 번 예비 측정했고, 이어 rc.5 2·3회차와 최종 rc.6 세 회차를 실행했다. 표에는 최종 두 APK의 측정만 포함했다.

## 재현

Python 3.10 이상, `websockets` 13 이상, 루트 ADB가 열리는 시험용 API 19 AVD를 사용한다. 스크립트는 지정한 에뮬레이터에서 해당 앱의 데이터를 매 회차 지운다. 일반 출시 APK를 설치하고 수동 연결 및 기록 설정을 넣은 뒤 기본 런처 액티비티로 실행한다. 출력 폴더의 `ring/`에는 합성 TMR, `result.json`에는 프레임 해시와 각 구간 FPS가 들어 있다.

```bash
fixture_dir=$(mktemp -d)
curl -fsSL "$(python3 recording-tests/compact_drive.py --encoder-url)" -o "$fixture_dir/compact_state.py"
export ANDROID_SDK_ROOT=/path/to/android-sdk ANDROID_SERIAL=emulator-5554
performance-tests/emulator-survey-trial.sh /path/to/rc5.apk "$fixture_dir/compact_state.py" "$fixture_dir/a1"
performance-tests/emulator-survey-trial.sh /path/to/rc6.apk "$fixture_dir/compact_state.py" "$fixture_dir/b1" --candidate
```

[고정한 송신 스키마](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py) · [활성 FPS와 렌더링 진단 형식](render-performance.md)
