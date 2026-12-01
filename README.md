# 당근 TM 3D 내비

2021년형 더 뉴 싼타페 TM의 네메시스용 전체화면 내비 표시 앱입니다. 순정 내비에서 설정한 목적지의 다음 회전, 거리와 추천 차로를 3D 주행 장면 위에서 확인할 수 있습니다. CarrotNavi로 들어온 내비 안내와 콤마의 도로 관측 데이터를 사용합니다.

[최신 버전과 설치 ZIP](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/latest) · [설치·조작·실차 검증 순서](docs/작업순서.md) · [변경 이력](CHANGELOG.md)

## 화면과 데이터

- 앱 메뉴의 `당근 TM 3D 내비`에서 전체화면이 바로 열립니다. 한 손가락으로 회전하고 두 손가락으로 확대·축소합니다. `기본 시점`을 누르면 앞 도로를 보는 기본 구도로 돌아갑니다. 2.0.1은 기본 카메라를 차량 뒤쪽으로 더 멀리 두고, 넓은 화면에서 길안내를 왼쪽에 띄워 앞쪽 도로를 볼 수 있게 했습니다.
- 왼쪽 카드 위쪽에는 다음 회전 화살표와 회전까지의 거리가 표시됩니다. 콤마의 최신 경로 데이터에 목적지까지의 남은 거리와 예상 시간이 들어 있으면 아래 칸에 표시합니다. 수신된 항목만 표시하며, 안내 종료 또는 경로 이탈 시 요약이 사라집니다.
- 순정 내비에 목적지를 설정하고 CarrotNavi가 안내를 수신하면 상단에 다음 회전과 거리가 표시됩니다. 안내가 들어오면 `길안내 수신`이 표시되고, 데이터가 만료되면 이전 안내가 지워집니다. 목적지 검색, 경로 계산, 음성은 순정 내비에서 담당합니다.
- 청록색 선은 **콤마가 관측한 전방 경로**입니다. 순정 내비 안내는 상단 카드에 별도로 표시되며, 안내 위치가 관측 범위에 들어오면 교차로와 신호 표식을 표시할 수 있습니다. 수신되는 내비 데이터에 따라 추천 차로, 교차로 거리와 실제 신호 색이 채워집니다.
- CarrotNavi 자동 연결은 GRT 브리지에서 콤마 주소를 가져옵니다. 수동 연결에서도 GRT 브리지가 최신 순정 내비 패킷을 쓰면 안내를 보완합니다. `설정 → 내비 수신 기록`에서 최근 수신 항목을 볼 수 있습니다. 기록에는 수신 여부와 시각이 저장됩니다.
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
sh tools/package-nemesis.sh build/dist/tm-road-view-2.0.4.zip build/dist
```

`tools/package-nemesis.sh`에 세 번째 인수로 Overpass JSON 파일을 주면 USB 이미지의 `HMGAPI/maps/`에 포함합니다. 다운로드가 어려운 단말에서는 PC에서 `python3 tools/download-scenery.py 37.5664 126.9781 -o seoul-city-hall.json`으로 공개 예제 구역을 받을 수 있습니다. 다운로드할 때 선택한 구역의 범위가 공개 Overpass 서버로 전송됩니다. 지도 저장 시각과 OSM 원본 기준 시각은 앱에서 볼 수 있습니다.

동일 설치본에 업데이트하려면 이전 Android APK 키와 HMG-API 작성자 키를 함께 사용해야 합니다. 자체 APK 빌드는 `TM_WIDGET_SIGNING_DIR`로 APK 키 디렉터리를 지정할 수 있습니다. [공식 rc.10 SDK](https://github.com/Open-HMG/HMG-API/releases/tag/v1.1.0-rc.10)

## 검증

```sh
./bridge-tests/test-bridge.sh
./lane-tests/test-lanes.sh
./motion-tests/test-motion.sh
./scenery-tests/test-geometry.sh
./map-io-tests/test-maps.sh
sh nemesis-tests/test-install.sh build/dist/tm-road-view-2.0.4-nemesis.zip \
  build/dist/tm-road-view-2.0.4.zip /path/to/tm-road-view-2.0.3.zip
```
