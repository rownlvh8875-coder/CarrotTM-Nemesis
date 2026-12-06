# 콤마 경로를 휴대폰에 그리기

확인한 송신 코드는 차에 설치된 것으로 안내받은 `recording-first-publication`의 `dee6cc5`입니다. 설치된 커밋과 실차에서 비어 있지 않은 `naviPaths`의 수신 빈도는 아직 확인할 수 없었습니다. 앱에 포함된 `map-demo.ndjson` 등은 합성 녹화입니다. **최근 2분 저장**은 위치를 제거하면서 `naviPaths`를 비웁니다. 차량에서 이 필드를 확인할 때는 **설정 → 데이터 소스 → 녹화 시작**으로 개인 검증용 파일을 만듭니다.

| 항목 | 송신 코드에서 확인한 값 |
| --- | --- |
| compact 서비스 | `carrotMan` 5의 UTF-8 text, 권장 전송 간격 0.1초 |
| 좌표계 | 선택된 경로에 스냅한 위치가 원점. 차의 방위각 기준으로 전방 +x, 오른쪽 +y, 단위 m |
| 형식 | `x,y,d;x,y,d;…`에서 `d`는 원점부터의 경로 누적거리. 각 값은 소수 둘째 자리까지 기록 |
| 범위 | 경로에서 약 300m를 잘라 10m 간격으로 재표본화. 300m 경로는 보통 30~31점이고 종점 가까이에서는 줄어듦 |
| 빈 값 | 오프로드 또는 선택 가능한 경로가 없는 경우 등에는 좌표 목록을 비움 |

[경로 재표본화와 좌표 변환](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_man.py#L205-L283) · [경로 선택과 생성](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_man.py#L487-L536) · [텍스트 생성](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_serv.py#L1644-L1649) · [compact 간격](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/realtime/compact_state.py#L442-L470)

휴대폰은 서비스 21의 유효한 경로를 우선 사용하고, 비어 있으면 서비스 5의 상대 좌표를 씁니다. 신호가 1.5초 이상 끊기거나 경로가 취소·이탈하면 중계 경로를 숨깁니다. 좌우 부호를 앱 좌표로 변환하고 시작점과 구간 길이를 검사합니다. 순정 내비의 안내 종류와 콤마에 전달된 경로의 출처는 차량의 내비 구성에 따라 달라질 수 있습니다.

좌우 변환용 단위 테스트는 공개 송신 함수에 합성 위경도를 넣어 만든 오른쪽 90도 예시와 그 대칭 값을 사용합니다. 실차에서는 지도 경로가 실제 회전과 일치하는지, 안내 취소 직후 사라지는지 확인할 수 있습니다.

설정의 FPS 아래와 **디버그 정보**에서 콤마 중계 경로 진단을 확인할 수 있습니다. 정상은 형식 검사를 통과한 패킷 수, 빈 값은 경로 없이 받은 패킷 수, 형식 불일치는 좌표 검사에서 제외된 패킷 수입니다. 만료는 유효한 패킷 이후 1.5초 이상 수신이 멈춘 횟수로, 같은 단절은 한 번만 셉니다. 카운터는 새 데이터 소스를 시작하면 초기화됩니다.

## 음성 안내

Android 앱 설정의 **내비 음성 안내**를 켜면 설치된 한국어 오프라인 음성을 사용합니다. 기본값은 꺼짐이며 같은 화면에서 앱 음량을 조절합니다. 실제 연결과 전진 상태에서만 안내합니다. 회전은 500m·150m·20m 안쪽에서 한 번씩 안내하며, 이미 가까운 거리에서 안내가 시작되면 현재 거리에 가까운 문구를 읽습니다. 조건이 겹치면 150m 이내 회전, 단속, 500m 회전 예고, 과속 순으로 읽습니다. 다른 문장을 읽는 중에는 다음 안내를 판단할 때 최신 데이터로 조건을 다시 확인합니다.

음성을 읽기 직전에 Android에 오디오 포커스를 요청하여 음악 앱의 볼륨이 잠시 줄도록 합니다. 안내가 끝나거나 중단되면 포커스를 반납합니다. 실제 볼륨 변화는 Android와 음악 앱의 설정을 따릅니다. [Android 오디오 포커스 안내](https://developer.android.com/media/optimize/audio-focus)

속도 안내는 네메시스판의 1~300m 기준과 구간단속의 명시적 활성 상태를 사용합니다. 서비스 21의 제한속도, 단속 제한, 구간 제한을 사용하며, 서비스 5의 `xSpdLimit`은 법정 제한이 아닌 제어 목표이므로 과속 판정에 사용하지 않습니다. 음성 엔진의 실제 한국어 재생과 티맵 동시 사용 중 음량은 갤럭시에서 확인이 필요합니다. [CarrotPilot의 제어 목표 계산](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_serv.py#L943-L966)

## 작은 창과 통합 확인

안드로이드 앱의 설정에서 **다른 앱 위에 3D 보기 → 작은 창으로 전환**을 누르면 주행 장면을 16:9 작은 창으로 띄웁니다. 기기가 화면 속 화면을 지원하는 경우에만 버튼이 나타납니다. 작은 창에서는 기본으로 주행 장면만 표시합니다. 음악 앱 위에서도 음성을 들으려면 설정에서 **내비 음성 안내**와 **작은 창에서도 음성 안내**를 함께 켭니다. Android 15 이상에서는 작은 창을 닫거나 확대하기 전까지 음성 안내 서비스가 활성 앱으로 표시될 수 있습니다.

저장소에서 `node --test phone-vision3d/tests/*.test.mjs`를 실행합니다. Playwright와 Chromium을 사용할 수 있으면 `CHROMIUM=/usr/bin/chromium node phone-vision3d/tests/navigation-driving.cjs`로 실제 웹 렌더러의 중계 경로, 회전 표식, 수신 만료, 작은 창 레이아웃을 확인할 수 있습니다. 이 스크립트는 합성 녹화와 안드로이드 브리지 모형을 사용합니다. 갤럭시의 실제 화면 속 화면과 한국어 음성 엔진은 기기에서 검증합니다.
