# 당근 TM 분할 화면 위젯 1.3.0

2021년형 더 뉴 싼타페 TM의 순정 내비 옆에서 콤마의 경로·차선·앞차를 볼 수 있는 Android 4.4(API 19)용 HMG-API 패널입니다. 새 설치의 기본 모드는 CarrotNavi 자동 연결입니다. 기존 CarrotNavi 브리지와 함께 설치할 수 있습니다.

## 순정 내비에서 열기

1. 주차한 상태에서 USB의 `HMGAPI/updates/` 폴더에 `tm-road-view-1.3.0.zip`을 압축 그대로 넣습니다.
2. 기존 HMG-API 앱에서 `Check USB updates`를 열고 `당근 TM`을 설치한 뒤 `Apply changes`를 누릅니다. 첫 설치 때 표시되는 독립 개발자 서명의 UUID는 `7cbae9f1-4623-8812-9750-2b84c14292ac`입니다.
3. 순정 `설정 → 화면 → 분할 화면`에서 패널을 선택합니다. 여러 모드가 패널을 제공하면 `HMG-API`로 묶일 수 있습니다. 순정 지도를 열고 오른쪽 패널 화살표로 `당근 TM`을 선택합니다.
4. CarrotNavi가 콤마를 찾으면 위젯이 같은 IP와 기본 포트 `7000`으로 연결합니다. 위젯 본문을 누르고 전체화면의 `설정`을 열면 현재 적용한 IP를 확인할 수 있습니다. 핫스팟에서 주소가 바뀌어도 위젯이 새 주소를 따라갑니다.
5. 실차 없이 보려면 설정에서 `시뮬레이션 보기`를 누른 뒤 `3D 주행 화면`을 엽니다. 직선, 좌우 커브와 앞차 접근이 약 46초 주기로 재생됩니다. 실시간으로 돌아갈 때는 `자동 연결 사용`을 누릅니다.

**1.0에서 업데이트할 때** 기존 실시간 모드는 자동 연결을 사용합니다. 저장해 둔 수동 IP와 포트는 보존하고, 명시적으로 선택했던 시뮬레이션도 유지합니다. 새 환경에서 `CarrotNavi 주소 대기`가 계속되면 먼저 CarrotNavi의 콤마 연결 상태를 확인하세요. 필요한 경우 설정에서 `직접 연결할 주소`에 IP를 적고 `직접 연결`을 선택할 수 있습니다. 자동·수동 연결 모두 포트 입력값을 사용합니다.

`LIVE`는 선택한 모드를 뜻합니다. 연결 및 데이터 수신 상태는 하단 오른쪽 문구로 확인할 수 있습니다. 경로 수신이 끊기면 이전 경로·차선·차속·앞차를 지웁니다. 콤마가 경로는 보내지만 일부 항목은 보내지 않을 때는 확인된 항목만 표시합니다. 현재 차로 번호 또는 도로 전체의 차로 수는 표시하지 않습니다.

## 3D 시점 조작

- 순정 지도 옆에서 위젯 오른쪽의 시점 버튼을 누르면 기본 후방 → 왼쪽 사선 → 정면 → 오른쪽 사선 순서로 바뀝니다. 선택한 시점은 위젯별로 저장합니다.
- 위젯 본문을 누르면 선택한 방향에서 전체화면 3D가 열립니다. 한 손가락으로 좌우로 밀면 싼타페 주위를 360° 돌 수 있고, 위아래로 밀면 내려다보는 각도가 달라집니다. 두 손가락을 벌리거나 모으면 확대·축소됩니다.
- `기본 시점`은 각도와 배율을 처음 상태로 돌리고, `뒤로`는 이전 화면으로 돌아갑니다. 분할 패널은 Android 위젯 호스트의 탭을 사용하며, 연속적인 드래그와 멀티터치는 전체화면이 직접 처리합니다.
- 손가락을 움직이는 동안에는 싼타페의 가벼운 모델(삼각형 691개)을 사용하고, 손을 떼면 같은 위치에서 정밀 모델(1,584개)로 복원합니다. 카메라를 돌려도 관측한 차선·앞차는 같은 도로 좌표에 놓입니다. 앞차 도형은 감지한 위치를 나타냅니다. 뒤쪽 시점에서도 주변 환경의 표시 범위는 콤마가 보낸 전방 관측 영역입니다.

## 데이터와 화면

- GRT CarrotNavi 1.3.6과 1.3.7의 분할 위젯용 공유 상태에서 `discoveredCarrotIp`를 읽습니다. 자동 모드에서 약 2초마다 확인하며, 최근 상태에 콤마 연결 및 송신이 켜진 경우에만 IP를 사용합니다. 공유 상태를 읽을 수 없거나 만료되면 주소를 기다립니다.
- 휴대폰 당근 TM과 같은 로컬 WebSocket의 읽기 전용 구독을 사용합니다. `/ws/compact_state`에서 `modelV2`, `radarState`, `carState`, `carrotMan`의 CVS1/CVB1 레코드를 읽습니다. 지도 API 키나 외부 지도 서버는 필요하지 않습니다.
- 원근 투영한 예상 경로와 관측 차선, 선행차 거리, 차속과 제한속도를 하나의 이미지로 만듭니다. 내 차 이미지는 기존 당근 TM에 사용한 싼타페 2021 모델을 기반으로 렌더링했습니다. 총 차로 수, 주변 건물·사람·신호등을 추정해서 추가하지 않습니다.
- 인접한 두 차선이 모두 검출된 구간에 노면 음영을 그리고, 예상 경로는 청록색으로 구분합니다. 앞차의 거리 표시는 배경을 어둡게 해 작은 패널에서도 읽을 수 있도록 했습니다. 시뮬레이션과 실시간 모드가 같은 장면을 그립니다.
- 실시간으로 들어오는 차선과 앞차 위치가 조금씩 흔들릴 때 표시 위치를 짧게 보정합니다. 선행차가 사라지거나 감지 출처가 바뀌면 그 순간의 관측값을 사용하며, 차속과 제한속도도 수신값을 바로 사용합니다.
- 장면이 변할 때 최대 초당 8회를 목표로 갱신합니다. 같은 관측값이 계속 들어오면 이미 표시한 그림을 재사용합니다. 그림을 그리고 위젯 호스트에 전달하는 데 시간이 오래 걸리면 해상도와 갱신 빈도를 낮추고, 여유가 생기면 단계적으로 복구합니다. 위젯용 그림은 최대 360×440픽셀이며 패널 비율을 유지합니다. 설정 화면의 미리보기는 화면에 직접 그립니다.
- 위젯을 제거하거나 헤드유닛 화면을 끄면 위젯의 갱신과 구독을 멈춥니다. 설정 미리보기와 위젯은 같은 콤마 연결을 공유합니다.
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
python3 tools/verify-panel.py build/tm-road-view-1.3.0.zip build/widget.apk
```

다른 서명 키로 빌드한 패키지는 이미 설치한 배포판과 작성자 식별자가 달라집니다. 개발용 별도 설치에는 고유한 모드 ID와 Android 패키지명이 필요합니다.

## 모의 콤마 연결 테스트

JDK 및 Python 3의 `websockets`(14 이상)이 필요합니다.

```sh
mkdir -p live-tests/classes
javac -cp 'app/libs/*' -d live-tests/classes \
  app/src/main/java/kr/carrot/tmwidget/RoadFrame.java \
  app/src/main/java/kr/carrot/tmwidget/CompactParser.java \
  app/src/main/java/kr/carrot/tmwidget/LiveClient.java \
  live-tests/LiveTest.java live-tests/FrameIdentityTest.java
java -cp live-tests/classes kr.carrot.tmwidget.FrameIdentityTest
python3 live-tests/test-live.py
```

자동 주소 읽기는 `./bridge-tests/test-bridge.sh`로 따로 확인합니다. GRT와 같은 형식의 임시 상태 파일에서 IP 변경, 연결 해제, 파일 재기록, 시간 만료를 재현합니다.

움직임 보정은 `./motion-tests/test-motion.sh`로 확인합니다. 화면 갱신 간격과 해상도 조절의 검사는 다음 명령으로 실행합니다.

```sh
mkdir -p build/pacing-tests
javac -d build/pacing-tests app/src/main/java/kr/carrot/tmwidget/FramePacer.java \
  app/src/main/java/kr/carrot/tmwidget/WidgetRasterBudget.java pacing-tests/FramePacerTest.java
java -cp build/pacing-tests kr.carrot.tmwidget.FramePacerTest
```

WebSocket 연결, 서비스 선택, 수신 축 방향, 앞차·속도·제한속도 변환, 데이터 만료, 연결 종료와 재시도를 확인합니다.

[HMG-API](https://github.com/Open-HMG/HMG-API) · [GRT CarrotNavi 분할 패널](https://github.com/GRT47/HKG_5W_CarrotNavi/tree/v1.3.6/package_hmgapi_panel)
