# 당근 TM 3D 내비

2021년형 더 뉴 싼타페 TM의 네메시스용 전체화면 내비 표시 앱입니다. 순정 내비에서 설정한 목적지의 다음 회전, 거리와 추천 차로를 3D 주행 장면 위에서 확인할 수 있습니다. CarrotNavi로 들어온 내비 안내와 콤마의 도로 관측 데이터를 사용합니다.

[최신 버전과 설치 ZIP](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/latest) · [설치·조작·실차 검증 순서](docs/작업순서.md) · [변경 이력](CHANGELOG.md)

[![2.2.1 미니멀 내비 시뮬레이션 화면 (1024×600)](https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/downloads/v2.2.1/tm-road-view-2.2.1-simulation.png)](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.2.1)

## 화면과 데이터

- 앱 메뉴의 `당근 TM 3D 내비`에서 전체화면이 바로 열립니다. 한 손가락으로 회전하고 두 손가락으로 확대·축소합니다. `기본 시점`을 누르면 차 뒤쪽에서 앞 도로를 보는 기본 구도로 돌아갑니다. 하단 버튼과 도움말은 입력이 없으면 5초 뒤 숨고, 화면을 누르면 다시 나타납니다.
- 왼쪽 카드에 다음 회전과 거리, 수신된 방면 이름과 다다음 안내를 표시합니다. 다다음 거리는 첫 회전 이후의 거리입니다. 첫 회전이 300m 이내면 거리 막대를 표시하고, 콤마의 관측 경로가 그 지점까지 이어지면 그 위에 회전 화살표를 표시합니다.
- 목적지까지의 남은 거리와 예상 시간은 콤마 안내를 사용하며, 호환되는 순정 내비 안내가 비어 있는 항목을 보완합니다. 안내 종료 또는 경로 이탈 시 요약이 사라집니다.
- 순정 내비에 목적지를 설정하고 CarrotNavi가 안내를 수신하면 상단에 다음 회전과 거리가 표시됩니다. 안내가 들어오면 `길안내 수신`이 표시되고, 데이터가 만료되면 이전 안내가 지워집니다. 목적지 검색, 경로 계산, 음성은 순정 내비에서 담당합니다.
- `설정 → 미니멀 테마`를 켜면 회색조 도로에 차 폭 정도의 파란 띠가 표시되고, 상단 상태·속도와 하단 조작 버튼은 회색 패널로 표시됩니다. 안내 카드도 더 작게 표시됩니다. 기본 클래식 테마의 청록색 선과 미니멀 테마의 파란 띠는 모두 **콤마가 관측한 전방 경로**입니다. 순정 내비 안내는 상단 카드에 별도로 표시되며, 안내 위치가 관측 범위에 들어오면 교차로와 신호 표식을 표시할 수 있습니다. 수신되는 내비 데이터에 따라 추천 차로, 교차로 거리와 실제 신호 색이 채워집니다.
- CarrotNavi 자동 연결은 GRT 브리지에서 콤마 주소를 가져옵니다. 수동 연결에서도 GRT 브리지가 최신 순정 내비 패킷을 쓰면 안내를 보완합니다. `설정 → 내비 수신 기록`에서 최근 수신 항목을 볼 수 있습니다. 기록에는 수신 여부와 시각이 저장됩니다.
- GRT 1.3.7은 두 방면 이름 필드를 빈 값으로 초기화해 내보냅니다. 앱은 이름이 들어온 경우에 표시합니다. 브리지는 다다음 방향을 OSRM으로 추정하기도 하므로 `이후 참고`로 표시합니다. 유형 `51`의 표기는 `다음 안내`입니다. 다다음 회전 종류와 거리를 우선 표시하며, 장소 이름은 한 줄에 들어갈 때 표시합니다. 브리지 상태 파일의 전체 경로 정보는 점 개수와 상태입니다. [GRT 1.3.7 브리지 소스](https://github.com/GRT47/HKG_5W_CarrotNavi/blob/41d793699f306be79659ffb47e8042b7af973b3c/package_carrotnavi_bridge/src_java/com/hkg/carrotbridge/CarrotBridgeMain.java)
- `주변 풍경 표시`를 켜면 저장한 OpenStreetMap 구역의 건물, 나무, 숲을 현재 위치·방향에 맞춰 표시합니다. 한 번에 약 600 × 600m, 최근 5곳을 저장합니다. 서울시청 예제는 USB의 `HMGAPI/maps/`에서 선택한 후 해당 구역에서 사용할 수 있습니다. [지도 저작권·라이선스](https://www.openstreetmap.org/copyright)
- 감지가 끝난 앞차와 지도 표시 범위를 벗어난 개별 건물·나무·숲은 마지막 확인 위치에서 약 0.28초 동안 페이드아웃됩니다. 다시 감지되면 최신 위치로 표시됩니다.
- `설정 → 시뮬레이션 보기`에서는 콤마 연결 없이도 약 46초 동안 곡선, 우측 분기, 추천 차로, 교차로 신호, 정차와 출발을 확인할 수 있습니다.

## 빌드와 모드 패키징

Linux 또는 WSL에서 JDK 17, Python 3, OpenSSL, zip/unzip, Android SDK 플랫폼 19와 빌드 도구 35.0.0이 필요합니다. APK에 들어가는 OkHttp와 Okio, 글꼴의 출처와 라이선스는 `app/src/main/assets/licenses/`에 있습니다.

```sh
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash build-apk.sh

export ANDROID_BUILD_TOOLS="$ANDROID_SDK_ROOT/build-tools/35.0.0"
export HMGAPI_SDK=/path/to/unpacked-hmgapi-mod-sdk-1.1.0-rc.10
sh tools/package-mod.sh build/widget.apk /path/to/author.key build/dist
sh tools/package-nemesis.sh build/dist/tm-road-view-2.2.1.zip build/dist
```

`tools/package-nemesis.sh`에 세 번째 인수로 Overpass JSON 파일을 주면 USB 이미지의 `HMGAPI/maps/`에 포함합니다. 다운로드가 어려운 단말에서는 PC에서 `python3 tools/download-scenery.py 37.5664 126.9781 -o seoul-city-hall.json`으로 공개 예제 구역을 받을 수 있습니다. 다운로드할 때 선택한 구역의 범위가 공개 Overpass 서버로 전송됩니다. 지도 저장 시각과 OSM 원본 기준 시각은 앱에서 볼 수 있습니다.

동일 설치본에 업데이트하려면 이전 Android APK 키와 HMG-API 작성자 키를 함께 사용해야 합니다. 자체 APK 빌드는 `TM_WIDGET_SIGNING_DIR`로 APK 키 디렉터리를 지정할 수 있습니다. [공식 rc.10 SDK](https://github.com/Open-HMG/HMG-API/releases/tag/v1.1.0-rc.10)

분할 위젯에서 업데이트할 수 있도록 Android 패키지 `kr.carrot.tmwidget`, 설정 저장소 `widget`, 기본 APK 서명 디렉터리 `tm-split-widget/signing`을 이어서 사용합니다.

## 검증

차로·모션·풍경 테스트는 JDK로 실행합니다.

```sh
./lane-tests/test-lanes.sh
./motion-tests/test-motion.sh
./scenery-tests/test-geometry.sh
cadence_classes=$(mktemp -d)
javac -d "$cadence_classes" app/src/main/java/kr/carrot/tmwidget/UiCadence.java pacing-tests/UiCadenceTest.java
java -cp "$cadence_classes" kr.carrot.tmwidget.UiCadenceTest
```

브리지 테스트에는 Android SDK 플랫폼 19가 필요합니다. Maven에 접속할 수 없으면 검사에 사용할 JAR을 미리 받아 `TEST_ANDROID_JSON_JAR`에 `android-json-0.0.20131108.vaadin1.jar`, `MAP_ANDROID_TEST_JAR`에 `android-all-4.4_r1-robolectric-r2.jar`의 절대 경로를 지정합니다. 스크립트가 두 파일의 SHA-256을 확인합니다.

```sh
./bridge-tests/test-bridge.sh
./map-io-tests/test-maps.sh
```

수신 파싱과 WebSocket 연결 테스트는 Python 3과 `websockets` 13 이상을 사용합니다.

```bash
src=app/src/main/java/kr/carrot/tmwidget
javac -cp 'app/libs/*' -d live-tests/classes \
  "$src"/{NavInfo,Scenery,SceneryProjector,RoadFrame,CompactNavigation,CompactParser,LiveClient}.java \
  live-tests/*Test.java
java -cp live-tests/classes kr.carrot.tmwidget.CombinationTest
java -cp live-tests/classes kr.carrot.tmwidget.FrameIdentityTest
python3 live-tests/test-navigation.py
python3 live-tests/test-live.py
```

공개 설치본 검증에는 2.2.1 릴리스의 네메시스 USB ZIP과 HMG-API ZIP, 그리고 2.2.0 릴리스의 HMG-API ZIP을 같은 폴더에 내려받습니다. 아래 예시는 저장소 루트에 파일을 둔 경우입니다. `HMGAPI_SDK`는 압축을 푼 공식 SDK의 경로입니다. 분할 위젯에서 바로 올리는 경우도 비교하려면 마지막 인수에 1.5.0 HMG-API ZIP을 넣습니다. [2.2.1 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.2.1) · [2.2.0 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.2.0) · [1.5.0 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.5.0)

```sh
sh nemesis-tests/test-install.sh ./tm-road-view-2.2.1-nemesis.zip \
  ./tm-road-view-2.2.1.zip ./tm-road-view-2.2.0.zip
```
