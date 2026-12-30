# 안드로이드 휴대폰용 당근 TM

[2.36.8 시험판 개발 기록](../phone-vision3d/docs/traffic-2368.md)에 박스형 경차와 SUV의 차종 표시 보완, 별도 주행 평가와 모델 선택 근거를 정리했습니다.

[2.36.7 시험판 개발 기록](../phone-vision3d/docs/traffic-2367.md)에서 앞차 교체, 정차 중 추정 거리와 차종별 비교 결과를 확인할 수 있습니다. [2.36.5 기록](../phone-vision3d/docs/traffic-2365.md)도 보관합니다. 시험판은 개인 검증용이며 정식판의 업데이트 대상에서 제외됩니다.

아래 설치 방법은 2.35 정식판 기준입니다. 최신 소스를 직접 빌드한 경우 [주변 도로·건물과 지도 설정](../phone-vision3d/docs/traffic-236.md), [내 차와 주변 차량 구분](../phone-vision3d/docs/traffic-2361.md), [위치 안정화와 지도 표시](../phone-vision3d/docs/traffic-2362.md), [차량 추적과 카메라 연동](../phone-vision3d/docs/traffic-2363.md), [가림과 차종 표시 개선](../phone-vision3d/docs/traffic-2364.md)을 참고하세요.

## 2.35 정식판

[APK 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/download/phone-v2.35/CarrotTM-2.35.apk) · [릴리스 및 체크섬](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.35) · [업데이트 방법과 주행기록 시험 결과](../phone-vision3d/docs/traffic-235.md)

- **2.32·2.33·2.34 정식판**에서 앱을 지우지 않고 업데이트합니다. 자동 확인은 성공 후 최대 12시간 동안 결과를 재사용합니다. 바로 확인하려면 정차 후 **설정 → 업데이트 확인**을 누르세요.
- **2.21 정식판이나 시험판**에서는 새 앱을 별도로 설치합니다. 기존 설정과 지도는 자동으로 옮겨지지 않습니다. 설치 후 앱을 열어 설정 하단의 **당근 TM 2.35**를 확인하세요.
- 정차 후 **설정 → 차종 구분 → 정밀**을 선택하면 승합차와 SUV의 추가 분석을 켤 수 있습니다. 기본값은 끄기입니다. 2.35는 기기 발열 상태와 처리 시간에 맞춰 분석 간격을 자동으로 조절합니다.
- 앱을 열거나 다시 화면에 띄우면 새 정식판이 있는지 확인합니다. 새 버전이 있으면 설정 아이콘에 점이 표시됩니다. 정차 후 **설정 → 2.35 받기 → 2.35 설치하기**를 누르세요. 설치 출처 허용을 요청하면 Android에서 당근 TM을 허용하고 돌아와 다시 설치를 누르세요. 마지막 설치 여부는 Android에서 확인합니다.

| 배포 항목 | 값 |
| --- | --- |
| Android 패키지 | `com.carrottm.nemesis` |
| 앱 버전 | `2.35` (versionCode 42) |
| APK SHA-256 | `46d4f2721e76764eb0c9a2dcec9f96864eed6adbd001124d92ba9a700057895e` |
| 정식 서명 인증서 SHA-256 | `2847b7d414f03845144d7d38851fed70384345bc6a3c4c5447be9b150499a0d9` |

## 설치와 콤마 연결

1. Android 8.0 이상 휴대폰에서 [2.35 APK](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/download/phone-v2.35/CarrotTM-2.35.apk)를 받아 엽니다. 설치 권한을 물으면 파일을 연 앱에 허용합니다.
2. `당근 TM`을 열고 `시뮬레이션 보기`로 화면을 확인합니다. 설정의 `내 차와 화면`에서 2021년식 싼타페 TM을 고릅니다.
3. 실시간으로 보려면 휴대폰 핫스팟에 콤마를 연결합니다. 앱이 콤마를 찾으면 선택합니다. 찾지 못하면 `IP 직접 입력`을 눌러 콤마에 표시되는 IP를 입력하고 `연결`을 누릅니다.

## 주행 중 앞쪽 지도 받기

1. 앱 설정의 풍경 항목에서 `지도`를 선택합니다.
2. `지도 연결·미리 받기 → 지도 소스 → 저장한 지도`를 선택하고 `콤마 위치로 구역 자동 전환`을 켭니다.
3. `주행 방향 지도 미리 받기`를 켭니다. 기본값은 꺼짐입니다. 켜면 속도에 따라 약 30초 앞의 빈 구역을 찾아 OpenStreetMap 조회 서버에 구역 좌표를 보냅니다. 자동 지도는 64 MiB까지 저장하며 자주 지난 구역을 우선 보관합니다. [요청 간격·저장 정책과 100 km/h 시험 결과](map-prefetch.md)를 참고하세요. 직접 받을 때는 `현재 위치 따라가기 → 구역 미리 받기`를 사용합니다.

## 확인한 범위

소스 빌드와 Node 테스트로 경로, 음성 안내 판정, 차로 추정과 정밀차선 후보 선택을 검증했습니다. Chromium에서 콤마 녹화를 재생해 경로, 차로 진단과 작은 창 화면도 확인했습니다. 갤럭시에서의 업데이트 설치와 실차 차로 추정은 확인 전입니다. [차로 진단 안내](../phone-vision3d/docs/lane-estimator.md) · [갤럭시 실주행 측정 방법](../phone-vision3d/docs/galaxy-performance.md)

휴대폰판 화면과 콤마 디코더, 지도 모듈, 시뮬레이션 자료는 [휴대폰 개발 폴더](../phone-vision3d/)에 있습니다.

---

## 이전 릴리스 기록

아래 내용은 각 버전을 공개한 시점의 안내입니다.

## 2.31 소스 릴리스

[2.31 소스 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.31) · [설정 사용법과 검증 결과](../phone-vision3d/docs/traffic-231.md)

버전 코드는 38입니다. 공개 설치 파일은 [2.21 정식판](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.21)입니다. 2.31을 빌드하면 정차 중 **설정 → 차종 구분 → 정밀** 한 곳에서 승합차와 SUV의 추가 분석을 선택할 수 있습니다. **설정 → 주변 차량**에서 배치도와 필터를 찾을 수 있습니다. 화면을 닫으면 주행 화면으로 돌아갑니다.

## 2.30 소스 릴리스

[2.30 소스 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.30) · [기능 사용법과 시험 결과](../phone-vision3d/docs/traffic-230.md)

버전 코드는 37입니다. 2.30은 소스만 공개하며 설치용 정식 APK는 2.21입니다. 차종 구분은 설정 → 표시에서 전방 영상·레이더 연동과 개인 차종 모델을 켜면 동작합니다. 배치도의 이동 궤적은 두 기능을 켜지 않아도 볼 수 있습니다.

## 2.29 소스 릴리스

[주변 차량 배치도 사용법과 검증 범위](../phone-vision3d/docs/traffic-229.md)를 참고하세요. 앱 버전 코드는 36입니다. 설치용 공개 APK는 아래 2.21 정식판 안내에서 받을 수 있습니다.

## 2.28 소스 릴리스

[2.28 소스 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.28) · [카메라와 레이더 설정, 주행기록 재생 결과](../phone-vision3d/docs/traffic-228.md)

2.28은 버전 코드 35의 소스를 제공합니다. 이 릴리스에는 휴대폰에 바로 설치할 정식 APK가 없습니다. 아래의 정식 APK 설치 안내는 2.21용입니다.

## 2.27 개인 시험판

[설치, 모델 구성과 검증 범위](../phone-vision3d/docs/traffic-227.md)를 먼저 읽어 주세요. 아래 내용은 이전 버전 기록입니다.

## 2.23 로컬 시험판

개인 검증용 APK의 이름은 **당근 TM 시험판**입니다. 동일한 서명의 2.22-test.1 시험판 위에 설치할 수 있습니다. 정식 앱과 저장 공간이 분리됩니다. 설정의 **표시 → 전방 영상으로 차종 구분 (실험)**을 켜면 작동합니다. [영상 시험 방법과 제한 사항](../phone-vision3d/docs/vehicle-types.md)

## 2.21 정식판

휴대폰에서 콤마를 연결하고 3D 경로와 회전 안내를 볼 수 있습니다. 정식판 2.20과 2.21-rc 계열 APK 위에 업데이트하면 저장한 지도와 설정을 유지할 수 있습니다. APK와 SHA-256 체크섬은 정식 릴리스에서 받습니다. [2.21 정식판 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.21)

| 배포 항목 | 값 |
| --- | --- |
| Android 패키지 | `com.carrotvision3d.stm` |
| 앱 버전 | `2.21` (versionCode 27) |
| APK SHA-256 | `5aa1dee1673bafb8fe13e0a2211ebf48df9d2310d7c4cfd4a62fae5ab7bf0314` |
| 휴대폰판 서명 인증서 SHA-256 | `f9013fbd8a558edb76acdced5156823b77b212ec3ebfa104f9a427af5cdcc80c` |
