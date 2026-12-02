# 변경 이력

## 미배포

- 콤마 `radarState.leadOne.fcw` 수신 시 앞차와 그 사이 노면을 빨강으로 0.5초 주기로 점멸합니다. 연결 종료, 유효하지 않은 앞차 또는 경고 해제는 즉시 반영하고, 새 레이더 패킷이 600ms 동안 없으면 경고 표시를 해제합니다.
- 앞차와의 상대속도가 −3m/s 미만이고 현재 접근 속도로 계산한 시간이 4초 미만이면 앞차를 노랗게, 2초 미만이면 빨갛게 표시합니다.
- 유효한 단속 제한속도 또는 도로 제한속도보다 표시 속도가 1km/h 넘게 높으면 속도 숫자와 원형 표지를 빨강으로 표시합니다. 시뮬레이션에 단속 구간과 앞차 경고의 발생·해제 장면을 추가했습니다.

## [2.9.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.9.0)

- 자동 시점을 추가했습니다. 차속에 따라 카메라 높이와 거리가 바뀌고, 300m 이내의 좌우 회전·분기에서는 안내 방향을 미리 보여 줍니다. 설정에서 끌 수 있으며, 손이나 TUNE 노브로 조작하면 수동 시점을 10초 동안 유지합니다.
- 정속 주행 중 작은 차속 변동에 시점이 계속 움직이던 현상을 고쳤습니다. 카메라는 5km/h 단위로 목표를 유지하고 자동 회전·확대 중에도 기본 차량 모델을 그립니다. 드래그·핀치 중에는 가벼운 모델을 사용합니다.
- 콤마의 좌우 방향지시등은 싼타페 앞뒤 램프에서 약 1.5Hz로 점멸하고, 제동등은 뒤쪽 램프와 연결 바를 밝힙니다. 설정의 내비 수신 기록에서 방향지시등·제동등·후측방 입력 상태를 확인할 수 있습니다.
- 후측방 경고가 켜지면 해당 쪽 노면과 인접한 레이더 차량을 빨강으로 강조합니다. 같은 쪽 방향지시등이 켜져 있으면 경고를 더 진하게 표시합니다.

## [2.8.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.8.0)

- 자차 3D 모델을 더 뉴 싼타페 TM(2021) 형태로 교체했습니다. 앞으로 기울어진 보닛과 경사진 앞유리·뒷유리, 헤드램프를 감싸는 넓은 그릴, 좌우 테일램프를 잇는 발광 바를 반영했고, 전장 4785mm와 축거 2765mm에 맞췄습니다. 원본은 사진이나 구매 모델이 아니라 절차적으로 만든 근사 모델이라 세부 곡면과 사이드미러 폭은 실차와 다릅니다.
- 화면용 모델은 1,684면, 이동 중 모델은 695면입니다. 차체는 조금 어두운 메탈 실버로 바꾸고 빛 방향에 따른 명암을 키워 작은 화면에서도 면이 구분되게 했습니다. 사이드미러가 조각으로 깨지지 않게 했고, 와이퍼는 화면 크기에서 잡음으로 보여 뺐습니다. 위쪽에서 보이지 않는 실내·하부·가려진 면은 변환 단계에서 제외했고, 휠 아치 안쪽에 어두운 면을 넣어 바퀴 주변으로 배경이 비치지 않게 했습니다.

## [2.7.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.7.0)

- 앞차 외에 옆 차로·주변 차량을 회색 차량으로 최대 6대까지 표시합니다. 콤마 `radarState`의 `leadLeft`·`leadRight`와 `leadsLeft`·`leadsCenter`·`leadsRight`·`leadsLeft2`·`leadsRight2`·`leadsCutIn` 목록을 읽습니다. GRT·내비 수신과 무관합니다.
- 선택 규칙은 Carrot Vision 3D v2.16과 같습니다. `status`가 꺼진 항목, SCC 앞차를 경로 위에 복사한 항목(레이더·`yRel`·`dPath`·`vLat`이 모두 0)은 제외하고, 같은 트랙 번호 또는 2.5m·1m 안에 겹치는 항목은 하나로 합칩니다. 표시 중인 앞차와 겹치는 항목도 제외합니다.
- 전방 120m·후방 10m·좌우 12m 밖이거나 레이더 수신이 끊기면 표시하지 않습니다. 레코드 길이가 예상과 다르면 주변 차량 전체를 버리고 앞차 표시는 유지합니다.
- 차량은 카메라 기준 먼 것부터 그려 앞뒤 가림이 맞도록 했습니다. 시뮬레이션에 옆 차로 추월·끼어들기·정체 차량을 추가했습니다.

## [2.6.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.6.0)

- GRT 단독 구성에서 콤마 안내가 비어 있던 문제를 보완했습니다. GRT는 순정 내비 패킷을 콤마의 UDP 7706(5Hz)으로 보내고, 콤마는 이를 `carrotMan`으로 발행합니다. `carrotNavi`(TCP 7714)는 이 구성에서 채워지지 않습니다. 앱은 이미 받던 `carrotMan`의 회전 종류·거리, 회전 이름, 도로명, 제한속도, 안전운전 안내, 목적지 남은 거리·시간, 위치, 경로 좌표 개수를 읽습니다.
- GRT 상태 파일 안내와 회전 종류가 같고 거리가 더 가까운 쪽으로 맞을 때만, 회전 거리와 남은 거리·시간을 `carrotMan` 값으로 갱신합니다. 회전 이름과 방면·다다음 안내는 상태 파일 값을 유지합니다. 상태 파일에 없는 제한속도·안전운전 안내·경로 좌표 개수는 `carrotMan`에서 채웁니다. 두 출처가 다르면 상태 파일을 그대로 씁니다.
- `설정 → 내비 수신 기록`에 `콤마 carrotMan (GRT 중계)` 출처를 추가했습니다. 기존 기록 형식은 그대로 읽힙니다.
- 차로 정보(안내 차로 수·추천 차로·차로 안내 거리)는 `carrotMan`과 GRT 7706 패킷에 없으므로 GRT 단독 구성에서는 계속 표시되지 않습니다.

## [2.5.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.5.0)

- 경계가 확인된 바로 옆 추천 차로를 3D 노면에 파란 면과 방향 화살표로 표시합니다.
- 기본 시점에서 차량을 화면 아래쪽에 배치해 전방 도로를 넓게 보이도록 조정했습니다. 확대하거나 위에서 내려다보는 각도에서는 시점이 화면 중앙 쪽으로 이동합니다.

## [2.4.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.4.1)

- 유효한 내비 안내가 사라지면 `수신 지연 · 마지막 안내`와 함께 직전 카드를 최대 3초간 흐리게 표시합니다. 새 안내는 즉시 반영하며, 경로 이탈이나 명시적 안내 종료가 들어오면 보존한 카드를 즉시 지웁니다.
- 시뮬레이션에서 짧은 수신 지연과 회복, 3초 이상 끊긴 경우의 경고를 확인할 수 있습니다.

## [2.4.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.4.0)

- 회전 거리와 방면을 크게 표시하고, 추천 차로·내 차로 추정을 한 줄에 나타냅니다. 겹치는 교차로 거리를 정리하고 300m 이내에서 굵은 거리 막대와 다다음 안내를 표시합니다.
- 경로 이탈·안내 끊김을 카드 자리에서 구분해 표시합니다. 목적지 접근은 수신 가능한 목적지 이름과 함께 표시합니다. 시뮬레이션에 세 상태를 추가했습니다.

## [순정 내비 진단 모드 0.1.0-rc.2](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/nav-probe-v0.1.0-rc.2)

회전 안내 본체·하위 정보와 교차로·목적지 관련 호출을 추가했습니다. 설정에서 다른 앱 프로세스까지 첫 호출을 관찰할 수 있습니다. HMG-API에서 ADB 없이 로그를 확인하는 경로를 설치 안내에 추가했습니다.

## [2.3.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.3.1)

- 전체화면 오른쪽의 `km/h` 단위와 과속방지턱 등 도로 알림이 글자에 맞는 폭을 사용합니다.
- 순정 내비의 계기판 안내 호출 여부를 확인하는 진단 모드를 별도 패키지로 제공합니다.

## [2.3.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.3.0)

- 콤마의 유효한 회전 좌표를 관측 도로와 대조해 화살표 위치에 반영합니다. 같은 회전에서 일관된 수신이 이어지면 거리 표시를 짧게 보간합니다.
- 유효한 도로 제한속도는 원형으로 표시합니다. 단속·구간단속·과속방지턱 정보, 감속 쉐브론과 레이더 앞차 접근 표시를 추가했습니다.
- 내비 수신 기록에 콤마와 GRT의 수신 확인 시각, 세부 항목 수신 여부, 전체화면 렌더링 통계를 추가했습니다.
- HMG-API의 핸들 ★·내비 버튼 길게 누르기와 읽기 전용 차량 데이터, 자동 낮·밤 테마, 주차 후 홈 Wi-Fi 지도 갱신을 추가했습니다.

## [2.2.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.2.1)

다다음 회전 종류와 거리를 한 줄에 읽을 수 있게 정리했습니다. 장소 이름은 글자가 들어갈 여유가 있을 때 표시합니다. 설치 안내에 실차 검증 항목을 정리했습니다.

## [2.2.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.2.0)

순정 내비 브리지에서 다다음 안내와 남은 거리·시간을 읽습니다. 관측 경로 안의 회전 지점에 화살표를 표시하고, 300m 이내에서 거리 막대를 표시합니다. 미니멀 안내 카드를 정리하고 하단 조작부는 입력이 없으면 5초 뒤 숨기도록 했습니다.

## [2.1.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.1.1)

미니멀 테마의 상태·속도 박스, 회전 도움말, 하단 버튼과 지도 출처 표시를 회색조로 맞췄습니다. 실시간 연결과 길안내 수신은 파란색으로 구분합니다.

## [2.1.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.1.0)

미니멀 테마를 추가했습니다. 회색조 도로와 주변 풍경, 차 폭 정도의 반투명 파란 경로, 진회색 앞차를 설정 미리보기와 전체화면에 표시합니다.

## [2.0.5](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.0.5)

지도 요청의 User-Agent를 앱 또는 소스 버전에 맞춥니다. 2.0.0~2.0.3의 설치 ZIP과 체크섬을 GitHub 릴리스에 보관하고 빌드·검증 순서를 보완했습니다.

## [2.0.4](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.0.4)

길안내, 거리·시간·속도 숫자, 설정 메뉴에 둥근 획의 나눔스퀘어라운드 Bold를 적용했습니다.

## [2.0.3](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.0.3)

길안내 카드, 속도와 거리 숫자, 메뉴에 굵은 나눔명조를 적용했습니다.

## [2.0.2](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.0.2)

다음 회전 화살표와 거리를 키우고 수신된 목적지까지의 거리·예상 시간을 표시합니다. 감지가 끝난 앞차와 표시 범위를 벗어난 지도 객체는 약 0.28초 동안 페이드아웃됩니다.

## [2.0.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.0.1)

넓은 기본 시점, 와이드 화면의 왼쪽 길안내, 노면과 도색·유리·주변 건물의 입체감을 개선했습니다.

## [2.0.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.0.0)

앱 메뉴에서 바로 열리는 전체화면 내비와 더 크게 표시되는 다음 회전 안내를 추가했습니다. 네메시스의 실행 버튼도 전체화면을 엽니다. 기존 설치의 콤마 설정과 오프라인 지도 저장 위치를 사용합니다.

## [1.5.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.5.0)

OpenStreetMap 기반 건물·가로수·숲, USB 지도 가져오기, 풍경 표시 전환, 전체화면 축소 범위 확장, 네메시스 USB 패키지를 추가했습니다.

## [1.4.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.4.1)

전체화면과 분할 위젯의 프레임 주기와 그림 전송을 개선했습니다. 움직임이 없는 장면에서는 같은 위젯 그림의 전송을 줄였습니다.

## [1.4.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.4.0)

분기·교차로·신호와 추천 차로를 표시하고, 데이터가 일치하는 안내 구간에서 내 차로를 추정합니다. 순정 내비 수신 기록과 교차로 시뮬레이션을 추가했습니다.

## [1.3.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.3.0)

분할 위젯 시점 전환과 회전·확대가 가능한 전체화면 3D를 추가했습니다.

## [1.2.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.2.0)

콤마의 경로·차선과 앞차 위치를 보간하고, 위젯 갱신 주기를 표시 부하에 맞게 조절합니다.

## [1.1.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.1.0)

GRT CarrotNavi가 발견한 콤마 IP를 자동으로 사용합니다. 주소가 바뀌면 새 연결을 적용하고 수동 연결과 시뮬레이션도 선택할 수 있습니다.

## [1.0.0](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.0.0)

Android 4.4 기반 HMG-API 분할 위젯 첫 배포. 2021년형 싼타페 TM 그래픽, 콤마 경로·차선·앞차와 시뮬레이션을 표시합니다.
