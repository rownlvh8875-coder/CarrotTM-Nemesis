# 휴대폰판 개발

`www/`는 휴대폰용 2.18 APK의 `assets/www/`를 그대로 옮긴 디렉터리입니다. 브라우저에서 동작하는 주행 화면은 여기서 수정할 수 있습니다.

| 위치 | 내용 |
| --- | --- |
| `www/index.html`, `www/assets/index-*.js`, `www/assets/index-*.css` | 화면과 배포용 WebGL 번들 |
| `www/assets/vision_compact-*.js` | 콤마 실시간 패킷 디코더 |
| `www/assets/map-network.js`, `www/assets/map-scenery.js` | 위치에 따른 지도 요청·저장 및 풍경 표시 |
| `www/models/`, `www/demo/` | 싼타페를 포함한 3D 모델과 시뮬레이션 자료 |
| `android/com/carrotvision3d/app/MapGateway.java` | Android WebView에서 브이월드·OpenStreetMap 요청을 처리하는 네이티브 코드 |

## 로컬 시뮬레이션

저장소 루트에서 다음 명령을 실행합니다.

```sh
python3 -m http.server --bind 127.0.0.1 --directory phone-vision3d/www 8080
```

WebGL 2 지원 브라우저에서 [싼타페 시뮬레이션](http://127.0.0.1:8080/?src=sim&ego=santafe-tm-2021&scenery=map)을 엽니다. 콤마 연결과 Android 지도 요청 경로를 시험하려면 휴대폰에 APK를 설치합니다. [휴대폰 설치 안내](../docs/phone-vision3d.md)

현재 확보한 네이티브 소스는 지도 요청 모듈입니다. Android 호스트 전체를 소스에서 빌드하는 프로젝트는 복원 전이며, 2.18을 설치할 때는 배포된 서명 APK를 사용합니다.
