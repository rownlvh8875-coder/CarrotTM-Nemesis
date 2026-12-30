# 당근 TM · 안드로이드 휴대폰용

> **당근 TM 2.32 정식판** · [APK 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/download/phone-v2.32/CarrotTM-2.32.apk) · [업데이트와 차량 표시 시험](phone-vision3d/docs/traffic-232.md) · [빌드와 서명](phone-vision3d/BUILD.md)
>
> 새 앱으로 한 번 설치하면 다음 정식판부터 앱에서 업데이트를 확인할 수 있습니다. 이전 정식판·시험판과 함께 설치되며 설정과 지도는 따로 저장됩니다. 정차 후 설정에서 **차종 구분 → 정밀**을 선택하면 승합차와 SUV를 한 번 더 구분합니다.

갤럭시 등 Android 8.0 이상 휴대폰을 2021년식 더 뉴 싼타페 TM의 3D 주행 화면으로 사용합니다. 휴대폰이 콤마에서 차선과 차량 관측값을 직접 받고, 주행 방향의 지도 풍경을 내려받아 표시합니다.

**[2.32 정식판과 SHA-256](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.32)** · [설치·콤마 연결·지도 설정](docs/phone-vision3d.md)

앱을 열고 **시뮬레이션 보기**를 누르면 차에 가지 않아도 화면을 확인할 수 있습니다. 실시간 주행에서는 휴대폰 핫스팟에 콤마를 연결합니다.

## 개발

`main`은 휴대폰 앱 개발용입니다. 2.18에서 복원한 WebGL 화면과 Android 호스트는 [휴대폰판 프로젝트](phone-vision3d/)에 있습니다. 시험 빌드는 로컬에서 검증하고 GitHub에는 정식판만 공개합니다. [빌드·서명 방법](phone-vision3d/BUILD.md) · [변경 이력](CHANGELOG.md)

## 네메시스 참고 자료

헤드유닛용 앱 개발은 종료했습니다. 과거의 순정 내비 수신, 정밀차선 맞춤, 주행 기록·재생 구현과 테스트는 보관 브랜치에 있습니다. [소스·문서 보관본](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/tree/archive/nemesis) · [마지막 정식판 2.12.3](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.3) · [정밀차선 시험판 2.13.0-rc.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.13.0-rc.1)
