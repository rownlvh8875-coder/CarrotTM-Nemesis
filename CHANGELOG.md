# 휴대폰판 변경 이력

## [2.21](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.21)

- 콤마 경로를 3D 도로 위에 그립니다. 회전 접근 거리 막대, 노면 화살표, 자동 시점을 같은 안내에 연결했습니다. [데이터 형식과 검증](phone-vision3d/docs/carrot-route.md)
- 한국어 회전·단속·과속 음성 안내와 음량을 설정에서 조절할 수 있습니다. 안내 중에는 Android에 음악 볼륨을 잠시 낮추도록 요청합니다.
- Android 화면 속 화면으로 다른 앱 위에 3D 주행 화면을 띄울 수 있습니다. 작은 창에서의 음성 안내는 별도 옵션입니다.
- 콤마의 차선·도로 가장자리·레이더와 내비 차로 수로 전체 차로와 현재 차로를 추정합니다. 설정과 디버그에 추정값과 신뢰도를 표시하며, 정밀차선 실험을 켜면 같은 도로에 속한 후보를 추리는 데 활용합니다. [차로 추정 입력과 검증](phone-vision3d/docs/lane-estimator.md)
- 설정과 디버그에 콤마 경로의 수신·형식 불일치·만료 횟수와 정밀차선의 맞춤·복수 후보·형상 불일치·입력 대기 횟수를 표시합니다.

## [2.20](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.20)

- Android 호스트와 WebGL 화면을 소스에서 빌드하고, 콤마 패킷을 앱에 포함된 디코더로 읽습니다. WebView 렌더러가 종료되면 앱에서 주행 화면을 다시 열 수 있습니다.
- 실제 그리기 FPS와 Android 발열 단계를 표시합니다. 발열에 따라 해상도, 목표 FPS와 그래픽 세부 표현을 조정합니다.
- 차선 관측의 신뢰도가 흔들릴 때 깜빡임을 줄이고, 길가의 정지 레이더 표적이 차량으로 표시되는 경우를 줄였습니다.
- 속도와 도로 곡률에 추격 카메라가 반응합니다. 지도에서 확인된 터널에서 GPS가 잠시 끊기면 차량 속도로 위치를 이어 그리고 GPS가 복귀하면 보정합니다.
- 차량 속도에 따라 앞쪽 지도 구역을 미리 요청합니다. 자동 지도는 64 MiB까지 저장하고 자주 지나는 구역을 우선 보관합니다.
- 휴대폰 단독판을 배포합니다. 정밀차선과 Android Auto 투사는 별도 시험 기능입니다. [설치 안내](docs/phone-vision3d.md)

## [2.18](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.18)

- 콤마 위치와 진행 방향을 따라 다음 OpenStreetMap 구역을 미리 받고 휴대폰에 최대 8개까지 자동 보관합니다. 저장한 구역에서는 오프라인으로 지도 풍경을 표시합니다.
- 버전별 APK와 SHA-256, 2.16에서 업데이트하는 방법을 공개했습니다. [설치 안내](docs/phone-vision3d.md)

헤드유닛용 버전의 변경 사항은 [네메시스 보관 이력](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/blob/archive/nemesis/CHANGELOG.md)에서 확인할 수 있습니다.
