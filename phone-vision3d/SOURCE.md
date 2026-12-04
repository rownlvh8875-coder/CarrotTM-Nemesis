# 휴대폰판 소스 기준

원래 프런트엔드 프로젝트와 소스맵을 확보하지 못해 공개한 휴대폰 APK 2.18을 복원 기준으로 삼았습니다. 2.18 원본은 태그 `phone-v2.18`의 릴리스에서 받을 수 있습니다.

`www/assets/drive-app.js`는 배포본의 앱 로직을 ES 모듈로 분리하고 구문 단위로 포맷한 편집용 소스입니다. 일부 지역 변수 이름은 배포본의 축약형입니다. 같은 파일 안에 묶여 있던 Three.js와 GLTF 로더는 `three-runtime.js`, 화면 꺼짐 방지 라이브러리는 `wake-runtime.js`에 있습니다. 지도와 주행 효과는 각각 독립 모듈에서 수정합니다. 브라우저와 Android WebView 모두 같은 엔트리를 실행합니다.

`compact-decoder.js`는 실차 후보 CarrotPilot 브랜치의 디코더 소스에서 가져왔습니다. 차속, 레이더, 차선과 내비 데이터는 콤마에서 받고 디코더 코드는 앱에 함께 배포합니다. 이전 프레임에서 생략된 뒤쪽 필드는 송신기와 같은 규칙으로 읽습니다. [송신 측 디코더](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/web/js/realtime/vision_compact.js) · [라이선스](www/assets/licenses/openpilot.txt)

복원한 렌더링 라이브러리는 Three.js r187이고, 화면 유지 모듈에는 NoSleep.js가 들어 있습니다. 공개 라이선스 사본도 APK에 포함합니다. [Three.js r187](https://github.com/mrdoob/three.js/blob/r187/LICENSE) · [NoSleep.js](https://github.com/richtr/NoSleep.js/blob/master/LICENSE)
