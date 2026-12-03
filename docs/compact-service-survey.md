# 콤마 추가 서비스 수신 조사

정차 후 **설정 → 내비 수신 기록 → 현재 실차 수신**에서 연결 이후 서비스별로 받은 유효 레코드 수와 마지막 수신 후 경과 시간을 확인합니다. `미수신`은 이번 연결에서 해당 형식의 레코드를 한 건도 확인하지 못했다는 뜻입니다. 한 번이라도 받은 서비스가 아래 지연 기준에 도달하면 마지막 수신 시점과 건수만 표시합니다. 연결이 초기화되면 건수도 초기화됩니다.

| 서비스 | 송신기가 설정한 최소 전송 간격 | 앱의 수신 지연 기준 | 최근 표본에서 확인할 값 |
|---|---:|---:|---|
| selfdriveState | 200ms | 1초 | `enabled` 작동 여부(0/1), `alertStatus` 경고 등급 |
| gpsLocationExternal | 500ms | 2초 | `hasFix` 위치 확정 여부(0/1), `hAcc` 수평 정확도(m). 위치 미확정 또는 음수 정확도는 — |
| longitudinalPlan | 50ms | 1초 | `source` 계획 출처, `a0` 계획 가속도의 첫 표본(m/s²). 빈 배열이면 가속도 생략 |
| livePose | 50ms | 1초 | 자세 서비스의 유효 레코드 수신 여부 |

지연 기준은 헤드유닛이 기록한 수신 시간에 적용합니다. 재생 시에는 기록된 수신 시간을 사용합니다. `enabled=0`과 `hasFix=0`도 정상 수신에 포함됩니다. 송신기의 병합·스로틀과 실제 발행 조건에 따라 관찰 건수가 달라집니다. `livePose`의 수신은 자세 측정값이나 각 센서의 품질을 보증하지 않습니다. 네 서비스는 진단용으로 읽으며 기존 도로 모델의 유효 시간은 모델 레코드의 수신으로만 갱신됩니다. [송신 간격](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L438-L472) · [요청 서비스 등록](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/transports/raw_ws.py#L88-L99) · [해당 서비스의 실제 구독과 수신](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/transports/raw_ws.py#L269-L312)

주행을 보존하고 **위치 제거**로 내보내면 PC에서 좌표나 경고 문구를 열지 않고 확인할 수 있습니다. CSV 마지막 일곱 열은 `selfdrive_enabled`, `gps_has_fix`, `gps_horizontal_accuracy_m`, `plan_accel_mps2`, `plan_source`, `live_pose_received`, `selfdrive_alert_status` 순서입니다. 각 행은 해당 기록 시점에서 최근 표본의 값을 보여 줍니다. **빈 칸**은 미수신·지연 또는 해당 값 부재입니다. `live_pose_received=1`은 최근 자세 레코드를 받았다는 뜻입니다. [보존·위치 제거·CSV 재생 방법](drive-recordings.md)

## 송신 형식

`recording-first-publication`의 커밋 `dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056`에서 확인한 형식입니다. `compact_state.py`의 SHA-256은 `5dcbe5c732e5d273042a499e1885c2e4eed28d059dafac671a4ce32d50c1b38e`입니다. 같은 커밋의 네이티브 인코더에서도 네 서비스의 필드 순서와 길이가 일치합니다. 차량에 설치된 버전과 실제 발행 서비스는 차량별로 확인해야 합니다. [파이썬 스키마 6·7·8](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L274-L313) · [파이썬 스키마 20](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L424-L433) · [네이티브 구현 6·7·8](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state_native.cc#L673-L710) · [네이티브 구현 20](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state_native.cc#L237-L266)

모든 수치는 리틀엔디언입니다. 단일 프레임의 헤더는 ASCII `CVS1` 4바이트, 서비스 번호 u8, 예약값 0 u8, 시퀀스 u16입니다. 배치는 ASCII `CVB1`, 레코드 수 u16, 이어서 각 레코드의 전체 길이 u32와 해당 바이트입니다. 아래 오프셋은 8바이트 CVS1 헤더 직후부터 셉니다. bool은 u8 0/1입니다. 앱은 유한한 실수, 정의된 열거값과 필드 끝을 검사한 뒤 한 건을 반영합니다. 알 수 없는 꼬리나 잘린 페이로드를 받은 서비스는 이전 수신 시점을 유지합니다. [기본 자료형·목록 직렬화](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L539-L597) · [프레임·배치 헤더](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L642-L657)

주행 기록 재생과 위치 제거 내보내기는 중첩된 CVB1 배치를 같은 순서로 읽습니다. 한 메시지에서 최대 4단계, 개별 레코드 합계 256개까지 허용합니다. 배치의 길이·개수가 깨지면 메시지 전체를 건너뛰고, 경계가 온전한 배치 안에서 잘린 서비스 레코드는 그 항목만 건너뜁니다. 추가 서비스만 계속 들어오는 경우에도 기존 주행 데이터의 연결 재시도 기준은 유지됩니다.

### 6 · selfdriveState

| 오프셋 | 필드 | 형식 또는 값 |
|---:|---|---|
| 0 | enabled | bool |
| 1 | personality | u8. 0 aggressive, 1 standard, 2 relaxed, 3 moreRelaxed |
| 2 | alertStatus | u8. 0 normal, 1 userPrompt, 2 critical |
| 3 | alertSize | u8. 0 none, 1 small, 2 mid, 3 full |
| 4부터 차례로 | alertType, alertText1, alertText2 | 각각 바이트 수 u16 + 그 길이의 UTF-8 바이트 |

페이로드는 10바이트와 세 문자열의 실제 바이트 수 합계입니다. 각 문자열은 최대 65,535바이트입니다. 앱은 문자열을 생성하지 않고 길이만큼 건너뜁니다.

### 7 · gpsLocationExternal

| 오프셋 | 필드 | 형식 |
|---:|---|---|
| 0, 8 | latitude, longitude | 각각 f64 |
| 16, 20, 24, 28 | speed, bearingDeg, bearingAccuracyDeg, speedAccuracy | 각각 f32 |
| 32 | hasFix | bool |
| 33 | altitude | f64 |
| 41, 45 | horizontalAccuracy, verticalAccuracy | 각각 f32 |
| 49 | unixTimestampMillis | f64 |

페이로드는 57바이트(헤더 포함 65바이트)입니다. 위치 조사에는 `hasFix`와 `horizontalAccuracy`를 사용합니다.

### 8 · longitudinalPlan

처음부터 `accels`, `speeds`, `jerks` 순서입니다. 각각 표본 수 u16이 0이면 빈 배열이고, 1이면 f32 한 개가 뒤따릅니다. 송신기는 각 원본 배열에서 첫 값만 보냅니다. 세 배열 직후를 T라고 하면 나머지 필드 순서는 다음과 같습니다.

| 오프셋 | 필드 | 형식 또는 값 |
|---:|---|---|
| T, T+4 | tFollow, desiredDistance | 각각 f32 |
| T+8, T+12, T+16 | myDrivingMode, xState, trafficState | 각각 i32 |
| T+20 | longitudinalPlanSource | u8. 0 cruise, 1 lead0, 2 lead1, 3 lead2, 4 e2e |
| T+21 | cruiseTarget | f32 |

페이로드는 값이 있는 배열 수에 따라 31, 35, 39, 43바이트입니다. `cruiseTarget`까지 있어야 해당 커밋의 레코드로 인식합니다. 계획 가속도는 플래너가 산출한 표본입니다. 실제 제동등 신호는 기존 `carState.brakeLights`에서 읽습니다.

### 20 · livePose

| 오프셋 | 필드 | 형식 |
|---:|---|---|
| 0, 25, 50, 75 | orientationNED, velocityDevice, accelerationDevice, angularVelocityDevice | 각각 XYZMeasurement 25바이트 |
| 100, 101, 102 | inputsOK, posenetOK, sensorsOK | 각각 bool |
| 103 | timestamp | u64 |

각 XYZMeasurement 안에서 오프셋 0, 4, 8, 12, 16, 20에 `x, y, z, xStd, yStd, zStd`가 f32로 들어가고, 오프셋 24에 `valid` bool이 들어갑니다. 패딩은 없습니다. 페이로드는 111바이트(헤더 포함 119바이트)입니다. [XYZMeasurement 정의](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L42-L51)

### 터널 시험판에서의 회전속도 사용

rc.8은 이미 확인한 OSM 터널 안에서 위치·방향이 끊겼을 때만 `livePose`를 장면 방향 보정에 사용합니다. 기기 축은 전방·오른쪽·아래이며, 수평면 기준 시계방향 회전속도(rad/s)는 `(ωy × sin(roll) + ωz × cos(roll)) / cos(pitch)`입니다. 위치는 신선한 `carState.vEgo`와 지도 중심선으로 계산합니다.

자세와 각속도 측정이 모두 유효하고 세 상태 플래그가 켜져 있어야 합니다. 수신한 지 250ms 미만, 롤과 피치 각각 ±0.6rad 이내, 사용한 두 자세와 두 각속도 표준편차 각각 0~0.12일 때만 회전속도를 전달합니다. 속도는 마지막 수신 후 1초 미만까지 씁니다. [기준 좌표계와 단위](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/common/transformations/README.md) · [자세 필드 생산 코드](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/locationd/locationd.py#L219-L249)

## 재현 시험

저장소 루트에서 `./survey-tests/test-survey.sh`를 실행합니다. JDK만 사용합니다. 고정 커밋의 `encode_carrot_state_frame`에 합성 자료를 넣어 만든 바이트를 그대로 읽습니다. 빈 문자열과 다중 바이트 문자열, 빈 배열과 첫 표본, 위치 확정·미확정, 자세 측정 구조체를 포함합니다. 단일 레코드·혼합 배치·기록 재생, 모든 위치에서 자른 페이로드, 미지원 값·추가 바이트, 서비스별 시간 만료와 기존 도로 프레임 만료를 검사합니다. [합성 송신 표본](../survey-tests/encoder-fixtures.txt) · [JDK 시험](../survey-tests/CompactSurveyTest.java)
