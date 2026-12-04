# Android Auto에서 3D 도로 재생하기

**2.19-aa.1**은 갤럭시의 GPU로 그린 3D 지도를 차량 화면에 전달하는 경로를 시험하는 버전입니다. Android Auto에서 **당근 TM**을 선택하면 앱에 포함된 18초 주행 녹화를 반복합니다. 휴대폰에서는 기존 화면의 **지도 데모**가 같은 녹화와 지도를 사용합니다. 차량 화면에서의 실시간 콤마 주행과 경로 안내는 이후 검증 단계입니다.

## 어떤 화면이 열리나요?

휴대폰 앱에 등록한 AndroidX Car App Library의 `NavigationTemplate`이 지도 표면을 제공합니다. 앱은 그 표면에 연결한 전용 `VirtualDisplay`와 `Presentation`에서 WebView를 열어 차선, 경로, 건물과 싼타페를 그립니다. 지도 시점은 호스트가 알려 준 가시 영역에 맞추고, 주간·야간 색상은 호스트의 설정을 따릅니다. 차량에서 **녹화 재생 · 처음부터**를 누르면 녹화 시작점으로 이동합니다. [공식 지도 그리기 안내](https://developer.android.com/training/cars/apps/library/draw-maps)

차량용 WebView는 APK 안의 지도와 녹화를 읽습니다. 휴대폰 런처의 콤마 연결, 녹화 파일, 사용자 설정은 휴대폰 화면에서 사용할 수 있습니다.

## 시험하기

- **PC와 갤럭시**를 USB로 연결하면 Google의 Desktop Head Unit(DHU)으로 앱 검색과 화면 출력을 시험할 수 있습니다. 설치부터 첫 캡처, 실제 표시 FPS와 지연 측정까지 절차를 정리했습니다. [DHU 연결과 측정](DHU.md)
- **실제 차량**에서는 Android Auto가 신뢰하는 배포 경로가 필요합니다. Google은 Car App Library 앱을 차에서 시험할 때 Play 내부 테스트 등을 안내합니다. 개발자 설정의 ‘알 수 없는 소스’ 예외는 이 앱 유형에 적용되지 않습니다. 이번 시제품은 GitHub 시험 APK로 제공됩니다. [Google의 차량용 앱 테스트 안내](https://developer.android.com/training/cars/testing)
- 시제품은 기존 휴대폰판과 같은 패키지와 서명을 씁니다. Android가 버전 코드 22를 더 높은 버전으로 취급하므로 일반판 2.19(21)로 돌아가려고 앱을 삭제하면 휴대폰의 설정·녹화도 삭제됩니다. [빌드와 서명](BUILD.md)

## 검증 범위

AndroidX 테스트 호스트로 앱 검색, 권한 선언, 화면 수명 주기와 지도 표면 콜백을 검사합니다. 웹 테스트는 가시 영역의 픽셀 환산, 동일 녹화의 탐색·반복, 시작 시점의 차량 화면 분리를 검사합니다. 별도의 Chromium 비교는 휴대폰 화면과 투사 화면이 같은 지도와 녹화를 그릴 때의 WebGL 제출 FPS를 측정합니다. 실제 갤럭시 GPU와 차량 디스플레이까지 포함한 수치는 기기 연결 후 측정합니다. [Chromium 비교 스크립트](tests/webgl-comparison.cjs) · [Android 테스트 및 빌드](BUILD.md)
