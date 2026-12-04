# 휴대폰 2.19 통합 시험판

Android 8 이상에서 사용하는 당근 TM 휴대폰용 시험 APK입니다. 소스는 [통합 시험 커밋](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/commit/d56f9ed095cee68ae0da585e308e67c312c8beae)입니다. 기존 2.18 앱을 설치한 상태에서 APK를 열면 같은 패키지에 업데이트됩니다. 앱의 WebGL 화면에는 WebGL 2를 지원하는 최신 Android 시스템 WebView가 필요합니다. 정식 배포본 링크는 [2.18 릴리스](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.18)에 있습니다.

Android WebView의 렌더러가 종료되면 앱에서 복구 안내를 표시합니다. ‘주행 화면 다시 열기’로 WebView를 다시 시작할 수 있습니다.

지도 미리 받기는 설정에서 켤 수 있습니다. FPS, 발열 단계와 적용 화질은 **설정 → 화면 → 그래픽 품질**에서 확인합니다. [30분 갤럭시 측정 방법](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/blob/d56f9ed095cee68ae0da585e308e67c312c8beae/phone-vision3d/docs/galaxy-performance.md)

**판교JC–조남JC 정밀차선 (실험)**은 기본으로 꺼져 있습니다. 정차 중 설정에서 켠 뒤 ‘녹화 파일 열기’로 동봉한 합성 녹화 파일을 열면 측량 도색이 나타나고, 카메라와 지도 형상이 달라지는 후반부에는 콤마 차선으로 돌아갑니다. [실험 설명](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/blob/d56f9ed095cee68ae0da585e308e67c312c8beae/docs/phone-hd-lanes.md)

패키지 com.carrotvision3d.stm, versionCode 21. 휴대폰 서명 인증서 SHA-256은 `f9013fbd8a558edb76acdced5156823b77b212ec3ebfa104f9a427af5cdcc80c`입니다.

## 기기 시험 결과

Android 15 x86_64 에뮬레이터에서 정식 2.18 위에 이 APK를 설치했습니다. 앱의 UID와 최초 설치 시각이 유지됐습니다. 이 에뮬레이터의 WebView 124 렌더러가 실행 중 종료돼 네이티브 앱에서 시뮬레이션 한 프레임을 확인하지 못했습니다. 호스트 프로세스는 살아 있었습니다. 아래 두 장면은 배포 APK에 들어 있는 웹 자산을 데스크톱 Chromium WebGL 2에서 실행해 확인한 결과입니다. 실제 갤럭시의 30분 주행 FPS·발열 및 현장 정밀차선 맞춤률은 미측정입니다.

## 합성 주행 화면

왼쪽에서는 전방 2~30m의 측량 경계와 카메라가 맞습니다. 오른쪽에서는 입력 차선이 휘어져 맞춤이 풀리고 카메라 관측을 표시합니다.

| 지도 맞춤 | 콤마 차선 복귀 |
| --- | --- |
| ![맞춤이 확인된 도색](hd-match.png) | ![형상이 달라진 뒤 카메라 차선](hd-fallback.png) |
