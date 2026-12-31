# 당근 TM · 안드로이드 휴대폰용

> **당근 TM 2.44.0 정식판** · [APK 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/download/phone-v2.44.0/CarrotTM-2.44.0.apk) · [바뀐 주행 화면과 확인한 범위](phone-vision3d/docs/fsd-view-2440.md) · [빌드와 서명](phone-vision3d/BUILD.md)
>
> 2.32~2.43.0 정식판에서 바로 업데이트할 수 있습니다. 정차 후 **화면을 길게 눌러 → 업데이트 확인**을 누르세요(2.36.12 이하는 **설정 → 업데이트 확인**). 2.21과 시험판 사용자는 정식 APK를 별도로 설치합니다.

갤럭시 등 Android 8.0 이상 휴대폰을 2021년식 더 뉴 싼타페 TM의 3D 주행 화면으로 사용합니다. 휴대폰이 콤마에서 차선과 차량 관측값을 직접 받고, 주변 도로와 건물 정보를 내려받아 표시합니다. 이때 현재 구역 좌표를 100 m 단위로 지도 서버에 보내며, 정차 중 화면을 길게 눌러 끌 수 있습니다.

**[2.44.0 정식판과 SHA-256](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.44.0)** · [설치·콤마 연결·지도 설정](docs/phone-vision3d.md)

앱을 열고 **시뮬레이션 보기**를 누르면 차에 가지 않아도 화면을 확인할 수 있습니다. 실시간 주행에서는 휴대폰 핫스팟에 콤마를 연결하면 앱이 자동으로 찾아 연결합니다.

## 개발

**[2.44.0 정밀 차선 상태 확인](phone-vision3d/docs/fsd-view-2440.md)** · 화면을 길게 누르면 정밀 차선이 적용됐는지 볼 수 있습니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.43.0 정밀 차선 자동 적용](phone-vision3d/docs/fsd-view-2430.md)** · 설정을 바꾸지 않아도 정밀 차선이 켜집니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.42.0 정밀 차선 구간 추가](phone-vision3d/docs/fsd-view-2420.md)** · 정밀 차선 구간을 파일로 추가하고, 내비 없이 콤마 GPS로 맞춥니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.41.0 건물과 빛](phone-vision3d/docs/fsd-view-2410.md)** · 건물 창문과 그림자, 야간 전조등을 넣고 신호 교차로와 차로 화살표를 표시합니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.40.0 고가도로와 진출입로](phone-vision3d/docs/fsd-view-2400.md)** · 고가도로를 높이대로 그리고, 진출로·합류·교차로를 미리 알려 줍니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.39.0 차로 번호와 주행 기록](phone-vision3d/docs/fsd-view-2390.md)** · 내 차로 번호와 터널 정보를 표시하고, 레이더가 잡은 나머지 움직이는 차와 주행 기록을 넣었습니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.38.0 시뮬레이션과 도로 그래픽](phone-vision3d/docs/fsd-view-2380.md)** · 시뮬레이션을 언제든 켜고 끌 수 있고, 도로와 주행 경로, 사각지대 표시를 새로 그렸습니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.37.1 새 3D 주행 화면](phone-vision3d/docs/fsd-view-2371.md)** · 주행 화면을 새로 그리고, 콤마 자동 연결과 카메라 인식(차종, 보행자, 이륜차)을 넣었습니다. 실제 휴대폰과 콤마에서는 확인하지 않았습니다.

**[2.36.12 주행 화면과 그래픽](phone-vision3d/docs/drive-screen.md)** · 속도와 앞차 거리를 크게 표시하고, 정차 중 도로와 건물이 흔들리던 문제를 고쳤습니다. 실제 휴대폰에서의 가독성, 프레임률과 발열은 미확인입니다.

**[2.36.11 새 당근웹 연결](phone-vision3d/docs/carrot-web-23611.md)** · 최신 carrot-wip의 새 당근웹을 쓰는 콤마에 연결되지 않던 문제를 고쳤습니다. 실제 휴대폰과 콤마에서 연결을 확인했습니다. 새 당근웹에서는 전방 영상을 받지 못해 카메라 차종 구분이 동작하지 않습니다.

**[2.36.10 내 차 모델](phone-vision3d/docs/traffic-23610.md)** · 내 차와 미리보기에서 더 뉴 싼타페 TM 2021의 문과 뒷부분이 울퉁불퉁해 보이던 음영을 고쳤습니다. 주변 SUV와 다른 차량은 각 차종의 기존 모델로 표시합니다.

**[2.36.8 차종 표시 검증](phone-vision3d/docs/traffic-2368.md)** · 차폭이 좁은 박스형 차량과 화물차로 번갈아 검출되는 SUV를 연속 관측으로 구분합니다. 별도 평가 46구간의 결과와 야간 SUV, 빈 도로에서 남은 문제를 정리했습니다.

**[2.36.7 시험판 개발 기록](phone-vision3d/docs/traffic-2367.md)** · 앞차가 교체될 때 이전 차종이 넘어가는 현상과 정차 중 빈 공간에 그려지는 차체를 줄였습니다. 주행일을 나눠 추가 학습 후보와 기존 모델을 비교하고, 센서·영상 결과를 재생하는 도구를 추가했습니다.

**[2.36.5 시험판 개발 기록](phone-vision3d/docs/traffic-2365.md)** · 멀어지는 SUV와 가까운 승합차의 차종 유지, 지연된 영상 처리, 지도 도로 폭과 3D 표시를 개선했습니다. 추가 학습 후보는 별도 주행에서 차종 전환이 늘어 기존 모델을 유지했습니다.

2.36.8부터 정식판에는 [주변 도로·건물과 지도 설정](phone-vision3d/docs/traffic-236.md), [싼타페 TM과 주변 차종별 표시](phone-vision3d/docs/traffic-2361.md), [위치 안정화와 지도 표시 개선](phone-vision3d/docs/traffic-2362.md), [차량 추적과 카메라 연동 개선](phone-vision3d/docs/traffic-2363.md), [가림과 차종 표시 개선](phone-vision3d/docs/traffic-2364.md)이 들어 있습니다.

`main`은 휴대폰 앱 개발용입니다. 2.18에서 복원한 WebGL 화면과 Android 호스트는 [휴대폰판 프로젝트](phone-vision3d/)에 있습니다. 시험 빌드는 로컬에서 검증하고 GitHub에는 정식판만 공개합니다. [빌드·서명 방법](phone-vision3d/BUILD.md) · [변경 이력](CHANGELOG.md)

## 네메시스 참고 자료

헤드유닛용 앱 개발은 종료했습니다. 과거의 순정 내비 수신, 정밀차선 맞춤, 주행 기록·재생 구현과 테스트는 보관 브랜치에 있습니다. [소스·문서 보관본](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/tree/archive/nemesis) · [마지막 정식판 2.12.3](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.3) · [정밀차선 시험판 2.13.0-rc.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.13.0-rc.1)
