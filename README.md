# 당근 TM 네메시스

2021년형 더 뉴 싼타페 TM용 HMG-API 분할 위젯입니다. 순정 내비 옆에서 콤마의 경로·차선·앞차를 표시하며, 패널을 누르면 회전 가능한 전체화면 3D가 열립니다.

| 설치 경로 | 받을 파일 |
|---|---|
| 네메시스 USB로 설치 | [네메시스 USB 설치 ZIP](https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/ee70ad99b644d018464b99e3ebeb7e1eb759cc44/v1.5.0/tm-road-view-1.5.0-nemesis.zip) |
| HMG-API에서 USB 업데이트 | [서명된 HMG-API ZIP](https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/ee70ad99b644d018464b99e3ebeb7e1eb759cc44/v1.5.0/tm-road-view-1.5.0.zip) |
| PC에서 지도 준비 | [오프라인 지도 도구와 서울시청 예제](https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/ee70ad99b644d018464b99e3ebeb7e1eb759cc44/v1.5.0/tm-road-view-1.5.0-offline-maps.zip) |

[설치·실차 확인·개발 작업순서](docs/작업순서.md) · [변경 이력](CHANGELOG.md) · [릴리스와 주행 영상](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.5.0)

## 당근 TM 분할 화면 위젯 1.5.0

2021년형 더 뉴 싼타페 TM의 순정 내비 옆에서 콤마의 경로·차선·앞차를 볼 수 있는 Android 4.4(API 19)용 HMG-API 패널입니다. 새 설치의 기본 모드는 CarrotNavi 자동 연결입니다. 기존 CarrotNavi 브리지와 함께 설치할 수 있습니다.

## 순정 내비에서 열기

1. 주차한 상태에서 USB의 `HMGAPI/updates/` 폴더에 `tm-road-view-1.5.0.zip`을 압축 그대로 넣습니다.
2. 기존 HMG-API 앱에서 `Check USB updates`를 열고 `당근 TM`을 설치한 뒤 `Apply changes`를 누릅니다. 첫 설치 때 표시되는 독립 개발자 서명의 UUID는 `7cbae9f1-4623-8812-9750-2b84c14292ac`입니다.
3. 순정 `설정 → 화면 → 분할 화면`에서 패널을 선택합니다. 여러 모드가 패널을 제공하면 `HMG-API`로 묶일 수 있습니다. 순정 지도를 열고 오른쪽 패널 화살표로 `당근 TM`을 선택합니다.
4. CarrotNavi가 콤마를 찾으면 위젯이 같은 IP와 기본 포트 `7000`으로 연결합니다. 위젯 본문을 누르고 전체화면의 `설정`을 열면 현재 적용한 IP를 확인할 수 있습니다. 핫스팟에서 주소가 바뀌어도 위젯이 새 주소를 따라갑니다.
5. 실차 없이 보려면 설정에서 `시뮬레이션 보기`를 누른 뒤 `3D 주행 화면`을 엽니다. 약 46초 동안 우측 분기, 추천 차로로 이동, 교차로 적색 정차와 녹색 출발이 차례로 재생됩니다. 실시간으로 돌아갈 때는 `자동 연결 사용`을 누릅니다.

**1.0에서 업데이트할 때** 기존 실시간 모드는 자동 연결을 사용합니다. 저장해 둔 수동 IP와 포트는 보존하고, 명시적으로 선택했던 시뮬레이션도 유지합니다. 새 환경에서 `CarrotNavi 주소 대기`가 계속되면 먼저 CarrotNavi의 콤마 연결 상태를 확인하세요. 필요한 경우 설정에서 `직접 연결할 주소`에 IP를 적고 `직접 연결`을 선택할 수 있습니다. 자동·수동 연결 모두 포트 입력값을 사용합니다.

`LIVE`는 선택한 모드를 뜻합니다. 연결 및 데이터 수신 상태는 하단 오른쪽 문구로 확인할 수 있습니다. 경로 수신이 끊기면 이전 경로·차선·차속·앞차를 지웁니다. 콤마가 경로는 보내지만 일부 항목은 보내지 않을 때는 확인된 항목만 표시합니다. 서로 독립된 내비 정보가 계속 유효하면 그 안내는 화면에 남습니다.

## 주변 건물·나무·숲

**시뮬레이션**에서 `주변 풍경 표시`를 켜고 `3D 주행 화면`을 열면 건물과 나무 사이로 주행하는 예시를 볼 수 있습니다. 신호 대기 중에는 풍경도 멈춥니다. 이 스위치는 분할 위젯, 전체화면, 설정 미리보기에 함께 적용되며 앱을 다시 열 때도 설정이 유지됩니다.

**실차에서는** 정차한 뒤 CarrotNavi 자동 연결을 선택하고 `오프라인 풍경 지도 → 현재 위치 주변 저장`을 누릅니다. 콤마 또는 순정 내비에서 최신 좌표를 받으면 현재 위치가 자동으로 반영됩니다. 출발 전에 다른 위치를 준비할 때는 `좌표 직접 입력`을 사용할 수 있습니다. 저장 버튼을 눌렀을 때만 선택한 구역의 범위를 공개 Overpass 서버에 보냅니다. 데이터는 OpenStreetMap이며 API 키 없이 받을 수 있습니다.

- 한 번에 중심 좌표 기준 동서·남북 약 600m 구역을 저장합니다. 저장한 구역은 인터넷이 끊겨도 읽을 수 있습니다. 최근 저장 구역을 최대 5곳까지 보관합니다. 다시 받으면 그 시점에 서버가 제공하는 지도 자료로 갱신됩니다. 설정에서 최근 저장 시각과 OSM 자료 기준 시각을 각각 확인할 수 있습니다. 구역 밖에서는 다음 구역의 지도가 필요합니다.
- 최신 차량 위치와 진행 방향이 모두 있고 지도 범위 안에 들어오면 풍경을 차량 기준 좌표에 맞춰 그립니다. 새로운 방향을 알기 어려운 정차 상태에서는 직전에 확인된 방위를 짧게 유지하며, 오래 정차하거나 수신이 끊기면 풍경을 숨깁니다. 위치만 있어도 현재 구역을 미리 받을 수 있습니다. 진행 방위가 없는 동안에는 설정에 `진행 방향 대기`가 표시됩니다.
- 건물은 지도 외곽선, 개별 나무는 지도에 등록된 점, 숲은 녹지 윤곽으로 표시합니다. 높이와 외벽·수관은 단순화한 모형입니다. 작은 분할화면에서는 풍경을 낮은 해상도로 미리 그려 재사용합니다. Android 4.4 분할 시뮬레이션의 풍경은 초당 최대 4회, 차선·앞차·안내는 기존 표시 주기로 갱신합니다. 실제 풍경의 위치 갱신 간격은 차량에서 위치·방위를 보내는 주기에 따릅니다. 시뮬레이션 풍경은 예시 도로용이며, 실차 화면에는 해당 구역의 지도만 사용합니다.
- Android에서 지도 다운로드가 어려우면 PC에서 Python 3으로 아래 명령을 실행합니다. 예시 좌표는 서울시청입니다. PC 도구 ZIP은 먼저 풀고 같은 폴더에서 실행하세요. 소스 프로젝트에서는 스크립트 경로가 `tools/download-scenery.py`입니다.

```sh
python3 download-scenery.py 37.5664 126.9781 -o seoul-city-hall.json
```

파일을 USB의 `HMGAPI/maps/`에 복사하고 위젯 설정의 `오프라인 풍경 지도 → USB 지도 폴더`에서 파일명을 누릅니다. Android 파일 선택기가 설치된 기기는 `지도 JSON 불러오기`에서도 가져올 수 있습니다. 지원 형식은 도형 좌표를 포함하는 Overpass JSON입니다.

지도 데이터 © OpenStreetMap contributors. [저작권과 ODbL 라이선스](https://www.openstreetmap.org/copyright)

## 순정 내비 안내와 수신 기록

- 분할 위젯과 전체화면에 다음 회전·분기, 거리, 추천 차로를 표시합니다. 번호는 진행 방향의 왼쪽부터 셉니다. 추천 칸은 내비가 안내하는 구간의 차로입니다. 현재 차로의 추정치는 1~6차로 안내 구간에서 표시할 수 있습니다. 40m 이내의 내비 안내와 콤마의 차선·양쪽 도로 경계가 450ms 이상, 네 번 이상 일치해야 합니다. 넓은 도로에서는 가까운 쪽의 도로 경계와 구분선까지 확인해야 번호가 나타납니다. 차선 변경 등으로 근거가 약해지면 번호를 숨깁니다.
- 교차로·신호 거리의 숫자는 내비에서 받습니다. 앞쪽 예상 경로의 길이가 해당 거리까지 충분하면 도로 위에도 안내 표식을 그립니다. 표식은 접근할 지점을 나타내며 신호기 기둥의 실제 설치 좌표를 뜻하지 않습니다.
- 신호 정보가 위치뿐이면 중립색을 사용합니다. 색이나 방향 화살표는 유효한 켜짐 정보가 신선할 때 표시합니다. 단속카메라 안내와 콤마의 정지 계획은 신호 색으로 변환하지 않습니다. 순정 내비에서 화면으로 받은 신호가 만료되면 이전 색도 사라집니다.
- 자동 모드에서는 CarrotNavi 브리지의 최신 `lastPacket`에서 순정 GPS 수신 여부, 도로명, 다음 회전 안내와 거리를 보완합니다. 이 브리지의 환산 도로 폭은 차로 수의 근거로 사용하지 않습니다.
- 차량 테스트는 주차 상태에서 `자동 연결 사용`을 선택하고 순정 내비에 목적지를 설정한 뒤 시작합니다. 안내가 있는 분기점과 신호 교차로를 지난 후 주차해서 위젯 본문 → `설정` → `내비 수신 기록`을 엽니다. 현재 화면의 수신 항목과 최근 다섯 번의 연결 기록을 비교할 수 있습니다. 15분 이상 수신 공백이 있으면 다음 연결부터 새 기록입니다. 실시간 모드에서 위젯 또는 앱이 수신하는 동안 항목별 수신 여부와 시각을 저장합니다. 실제 주소·좌표·신호 값과 시뮬레이션 데이터는 기록에서 제외합니다.
- 실차에서 채워지는 차로·교차로·신호 안내 항목은 헤드유닛과 콤마 소프트웨어, 길안내 상태와 도로 구간에 따라 달라집니다.

## 3D 시점 조작

- 순정 지도 옆에서 위젯 오른쪽의 시점 버튼을 누르면 기본 후방 → 왼쪽 사선 → 정면 → 오른쪽 사선 순서로 바뀝니다. 선택한 시점은 위젯별로 저장합니다.
- 위젯 본문을 누르면 선택한 방향에서 전체화면 3D가 열립니다. 한 손가락으로 좌우로 밀면 싼타페 주위를 360° 돌 수 있고, 위아래로 밀면 내려다보는 각도가 달라집니다. 두 손가락을 벌리거나 모으면 확대·축소됩니다.
- `기본 시점`은 각도와 배율을 처음 상태로 돌리고, `뒤로`는 이전 화면으로 돌아갑니다. 분할 패널은 Android 위젯 호스트의 탭을 사용하며, 연속적인 드래그와 멀티터치는 전체화면이 직접 처리합니다.
- 손가락을 움직이는 동안에는 싼타페의 가벼운 모델(삼각형 691개)을 사용하고, 손을 떼면 같은 위치에서 정밀 모델(1,584개)로 복원합니다. 카메라를 돌려도 관측한 차선·앞차는 같은 도로 좌표에 놓입니다. 앞차 도형은 감지한 위치를 나타냅니다. 뒤쪽 시점에서 차선·앞차의 표시 범위는 콤마가 보낸 관측 영역입니다. 저장한 지도에 있는 주변 풍경은 뒤쪽으로 돌렸을 때도 해당 방향에 표시됩니다.

## 데이터와 화면

- GRT CarrotNavi 1.3.6과 1.3.7의 분할 위젯용 공유 상태에서 `discoveredCarrotIp`를 읽습니다. 자동 모드에서 약 2초마다 확인하며, 최근 상태에 콤마 연결 및 송신이 켜진 경우에만 IP를 사용합니다. 공유 상태를 읽을 수 없거나 만료되면 주소를 기다립니다.
- 휴대폰 당근 TM과 같은 로컬 WebSocket의 읽기 전용 구독을 사용합니다. `/ws/compact_state`에서 `modelV2`, `radarState`, `carState`, `carrotMan`의 CVS1/CVB1 레코드를 읽습니다. 지원 단말에서는 별도 읽기 전용 구독으로 `carrotNavi`를 시도합니다. 미지원 단말도 기존 주행 데이터를 계속 받을 수 있습니다. 별도 지도 API 키는 필요하지 않습니다.
- 원근 투영한 예상 경로와 관측 차선, 선행차 거리, 차속과 제한속도를 하나의 이미지로 만듭니다. 내 차 이미지는 기존 당근 TM에 사용한 싼타페 2021 모델을 기반으로 렌더링했습니다.
- 인접한 두 차선이 모두 검출된 구간에 노면 음영을 그리고, 예상 경로는 청록색으로 구분합니다. 앞차의 거리 표시는 배경을 어둡게 해 작은 패널에서도 읽을 수 있도록 했습니다. 시뮬레이션과 실시간 모드가 같은 장면을 그립니다.
- 실시간 경로·차선과 같은 출처의 앞차는 두 관측 위치 사이에서 움직입니다. 보간 시간은 수신 간격에 맞추고 200ms 이내로 제한합니다. 앞차가 사라지거나 감지 출처가 바뀌면 즉시 반영합니다. 차속, 제한속도, 추천 차로와 신호 색도 최신 수신 상태를 사용합니다.
- 전체화면 3D와 설정 미리보기는 디스플레이 타이밍에 맞춰 초당 30회를 목표로 그립니다. 연속해서 프레임을 놓치면 목표를 20회, 15회로 내리고 여유가 돌아오면 복구합니다. 분할 위젯은 순정 내비 옆에서 초당 약 16회를 목표로 동작하고, 그림을 그리고 전달하는 데 드는 비용에 따라 화질과 주기를 조절합니다. 최대 해상도는 360×440픽셀이며 가로세로 비율을 유지합니다. 장면이 멈추면 같은 그림을 반복 전송하지 않습니다. 이 수치는 기기가 감당할 때의 목표입니다.
- 한 개의 디스플레이에서 전체화면 3D가 위젯을 완전히 덮으면 위젯 그림 전송을 멈추고, 지도로 돌아오면 바로 새로 그립니다. 위젯을 제거하거나 헤드유닛 화면을 끄면 위젯의 갱신과 구독을 멈춥니다. 설정 미리보기와 위젯은 같은 콤마 연결을 공유합니다.
- 싼타페 순정 펌웨어에서의 실제 메뉴 노출과 콤마 연결은 차량에서 확인합니다.

## 다시 빌드하기

Linux에서 JDK 17, Python 3, OpenSSL, Android SDK의 `platforms;android-19`와 `build-tools;35.0.0`을 준비합니다. Maven 배포본인 OkHttp 3.12.13과 Okio 1.15.0 JAR가 `app/libs`에 들어 있습니다. 라이선스는 `app/src/main/assets/licenses`에 있습니다.

```sh
export ANDROID_SDK_ROOT=/path/to/android-sdk
./build-apk.sh
```

결과는 `build/widget.apk`에 생깁니다. 스크립트는 첫 실행 때 앱 서명 키를 사용자 상태 디렉터리에 생성합니다. 이후 자체 빌드를 업데이트할 때는 같은 키를 사용합니다. 별도의 HMG-API 모드 ZIP은 Open-HMG의 공식 SDK와 자신의 모드 서명 키로 패키징할 수 있습니다.

```sh
export ANDROID_BUILD_TOOLS="$ANDROID_SDK_ROOT/build-tools/35.0.0"
export HMGAPI_SDK=/path/to/hmgapi-mod-sdk
./tools/package-panel.sh build/widget.apk /path/to/your/author.key build
python3 tools/verify-panel.py build/tm-road-view-1.5.0.zip build/widget.apk
```

다른 서명 키로 빌드한 패키지는 이미 설치한 배포판과 작성자 식별자가 달라집니다. 개발용 별도 설치에는 고유한 모드 ID와 Android 패키지명이 필요합니다.

## 모의 콤마 연결 테스트

JDK 및 Python 3의 `websockets`(14 이상)이 필요합니다.

```sh
mkdir -p live-tests/classes
javac -cp 'app/libs/*' -d live-tests/classes \
  app/src/main/java/kr/carrot/tmwidget/NavInfo.java \
  app/src/main/java/kr/carrot/tmwidget/CompactNavigation.java \
  app/src/main/java/kr/carrot/tmwidget/Scenery.java \
  app/src/main/java/kr/carrot/tmwidget/SceneryProjector.java \
  app/src/main/java/kr/carrot/tmwidget/RoadFrame.java \
  app/src/main/java/kr/carrot/tmwidget/CompactParser.java \
  app/src/main/java/kr/carrot/tmwidget/LiveClient.java \
  live-tests/LiveTest.java live-tests/FrameIdentityTest.java live-tests/NavParserTest.java live-tests/CombinationTest.java
java -cp live-tests/classes kr.carrot.tmwidget.FrameIdentityTest
java -cp live-tests/classes kr.carrot.tmwidget.CombinationTest
python3 live-tests/test-navigation.py
python3 live-tests/test-live.py
./lane-tests/test-lanes.sh
```

자동 주소 읽기는 `./bridge-tests/test-bridge.sh`로 따로 확인합니다. GRT와 같은 형식의 임시 상태 파일에서 IP 변경, 연결 해제, 파일 재기록, 시간 만료를 재현합니다.

움직임 보정은 `./motion-tests/test-motion.sh`로 확인합니다. 화면 갱신 간격과 해상도 조절의 검사는 다음 명령으로 실행합니다.

```sh
mkdir -p build/pacing-tests
javac -d build/pacing-tests app/src/main/java/kr/carrot/tmwidget/FramePacer.java \
  app/src/main/java/kr/carrot/tmwidget/WidgetRasterBudget.java \
  app/src/main/java/kr/carrot/tmwidget/UiCadence.java \
  pacing-tests/FramePacerTest.java pacing-tests/UiCadenceTest.java
java -cp build/pacing-tests kr.carrot.tmwidget.FramePacerTest
java -cp build/pacing-tests kr.carrot.tmwidget.UiCadenceTest
```

주변 도형의 좌표계, 가림 영역, 정차·재진입은 `./scenery-tests/test-geometry.sh`에서 검증합니다. 지도 파일 수신, 부분 응답 거부, 저장 실패 시 복구와 재시작 검사는 `./map-io-tests/test-maps.sh`로 실행합니다. 선택적으로 마지막 인수에 위 PC 도구로 저장한 서울시청 예제 JSON을 지정할 수 있습니다.

WebSocket 연결, 서비스 선택, 수신 축 방향, 앞차·속도·제한속도 변환, 데이터 만료, 연결 종료와 재시도를 확인합니다.

[HMG-API](https://github.com/Open-HMG/HMG-API) · [GRT CarrotNavi 분할 패널](https://github.com/GRT47/HKG_5W_CarrotNavi/tree/v1.3.6/package_hmgapi_panel)
