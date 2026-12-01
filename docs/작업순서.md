# 당근 TM 네메시스 설치와 개발 순서

대상은 **2021년형 더 뉴 싼타페 TM**의 네메시스와 **HMG-API 1.1.0-rc.10**입니다. 설치본은 당근 TM 1.5.0을 그대로 담은 네메시스 USB 패키지입니다. 이 버전에서는 순정 오른쪽에 Android 위젯을 띄우고, 위젯을 누르면 앱이 전체화면 3D를 그립니다.

[GitHub 릴리스](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.5.0)에서 설치 파일을 받을 수 있습니다. 아래 PC 명령을 실행하려면 다운로드한 배포 파일을 프로젝트 루트의 `release/`에 넣거나, 릴리스에 있는 프로젝트 ZIP을 풀어 사용합니다.

## 차량에서 설치하고 확인하기

1. **주차 중에 버전을 확인합니다.** HMG-API 앱에 `1.1.0-rc.10`이 표시되는지, NEMESIS Manager의 설치 목록에 HMG-API가 보이는지 확인합니다. 당근 TM 1.5.0이 이미 표시되면 설치를 건너뛰고 4단계로 갑니다. 작업 중에는 당근 TM만 설치합니다.
2. **USB를 준비합니다.** FAT32 또는 exFAT USB의 최상위에 `tm-road-view-1.5.0-nemesis.zip`을 풉니다. ZIP 이름의 폴더 안에 한 번 더 들어가지 않도록 아래와 같은 구조인지 확인합니다. USB에는 네메시스 설치용 `NEMESIS.data`를 한 개만 둡니다.

   ```text
   USB/
   ├── NEMESIS.data
   ├── README.txt
   ├── packages/
   │   └── hmgapi.tm-road-view.zip
   └── HMGAPI/
       └── maps/
           └── seoul-city-hall.json
   ```

3. **네메시스에서 당근 TM을 설치합니다.** 부팅이 끝난 상태에서 USB를 꽂고 네메시스 설치 안내에서 `당근 TM`을 확인한 뒤 설치합니다. 재시작을 요청하면 재시작합니다. 설치 안내가 뜨지 않거나 NEMESIS Manager가 HMG-API 의존성을 인식하지 못하는데 HMG-API 앱은 정상이라면, 프로젝트 `release/tm-road-view-1.5.0.zip`을 USB의 `HMGAPI/updates/`에 압축 그대로 넣고 HMG-API의 `Check USB updates → Apply changes`를 사용합니다. 이 경로를 쓸 때는 USB 루트에 네메시스 설치용 `NEMESIS.data`가 없는 상태로 시작합니다.
4. **순정 내비 옆에 위젯을 엽니다.** 순정 `설정 → 화면 → 분할 화면`에서 `HMG-API` 또는 `당근 TM`을 선택합니다. 오른쪽 패널 헤더에 화살표가 있으면 `당근 TM` 페이지로 넘깁니다. 위젯 본문을 눌러 전체화면 3D가 열리고 뒤로 가면 순정 지도로 복귀하는지 확인합니다. HMG-API 설치 목록에 당근 TM이 있는데 분할 화면 편집에 안 보이면 HMG-API의 상태와 차량 내비 소프트웨어 버전을 확인합니다.
5. **정차 상태에서 시뮬레이션으로 비교합니다.** 위젯 본문을 누르고 `설정 → 시뮬레이션 보기`를 선택합니다. 순정 화면으로 돌아가 분할 위젯을 46초 동안 확인합니다. 같은 구간에서 `주변 풍경 표시`를 켜고 끕니다. 위젯을 다시 눌러 전체화면에서 회전과 두 손가락 확대·축소를 확인합니다. 비교할 때는 같은 화면 설정으로 카메라를 고정하고 움직이는 구간을 10초 이상 촬영합니다.
6. **지도를 선택하고 실차 데이터로 전환합니다.** `자동 연결 사용`을 선택해 CarrotNavi의 콤마 주소가 잡히는지 확인합니다. 지도는 `오프라인 풍경 지도 → USB 지도 폴더`에서 한 번 선택해 저장합니다. USB의 예제는 서울시청 주변 약 600 × 600m 구역입니다. 평소 주행 구역은 `현재 위치 주변 저장`을 누르거나 `release/tm-road-view-1.5.0-offline-maps.zip`의 PC 도구로 받은 JSON을 넣습니다. 지도를 저장한 구역에서 최신 차량 위치와 방향이 확인되면 풍경이 표시됩니다.
7. **적용을 되돌릴 때는 당근 TM 패널부터 뺍니다.** 순정 분할 화면에서 패널 선택을 해제합니다. 패키지까지 제거하려면 네메시스로 설치한 경우 NEMESIS Manager에서 `당근 TM`만 제거합니다. HMG-API에서 설치한 경우 HMG-API에서 `당근 TM`을 끄고 `Apply changes`를 누릅니다. 원인 확인에는 사용한 설치 경로, HMG-API·NEMESIS 버전, 차량 내비 소프트웨어 버전, 실패한 단계가 필요합니다.

USB에서 설치하는 본체 패키지는 `*-nemesis.zip`입니다. `*-nemesis-package.zip`은 네메시스의 패키지 등록용 단품입니다. `tm-road-view-1.5.0.zip`은 HMG-API 앱에서 읽는 서명본입니다.

## PC에서 다시 만들기

프로젝트의 `build-apk.sh`는 기존 Android 4.4용 앱을 빌드하고, `tools/package-panel.sh`가 HMG-API ZIP을 서명합니다. `tools/package-nemesis.sh`는 서명을 검증한 HMG-API ZIP을 공식 SDK로 감싸 두 종류의 네메시스 ZIP을 만듭니다. 이미 서명된 배포본을 감쌀 때는 별도의 키가 필요 없습니다. 같은 당근 TM 설치본의 앱을 새로 빌드해 업데이트하려면 기존 Android APK 키와 HMG-API 작성자 키가 모두 필요합니다. 키는 프로젝트에 포함되지 않습니다.

```sh
export HMGAPI_SDK=/path/to/unpacked-hmgapi-mod-sdk-1.1.0-rc.10
mkdir -p build/maps
unzip release/tm-road-view-1.5.0-offline-maps.zip 'HMGAPI/maps/seoul-city-hall.json' -d build/maps
sh tools/package-nemesis.sh release/tm-road-view-1.5.0.zip build/dist \
  build/maps/HMGAPI/maps/seoul-city-hall.json
```

Linux 또는 Windows WSL에서 Bash, Python 3, JDK, OpenSSL, zip/unzip으로 작업하면 됩니다. macOS에서 실행하려면 공식 SDK가 사용하는 GNU `touch -d`를 지원해야 합니다. 세 번째 인수를 생략하면 지도 없는 USB 설치본을 생성합니다. 안드로이드 SDK 및 원본 소스 빌드는 프로젝트 루트의 `README.md`를 참고하세요.

설치 스크립트 검증에는 이전 당근 TM 1.4.1 배포 ZIP이 필요합니다. 이 테스트는 임시 디렉터리에서 공식 rc.10 Java 엔진으로 새 설치, 기존 1.4.1 → 1.5.0, 제거를 실행합니다.

```sh
sh nemesis-tests/test-install.sh build/dist/tm-road-view-1.5.0-nemesis.zip \
  release/tm-road-view-1.5.0.zip /path/to/tm-road-view-1.4.1.zip
```

[공식 rc.10 릴리스 및 SDK](https://github.com/Open-HMG/HMG-API/releases/tag/v1.1.0-rc.10) · [네메시스 패키지 변환 문서](https://github.com/Open-HMG/HMG-API/blob/v1.1.0-rc.10/docs/mod-reference.md)

공식 rc.10 엔진의 임시 환경에서 새 설치와 1.4.1에서의 업데이트, 제거를 통과했습니다. 배포 USB 안의 HMG-API ZIP과 APK는 이미 배포한 서명본과 일치합니다. 실제 TM 차량의 네메시스 설치 안내, 패널 노출, 주행 프레임률은 차량에서 확인합니다.

## 순정 분할화면의 직접 렌더링 개발 순서

현 rc.10의 `provides.panel`에는 앱의 자체 그리기 화면을 등록할 수 있는 공개 인터페이스가 없습니다. 이 작업은 **HMG-API 호스트 호환성 검증**부터 시작합니다. 1.5.0의 네메시스 설치본은 위의 Android 위젯을 사용합니다. [공식 패널 명세](https://github.com/Open-HMG/HMG-API/blob/v1.1.0-rc.10/docs/mod-reference.md#L38) · [패널 구현](https://github.com/Open-HMG/HMG-API/blob/v1.1.0-rc.10/core/runtime/java/hmgapi/hook/Panel.java#L269-L295)

| 순서 | 작업 | 확인할 결과 |
|---|---|---|
| 1 | 이 배포본을 TM에서 실행하고 차량 내비 소프트웨어 버전과 분할화면 위젯의 영상 기록 | 기존 순정 화면과 분할 위젯이 동시에 안정적으로 실행. 풍경 켬·끔에서 실제 화면 갱신과 긴 멈춤 구간을 기록 |
| 2 | Android 4.4 테스트 앱에 320 × 400 직접 그리기 화면을 두고 기존 위젯과 같은 시뮬레이션을 재생. `OrbitRenderer`와 `UiFrameLoop`를 재사용 | 같은 해상도와 같은 장면으로 디스플레이 FPS 및 95백분위 프레임 간격 비교. 직접 그리기에 이득이 있는지 확인 |
| 3 | HMG-API 쪽에서 별도 테스트 호스트에 그리기용 뷰를 연결할 수 있는지 확인. 기존 `provides.panel` 경로를 유지하며 이 기능을 지원하는 호스트에서만 사용 | 순정 지도와 나란히 표시되고 패널을 닫으면 그리기와 위치 구독이 중단됨. 앱 오류나 호스트 비호환 시 기본 위젯으로 돌아감 |
| 4 | 해당 펌웨어를 확인한 후 정차 상태에서 테스트 패키지 검증 | 지도를 여닫기, 빨간불 정차·출발 시뮬레이션, 패널 전환, 재부팅, 당근 TM만 비활성화하는 동작 통과 |
| 5 | 기존 위젯과 같은 조건에서 실차 성능 비교 후 배포 결정 | 움직이는 장면에서 개선이 반복 측정되고 순정 지도·전환 동작이 안정적일 때 직접 렌더링 설치본 제작 |

2단계의 제안 목표는 동일 장면에서 직접 그리기 **15fps 이상과 95백분위 프레임 간격 120ms 이내**입니다. 1.5.0의 에뮬레이터 기준은 풍경을 켰을 때 분할 위젯 약 **7.4fps**, 전체화면 약 **13.7fps**였으므로 실차에서 다시 측정합니다.
