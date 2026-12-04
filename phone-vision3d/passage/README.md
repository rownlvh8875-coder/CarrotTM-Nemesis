# 터널 위치 추정과 3D 표시

휴대폰판은 `archive/nemesis`의 커밋 `ed8a290406199c1bbd1f251bcd06d5dbd12d5a5e`에서 가져온 `Scenery.java`와 `SceneryProjector.java`를 TeaVM으로 자바스크립트에 컴파일한다. 두 파일의 원본 경로는 `app/src/main/java/kr/carrot/tmwidget/`이다. `PhonePassage.java`는 WebView에 필요한 좌표·표시 속성을 내보낸다. 생성물에는 Apache 2.0 라이선스의 TeaVM 0.12.3 런타임과 표준 라이브러리 코드가 포함된다. [라이선스](../www/assets/licenses/teavm-apache-2.0.txt)

## 지도 준비

설정 → 화면 → 배경 장식에서 지도 모드를 선택하고 ‘OpenStreetMap으로 미리 받기’의 중심과 반경을 정해 **구역 미리 받기**를 누른다. 2.18에서 저장한 구역에는 건물과 보도만 들어 있다. 터널을 포함하려면 같은 중심과 반경으로 다시 받거나 **지도 파일 열기**에서 차량용 도로 태그와 선 좌표를 담은 GeoJSON을 가져온다. 브이월드 건물 데이터에는 터널 중심선이 없다.

OSM 도로 등급과 `tunnel=yes`, `tunnel=building_passage`, `cutting=yes`를 확인한다. 이름은 `tunnel:name:ko`, `tunnel:name`, `name:ko`, `name` 순으로 선택한다. 유효한 이름에 ‘지하차도’가 있으면 지하차도로 분류한다. 도로 폭과 차로 수는 검증된 태그가 있을 때 사용한다. 차로 수는 3D 단면을 그릴 때의 폭 추정에만 쓰인다.

## 화면 동작

주행 방향과 중심선이 일치하면 입구·출구가 남은 거리와 함께 나타난다. 벽과 입구 상부 구조물은 차, 경로, 주변 차량이 보이도록 단면으로 그린다. 터널 안에서 확인된 위치가 끊기면 최근 `carState.vEgo` 수신값 사이의 사다리꼴 적분 거리로 같은 도로를 따라간다. 신뢰할 수 있는 `livePose` 회전 속도가 있을 때만 방향을 보정한다. 정차 중 위치는 그대로 유지한다. 연결된 양방향 구간과 곡선은 도로를 따라 투영한다. 가까워진 주변 지도 요소도 함께 배치한다.

속도를 잃거나 속도 연속성이 깨지면 마지막 위치를 고정한다. 출구를 50 m 넘으면 같은 고정 상태가 되며 표시 불투명도는 최대 0.38이다. 위치가 돌아오면 500 ms 동안 보정한다. 이때 내부 위치, 입구까지의 접근, 출구 이후, 병행 도로의 모호한 매칭은 구분된다. 진입 전, 절개지, 시뮬레이션에서는 신호 손실만으로 터널 안의 위치를 새로 추정하지 않는다. 위치 제공자가 바뀌거나 캐시가 갱신될 때 독립적인 내비 위치로 확인한 터널은 콤마의 보간 좌표만으로 해제하지 않는다.

## 생성 및 검증

JDK 17 이상과 Maven 3.9, Node.js 22 이상이 필요하다. 저장소 루트에서 실행한다.

```sh
mvn -f phone-vision3d/passage/pom.xml clean process-classes
node --test phone-vision3d/tests/passage.test.mjs
```

휴대폰 APK는 저장소의 `www/assets/generated/passage.js`를 그대로 포함한다. Java 소스를 바꿀 때 생성물도 갱신한다. 테스트는 Java 기준 사례의 1.5 km 터널에서 90초간 전진·역방향 이동, 구간 연결, 곡선, 속도 단절, 50 m 한계, 복귀 보정과 실제 Three.js 벽·주변 지형을 검사한다.
