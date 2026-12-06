# 휴대폰판 차로 추정

정상 주행 중 설정의 FPS 아래와 디버그 화면에 `추정 차로 2/4 · 신뢰도 86%`처럼 표시합니다. `current_lane`은 왼쪽부터 세는 1 기반 번호, `total_lanes`는 현재 방향의 차로 수, `confidence`는 0~1 사이의 관측 신뢰도입니다. 근거가 부족한 값은 `null`로 반환합니다.

## 사용하는 관측

- `modelV2.laneLines[1,2]`로 내 차로의 폭과 중심을 재고 양쪽 `roadEdges`까지의 거리를 계산합니다. 바깥쪽 차선과 같은 방향으로 이동 중인 `radarState` 표적은 옆 차로의 근거를 보탭니다. 정지물이나 반대 방향 표적은 차로 수에 더하지 않습니다.
- 차로 정보가 가까이 있고 안내가 활성일 때 내비 차로 수를 보조로 씁니다. 현재 CarrotPilot 송신 코드의 `carrotMan`에는 차로 그룹 필드가 없어 `carrotNavi.laneCurrent`와 `laneAhead`의 40 m 이내 안내를 사용합니다. 호환 송신기나 녹화가 `carrotMan.laneCurrent`를 명시적으로 제공하면 보조 입력으로 읽습니다. 추천 차로 표시는 현재 차로의 근거에서 제외합니다. [콤마 송신 스키마](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py)
- 양쪽 도로 경계 거리의 EMA를 적용하고 새 차로 수와 번호가 연속 15개 모델 프레임에서 관측되면 추정을 바꿉니다. `lateralPlan`에서 차선변경 완료를 받으면 측정한 차로 폭만큼 경계 거리를 옮깁니다. 취소되거나 오래된 이벤트는 반영하지 않습니다. GV80 전용 CAN은 입력에 사용하지 않습니다.

## 정밀차선과 함께 쓰기

정밀차선 실험이 켜져 있으면 맞춤에 성공한 도로의 A2 `LaneNo`와 왼쪽 B2 경계를 사용합니다. 한 방향 도로의 왼쪽 바깥 황색 중앙선은 1차로에, 왼쪽에 A2 1차로가 확인된 청색 전용차로 경계는 2차로에 대응합니다. 지도와 카메라에서 얻은 강한 근거가 충돌하면 차로 표시의 신뢰도를 낮춥니다.

복수 후보 판정(`8`)을 좁힐 때는 지도 보정 이전의 추정을 사용합니다. 15개 프레임에서 추정이 유지되고 신뢰도가 80% 이상이어야 합니다. 후보가 모두 같은 방향 도로에 연결되고 차로 수와 번호가 한 후보에만 맞을 때 기존 형상 기준을 충족한 도색을 그립니다. 청색선 보정은 합성 테스트로 확인했습니다. 내장 판교JC–조남JC 자료에는 해당 청색선이 없습니다. [정밀차선 설정과 자료 출처](../../docs/phone-hd-lanes.md)

## 검증과 출처

설정의 `안정 추정`은 화면에 반영한 모델 프레임 중 15프레임 유지와 신뢰도 80% 조건을 만족한 횟수입니다. 정밀차선을 켜면 실험 설정 아래에 맞춤, 추정으로 해결한 복수 후보, 남은 복수 후보, 형상 불일치, 입력 대기 횟수가 표시됩니다. 같은 모델 프레임을 다시 그려도 한 번만 셉니다. 수치는 현재 데이터 소스 세션의 집계이며, 위치 좌표를 포함하지 않습니다.

실차에서는 판교JC–조남JC 주행을 마친 뒤 정차 상태에서 차로 추정과 정밀차선 횟수를 확인합니다. 같은 방향 평행 차로에서는 `추정으로 해결`, 교차로 또는 높이가 다른 도로가 겹치는 구간에서는 `복수 후보`와 화면의 도색 위치를 대조합니다.

```sh
node --test phone-vision3d/tests/lane-estimator.test.mjs phone-vision3d/tests/hd-lanes.test.mjs
```

KINGBEAKSUU/openpilot의 `noa` 브랜치 `f8a4395`에서 경계 거리 EMA, 15프레임 확인, 차선변경 완료 후 시프트를 가져왔습니다. 4차로 가운데에서 옆 차로로 이동하는 상황, 트럭에 가려진 도로 경계, 커브와 반대 방향 표적, 관측 소실을 원본 테스트에 맞춰 검증합니다. Copyright (c) 2018, Comma.ai, Inc. [원본 추정기](https://github.com/KINGBEAKSUU/openpilot/blob/f8a4395bdf993f84fa0aab591504d2f60eb41432/openpilot/selfdrive/controls/lib/gv80_noa/lane_estimator.py) · [원본 테스트](https://github.com/KINGBEAKSUU/openpilot/blob/f8a4395bdf993f84fa0aab591504d2f60eb41432/openpilot/selfdrive/controls/tests/test_gv80_noa_system.py) · [MIT 라이선스 전문](../www/assets/licenses/openpilot-gv80-noa-MIT.txt)
