# 휴대폰판 개발

휴대폰판 2.18 APK에서 주행 화면을 읽을 수 있는 ES 모듈로 복원했습니다. 기존 Vite 프로젝트는 확보하지 못했습니다. 새 기능은 이 트리의 Java와 웹 소스에서 개발하고 테스트합니다. [복원 범위와 출처](SOURCE.md) · [Android APK 빌드와 서명](BUILD.md)

| 위치 | 역할 |
| --- | --- |
| `www/assets/drive-app.js` | 실시간·재생 입력, 주행 장면과 카메라, 설정 화면 연결 |
| `www/assets/compact-decoder.js` | 앱에 포함된 콤마 패킷 디코더 |
| `www/assets/map-network.js`, `map-scenery.js` | 지도 요청·저장과 풍경 표시 |
| `www/assets/three-runtime.js`, `wake-runtime.js` | 분리한 렌더링·화면 유지 라이브러리 |
| `www/models/`, `www/demo/` | 차량 모델과 주행 데모 |
| `android/` | WebView 호스트, 파일 선택, 콤마 검색, 네이티브 지도 요청 |
| `tests/` | Node.js로 실행하는 휴대폰 회귀 시험 |

저장소 루트에서 `node --test phone-vision3d/tests/*.test.mjs`로 회귀 시험을 실행할 수 있습니다.

자동 시점의 조작법과 검증 방법은 [주행 자동 시점](auto-camera.md)에 있습니다.

Android Auto 시제품에서는 갤럭시가 그리는 3D 녹화 지도를 차량용 표면에 투사합니다. [시제품 설치 조건과 DHU 시험](android-auto/README.md)

## 로컬 시뮬레이션

저장소 루트에서 다음 명령을 실행합니다.

```sh
python3 -m http.server --bind 127.0.0.1 --directory phone-vision3d/www 8080
```

WebGL 2 지원 브라우저에서 [싼타페 시뮬레이션](http://127.0.0.1:8080/?src=sim&ego=santafe-tm-2021&scenery=map)을 엽니다. 콤마 연결과 Android 지도 요청 경로를 시험하려면 휴대폰에 APK를 설치합니다. [휴대폰 설치 안내](../docs/phone-vision3d.md)

Android 호스트 전체와 웹 자산을 함께 빌드하는 명령과 서명 확인 방법은 [휴대폰 APK 빌드 안내](BUILD.md)에 있습니다.
