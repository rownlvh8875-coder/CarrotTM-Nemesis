# Android 4.4 장시간 합성 주행 시험

전체 화면에서 콤마 compact WebSocket 두 개를 실제로 연결하고 주행 기록, 주행 중 자동 지도, 차선 점선·시선 유도봉·차체 거동·노면 흐름을 함께 켠다. APK의 네트워크·지도 파서·화면 그리기·기록기를 그대로 사용한다. 호스트의 타일 공급기가 휴대폰 핫스팟 지도 공유 규약으로 합성 자료를 전송한다. 좌표·주변 차량·건물·나무는 시험용으로 생성한다.

## 재현

Android 4.4.2(API 19) 전용 에뮬레이터 한 대, root ADB, Android SDK, Python 3.10 이상, `websockets` 13 이상이 필요하다. 에뮬레이터에 전체 화면 앱의 시험 데이터를 새로 만들 공간을 확보한다. 스크립트는 지정한 에뮬레이터에서 해당 패키지의 기존 데이터를 지우고 화면 꺼짐과 시각을 시험 설정으로 바꾼다. 연결에는 에뮬레이터의 `10.0.2.2` 호스트 별칭과 로컬 포트 18476(WebSocket), 8765(휴대폰 지도 규약)를 쓴다. 표준 KitKat ARM 에뮬레이터의 가상 Ethernet은 `10.0.2.15/24`이며 앱이 같은 링크의 휴대폰 주소를 확인할 수 있다.

저장소 루트에서 서명 APK와 일치하는 소스 SHA를 넣어 실행한다. 출력은 새 디렉터리여야 한다. 2시간 동안 호스트에 누적 기록 사본을 남기므로 1 GiB 이상의 여유를 둔다.

```bash
export ANDROID_SDK_ROOT=/path/to/sdk
python3 -m pip install 'websockets>=13'
curl -fL "$(python3 recording-tests/compact_drive.py --encoder-url)" -o /tmp/compact-soak-encoder.py
python3 performance-tests/soak-driving.py \
  --serial emulator-5582 --apk /path/to/TmRoadView.apk \
  --source SIGNED_APK_SOURCE_SHA --encoder /tmp/compact-soak-encoder.py \
  --out /tmp/carrot-2h
python3 performance-tests/soak-report.py /tmp/carrot-2h > /tmp/carrot-2h-summary.json
```

송신기는 고정된 compact 인코더의 SHA-256을 검사한다. 첫 30초 동안 렌더러와 수신기를 예열한 뒤 호스트 단조 시계로 7,200초를 잰다. `--seconds 60 --interval 30`은 연결·기록·분석기 확인용 단축 실행이다.

## 입력과 측정

- 차속은 두 주기의 사인파를 합성해 73~119 km/h 범위에서 변화시킨다. 그 속도를 적분해 770 m 반경 곡선과 직선을 연결한 경로의 GPS, 내비 위치 및 진행각을 만든다. 먼저 직선 4.5 km인 타원을 한 바퀴 돌고, 이어 직선 63 km인 타원을 돈다. 첫 경로를 일부 다시 지나면서 최근 3개 메모리 구역 밖의 타일을 디스크에서 다시 읽을 수 있다. 긴 경로는 디스크 상한 256구역을 넘는다.
- 실제 앱이 요청한 타일 키마다 서로 다른 밀도의 합성 건물·나무와 일부 숲 도형을 생성한다. 최초 앱 데이터에서 지도 캐시는 비어 있다. 온전한 타일 파일 수·바이트, 요청 시각·키와 재요청, 이전 타일의 삭제 여부를 기록한다. 이미 존재하던 타일의 수정 시간이 요청 없이 바뀐 경우 앱이 디스크에서 다시 읽은 증거로 집계한다. 10분 점검 사이의 중복 방문은 일부 빠질 수 있다.
- 0분과 매 10분에 `dumpsys meminfo`의 Dalvik/Native Heap **Alloc**과 전체 PSS를 KiB 단위로 읽는다. 호스트가 `dalvikvm` 로그를 연속 수신하며 같은 앱 PID가 낸 실제 `GC_*` 완료 줄을 센다. GC 직후 사용량은 같은 줄의 정리 후 KiB 값을 구간별 중앙값으로 요약한다.
- FPS는 전체화면 성능 표본(2.12.1부터 출처 11, 과거 전체화면 전용 시험에서는 3)의 활성 draw 간격 개수를 실제 간격 합계로 나눈 값이다. 0분에는 직전 활성 창 한 개, 이후에는 지난 10분의 활성 창 전체를 합친다. TMR source 10이 있는 빌드에서는 화면 크기, Java·네이티브 힙 및 캐시 내역을 원래 1분 시각과 함께 저장한다.
- 기기의 순환 기록은 앱의 기본 30분·200 MiB 제한을 유지한다. 호스트는 10분마다 닫힌 세그먼트를 복사하고 마지막에 활성 파일까지 읽는다. 전체 파일 번호 연속성, 두 입력 스트림의 메시지 수와 순서별 SHA-256을 확인한다.
- `samples.json`, `mem-*.txt`, `events.log`, `tile-requests.jsonl`, `tiles-*.json`, `sent-*.sha256bin`, `archive/segment-*.tmr`이 근거 자료다. `run.json`의 `complete`는 마지막 파일까지 복사한 뒤 기록한다. Android 4.4 Dalvik·ARM 에뮬레이션의 결과로, Gen5W 실차의 RAM 압박·GPU·열·USB 통신 조건은 별도 확인이 필요하다.
