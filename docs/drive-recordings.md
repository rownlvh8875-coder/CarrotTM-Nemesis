# 주행 기록

네메시스가 콤마에서 받은 데이터를 문제 발생 시점의 수신 간격과 함께 보존합니다. 주행 기록은 기본으로 꺼져 있습니다. 원본에는 GPS 좌표, 도로명, 목적지와 경로가 들어갈 수 있으며 기록 위치는 헤드유닛의 앱 전용 저장소입니다.

## 1분 기록량을 재현하는 방법

다음 수치는 **합성 주행 패킷을 로컬 WebSocket으로 60초간 송수신해 수신 쪽에서 센 값**입니다. 사용하는 콤마의 도로 모델, 주변 차량 수, 내비 서비스 지원 상태와 발행 주기에 따라 차량의 수치는 달라집니다.

| 입력 | 60초간 수신 |
|---|---:|
| WebSocket 바이너리 메시지 | 4,020개 |
| 메시지 안의 서비스 프레임 | 6,870개 |
| WebSocket 페이로드 합계 | 3,056,610바이트 |
| 초당 페이로드 | 50,943.5바이트 |
| 같은 메시지 4,020개를 단일 TMR1 세그먼트에 저장 | 3,092,825바이트 (초당 51,547.08바이트) |

이 시험은 `carState` 3,750개, `modelV2` 1,200개, `radarState` 1,200개, `carrotMan` 600개, `carrotNavi` 120개를 보냅니다. 페이로드 합계에는 compact 배치 헤더가 포함됩니다. 저장량에는 메시지마다 9바이트와 세그먼트 헤더 35바이트가 더해집니다. 수신 원본과 기록에서 다시 읽은 4,020개 메시지의 시각·출처·바이트가 모두 일치했습니다. 이 측정은 TCP/WebSocket 전송 헤더, GRT 상태 파일과 성능 표본을 제외합니다.

Python 3.10 이상과 `websockets` 13 이상에서 다음과 같이 재현합니다. 첫 명령으로 받는 송신기는 사용자 브랜치의 고정 커밋이며, 스크립트가 SHA-256을 확인한 뒤 사용합니다. [송신 스키마](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py)

```bash
fixture_dir=$(mktemp -d)
curl -fsSL "$(python3 recording-tests/compact_drive.py --encoder-url)" -o "$fixture_dir/compact_state.py"
python3 recording-tests/compact_drive.py --encoder "$fixture_dir/compact_state.py" --measure
```

## 파일 형식 TMR1

모든 정수는 리틀 엔디언입니다. 하나의 파일은 같은 시간 기준을 쓰는 순차 세그먼트입니다.

| 헤더 필드 | 형식 |
|---|---|
| 매직, 형식 버전, 전체 헤더 길이 | ASCII `TMR1`, u16, u16 |
| 시작 시각 | Unix 시각(ms) i64, 단조 시각(ms) i64 |
| 검증된 송신 스키마 길이 | carState 67바이트 u16, 레이더 구조체 63바이트 u16 |
| 앱 버전 | UTF-8 바이트 길이 u16, 이어서 문자열 |

각 레코드는 세그먼트 시작 후 경과 시간(ms) u32, 출처 u8, 페이로드 길이 u32, 페이로드 순서입니다. 출처 1은 주 WebSocket, 2는 선택 내비 WebSocket, 3은 성능 표본, 4와 5는 각각 주 연결과 내비 연결의 초기화입니다. 6과 7은 기본·대체 GRT 상태 파일, 8은 GRT 상태 초기화입니다. 원본 WebSocket 메시지는 배치 경계까지 그대로 보존합니다.
