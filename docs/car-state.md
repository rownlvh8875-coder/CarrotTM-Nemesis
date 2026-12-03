# 콤마 carState 레코드

2021 더 뉴 싼타페 TM용으로 지정한 `recording-first-publication` 브랜치의 커밋 `dee6cc5`에서 확인한 순서입니다. 실차 콤마의 설치 커밋은 기기에서 별도로 확인해야 합니다. [compact_state.py 송신 스키마](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L179-L218)

서비스 번호는 1입니다. CVS1 레코드는 헤더 8바이트와 페이로드 67바이트로 총 75바이트입니다. 표의 오프셋은 페이로드 시작이 0이고, 숫자는 리틀엔디언입니다. bool은 1바이트이며 0과 1을 사용합니다. CVB1에 묶인 경우에도 개별 CVS1 레코드의 길이로 검사합니다.

| 오프셋 | 필드 | 형식 |
|---:|---|---|
| 0, 4, 8 | vEgo, aEgo, vEgoCluster | 각각 f32 |
| 12, 16 | vCruiseCluster, steeringAngleDeg | 각각 f32 |
| 20 | brakeHoldActive | bool |
| 21, 23, 25 | softHoldActive, carrotCruise, gearStep | 각각 i16 |
| 27 | useLaneLineSpeed | f32 |
| 31 | brakeLights | bool |
| 32, 33 | leftBlindspot, rightBlindspot | 각각 bool |
| 34, 36 | leftLaneLine, rightLaneLine | 각각 i16 |
| 38 | gearShifter | enum, u8 |
| 39, 40 | leftBlinker, rightBlinker | 각각 bool |
| 41, 45 | fuelGauge, ureaGauge | 각각 f32 |
| 49, 53, 57, 61 | tpms.fl, fr, rl, rr | 각각 f32 |
| 65, 66 | evModeValid, evModeActive | 각각 bool |

1초 미만의 검증된 레코드만 등화·후측방 표시에 사용합니다. 길이가 달라지거나 표시용 bool 다섯 개 중 하나라도 0·1 범위를 벗어나면 이전 표시를 즉시 끕니다. 기존 속도·가속도 처리는 계속합니다. 차선 필드와 기어는 위 목록에서 위치만 확인했습니다.

`설정 → 내비 수신 기록 → 현재`에서 송신 필드 수신 여부와 다섯 신호의 켜짐·꺼짐을 확인할 수 있습니다. 센서 장착 여부는 이 패킷만으로 판별할 수 없습니다. 테스트 데이터는 지정 커밋의 `encode_carrot_state_frame`으로 생성했습니다.
