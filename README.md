# 당근 TM · 안드로이드 휴대폰용

> **휴대폰판 2.31 소스 릴리스** · [새 설정과 주행기록 시험 결과](phone-vision3d/docs/traffic-231.md) · [소스 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.31) · [빌드 안내](phone-vision3d/BUILD.md)
>
> 설정 첫 화면에서 **차종 구분**과 **화면 테마**를 바꿀 수 있습니다. 정차 후 **차종 구분 → 정밀**을 선택하면 콤마 전방 영상에서 승합차와 SUV를 한 번 더 구분합니다. 차종 추정은 실험 기능입니다.
>
> 2.31에는 서명된 정식 APK가 없습니다. 아래 설치 링크는 기존 2.21 정식판입니다.

갤럭시 등 Android 8.0 이상 휴대폰을 2021년식 더 뉴 싼타페 TM의 3D 주행 화면으로 사용합니다. 휴대폰이 콤마에서 차선과 차량 관측값을 직접 받고, 주행 방향의 지도 풍경을 내려받아 표시합니다.

**[휴대폰용 2.21 정식판 다운로드](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.21)** · [설치·콤마 연결·지도 설정](docs/phone-vision3d.md)

앱을 열고 **시뮬레이션 보기**를 누르면 차에 가지 않아도 화면을 확인할 수 있습니다. 실시간 주행에서는 휴대폰 핫스팟에 콤마를 연결합니다.

## 개발

`main`은 휴대폰 앱 개발용입니다. 2.18에서 복원한 WebGL 화면과 Android 호스트는 [휴대폰판 프로젝트](phone-vision3d/)에 있습니다. 시험 빌드는 로컬에서 검증하고 GitHub에는 정식판만 공개합니다. [빌드·서명 방법](phone-vision3d/BUILD.md) · [변경 이력](CHANGELOG.md)

## 네메시스 참고 자료

헤드유닛용 앱 개발은 종료했습니다. 과거의 순정 내비 수신, 정밀차선 맞춤, 주행 기록·재생 구현과 테스트는 보관 브랜치에 있습니다. [소스·문서 보관본](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/tree/archive/nemesis) · [마지막 정식판 2.12.3](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.3) · [정밀차선 시험판 2.13.0-rc.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.13.0-rc.1)
