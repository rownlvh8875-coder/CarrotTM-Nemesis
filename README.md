# 당근 TM 분할 화면 위젯 1.0.0

2021년형 더 뉴 싼타페 TM의 순정 내비 옆에서 콤마의 경로·차선·앞차를 볼 수 있는 Android 4.4(API 19)용 HMG-API 패널입니다. 기본 모드는 시뮬레이션입니다. 기존 CarrotNavi 브리지와 함께 설치할 수 있습니다.

## 순정 내비에서 열기

1. 주차한 상태에서 USB의 `HMGAPI/updates/` 폴더에 `tm-road-view-1.0.0.zip`을 압축 그대로 넣습니다.
2. 기존 HMG-API 앱에서 `Check USB updates`를 열고 `당근 TM`을 설치한 뒤 `Apply changes`를 누릅니다. 첫 설치 때 표시되는 독립 개발자 서명의 UUID는 `7cbae9f1-4623-8812-9750-2b84c14292ac`입니다.
3. 순정 `설정 → 화면 → 분할 화면`에서 패널을 선택합니다. 여러 모드가 패널을 제공하면 `HMG-API`로 묶일 수 있습니다. 순정 지도를 열고 오른쪽 패널 화살표로 `당근 TM`을 선택합니다.
4. 하단에 `SIM`이 표시되고 직선, 좌우 커브, 앞차 접근이 약 46초 주기로 재생됩니다. 패널을 한 번 누르면 미리보기와 연결 설정이 열립니다.
5. 실시간 표시를 시작하려면 CarrotNavi의 연결 화면에서 본 **콤마 기기 IP**를 입력하고 `콤마 연결`을 누릅니다. 기본 포트는 `7000`입니다. 차량 내비와 콤마가 핫스팟 등을 통해 서로 접속 가능해야 합니다. 뒤로 가면 선택한 모드로 분할 화면이 갱신됩니다.

`LIVE`는 선택한 모드를 뜻합니다. 연결 및 데이터 수신 상태는 하단 오른쪽 문구로 확인할 수 있습니다. 경로 수신이 끊기면 이전 경로·차선·차속·앞차를 지웁니다. 콤마가 경로는 보내지만 일부 항목은 보내지 않을 때는 확인된 항목만 표시합니다. 현재 차로 번호 또는 도로 전체의 차로 수는 표시하지 않습니다.

## 데이터와 화면

- 휴대폰 당근 TM과 같은 로컬 WebSocket의 읽기 전용 구독을 사용합니다. `/ws/compact_state`에서 `modelV2`, `radarState`, `carState`, `carrotMan`의 CVS1/CVB1 레코드를 읽습니다. 지도 API 키나 외부 지도 서버는 필요하지 않습니다.
- 원근 투영한 예상 경로와 관측 차선, 선행차 거리, 차속과 제한속도를 하나의 이미지로 만듭니다. 내 차 이미지는 기존 당근 TM에 사용한 싼타페 2021 모델을 기반으로 렌더링했습니다. 총 차로 수, 주변 건물·사람·신호등을 추정해서 추가하지 않습니다.
- 위젯은 최대 360×440픽셀, 초당 최대 2회로 그립니다. 호스트 크기와 비율에 맞춰 줄입니다. 실제 갱신 속도와 지연은 내비 하드웨어에서 측정해야 합니다.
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
python3 tools/verify-panel.py build/tm-road-view-1.0.0.zip build/widget.apk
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
  live-tests/LiveTest.java
python3 live-tests/test-live.py
```

WebSocket 연결, 서비스 선택, 수신 축 방향, 앞차·속도·제한속도 변환, 데이터 만료, 연결 종료와 재시도를 확인합니다.

[HMG-API](https://github.com/Open-HMG/HMG-API) · [GRT CarrotNavi 분할 패널](https://github.com/GRT47/HKG_5W_CarrotNavi/tree/v1.3.6/package_hmgapi_panel)
