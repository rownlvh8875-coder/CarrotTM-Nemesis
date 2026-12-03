# 당근 TM 3D 내비

2021년형 더 뉴 싼타페 TM의 네메시스용 전체화면 내비 표시 앱입니다. 순정 내비에서 설정한 목적지의 다음 회전, 거리와 추천 차로를 3D 주행 장면 위에서 확인할 수 있습니다. CarrotNavi로 들어온 내비 안내와 콤마의 도로 관측 데이터를 사용합니다.

[최신 버전과 설치 ZIP](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/latest) · [설치·조작·실차 검증 순서](docs/작업순서.md) · [변경 이력](CHANGELOG.md)

[![2.11.0 주행 기록 재생 화면 (1024×600)](docs/previews/2.11/replay-1x.png)](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.11.0)

**실차 진단 시험판 rc.9**은 화면과 3D 뷰의 픽셀 크기, 밀도, 메모리와 캐시 사용량을 설정에서 확인하고 USB 진단 묶음에 담을 수 있습니다. [시험판 설치 ZIP](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.9) · [2시간 주행 결과](docs/validation/rc9-soak.md) · [정식판으로 되돌리기](docs/rollback.md)

**긴 터널 시험판 rc.8**은 터널 안에서 순정 내비 위치 수신이 끊긴 시간을 기록합니다. [시험판 설치 ZIP](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.8) · [터널 표시와 실차 확인 방법](docs/tunnel-position.md)

**주행감 시험판 rc.7**에서 점선 차선, 길가 반사기둥, 자차 기울기, 경로 위 빛을 개별로 켜고 끌 수 있습니다. [USB 설치본](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.7) · [정차와 30·60·100km/h 비교 영상](docs/previews/2.12/motion/sequence.mp4) · [기능별 FPS와 측정 방법](docs/motion-performance.md)

**실차 수신 시험판 rc.6**은 콤마의 오픈파일럿 상태, 외부 GPS, 종방향 계획, 차량 자세를 구독합니다. 정차 후 **설정 → 내비 수신 기록 → 현재 실차 수신**에서 서비스별 수신 상태와 오픈파일럿 작동 여부, GPS 위치 확정 여부·수평 정확도를 볼 수 있습니다. 원본 기록을 보존한 뒤 위치 제거로 내보내면 PC에서도 한 주행의 값을 확인할 수 있습니다. [시험판 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.6) · [합성 입력 진단 화면](docs/previews/2.12/compact-survey.png) · [송신 형식과 판독 기준](docs/compact-service-survey.md) · [같은 주행에서 측정한 FPS와 수신량](docs/compact-service-benchmark.md)

## 화면과 데이터

- 앱 메뉴의 `당근 TM 3D 내비`에서 전체화면이 바로 열립니다. 한 손가락으로 회전하고 두 손가락으로 확대·축소합니다. `기본 시점`에서는 내 차가 화면 아래쪽에 배치되어 전방 도로가 넓게 보입니다. 확대하거나 위에서 보는 각도에서는 화면 중앙 쪽으로 시점을 옮깁니다. 하단 버튼과 도움말은 입력이 없으면 5초 뒤 숨고, 화면을 누르면 다시 나타납니다.
- `설정 → 자동 시점`은 기본으로 켜져 있습니다. 30km/h 이하에서는 낮고 가까운 시점, 80km/h 이상에서는 높고 먼 시점을 사용하며 그 사이에서는 5km/h 간격으로 목표 시점을 바꾸고 부드럽게 이동합니다. 다음 구간의 중심 속도에 닿을 때까지 목표를 유지하므로 정속 주행 중의 작은 차속 변동에는 시점이 흔들리지 않습니다. 300m 이내에 좌우 회전·분기 안내가 있으면 남은 거리에 따라 카메라를 서서히 낮추고 안내 방향으로 돌립니다. 20m 이내에서 최대 하향 각도는 8°, 회전 각도는 15°입니다. 회전을 지나거나 안내가 끊기면 5초 안에 속도에 맞는 시점으로 돌아옵니다. 드래그·핀치를 마치거나 TUNE 노브로 시점을 바꾸면 수동 시점을 10초간 유지합니다.
- 왼쪽 카드에서 다음 회전과 거리를 크게 표시합니다. 회전 거리와 5m 이내로 겹치는 교차로·신호 거리는 한 번만 표시합니다. 첫 회전이 300m 이내면 거리 막대와 다다음 안내가 표시됩니다. 다다음 거리는 첫 회전 이후 기준입니다. 콤마의 관측 경로가 회전 지점까지 이어지면 그 위에 3D 화살표를 표시합니다.
- 차로 정보가 있으면 한 줄의 차로 그림을 표시합니다. 강조된 칸은 추천 차로이고 점은 관측으로 확인한 내 차로 추정치입니다. 안내 차로 수와 현 도로 차로 수가 맞아야 같은 그림에 점을 표시합니다.
- 내 차로와 바로 옆 추천 차로의 경계가 확인되면, 그 차로를 도로 위에서 옅은 파란색과 방향 화살표로 표시합니다. 두 차로 이상 떨어진 추천이나 경계가 불확실한 경우에는 카드의 차로 그림으로 안내합니다.
- 목적지까지의 남은 거리와 예상 시간은 콤마 안내를 사용하며, 호환되는 순정 내비 안내가 비어 있는 항목을 보완합니다. 안내 종료 또는 경로 이탈 시 요약이 사라집니다.
- 순정 내비에 목적지를 설정하고 CarrotNavi가 안내를 수신하면 `길안내 수신`이 표시됩니다. 안내가 잠깐 끊기면 `수신 지연 · 마지막 안내`를 붙이고 직전 카드와 거리를 흐리게 고정합니다. 3초 안에 새 안내를 받으면 바로 복구하며, 끊김이 이어지면 `안내 신호 없음`을 표시합니다. 콤마가 경로 이탈을 알리면 `경로 이탈`이 즉시 표시됩니다. 목적지 코드 201을 받으면 `목적지 접근`과 수신 가능한 목적지 이름을 표시합니다. 목적지 검색, 경로 계산, 음성은 순정 내비에서 담당합니다.
- `설정 → 미니멀 테마`를 켜면 회색조 도로에 차 폭 정도의 파란 띠가 표시되고, 상단 상태·속도와 하단 조작 버튼은 회색 패널로 표시됩니다. 안내 카드도 더 작게 표시됩니다. 기본 클래식 테마의 청록색 선과 미니멀 테마의 파란 띠는 모두 **콤마가 관측한 전방 경로**입니다. 순정 내비 안내는 상단 카드에 별도로 표시되며, 안내 위치가 관측 범위에 들어오면 교차로와 신호 표식을 표시할 수 있습니다. 수신되는 내비 데이터에 따라 추천 차로, 교차로 거리와 실제 신호 색이 채워집니다.
- CarrotNavi 자동 연결은 GRT 브리지에서 콤마 주소를 가져옵니다. 수동 연결에서도 GRT 브리지가 최신 순정 내비 패킷을 쓰면 안내를 보완합니다. `설정 → 내비 수신 기록`에서 최근 수신 항목을 볼 수 있습니다. 기록에는 수신 여부와 시각이 저장됩니다.
- GRT 1.3.7은 두 방면 이름 필드를 빈 값으로 초기화해 내보냅니다. 앱은 이름이 들어온 경우에 표시합니다. 브리지는 다다음 방향을 OSRM으로 추정하기도 하므로 `이후 참고`로 표시합니다. 유형 `51`의 표기는 `다음 안내`입니다. 다다음 회전 종류와 거리를 우선 표시하며, 장소 이름은 한 줄에 들어갈 때 표시합니다. 브리지 상태 파일의 전체 경로 정보는 점 개수와 상태입니다. [GRT 1.3.7 브리지 소스](https://github.com/GRT47/HKG_5W_CarrotNavi/blob/41d793699f306be79659ffb47e8042b7af973b3c/package_carrotnavi_bridge/src_java/com/hkg/carrotbridge/CarrotBridgeMain.java)
- `주변 풍경 표시`를 켜면 저장한 OpenStreetMap 구역의 건물, 나무, 숲을 현재 위치·방향에 맞춰 표시합니다. 한 번에 약 600 × 600m, 최근 5곳을 저장합니다. 서울시청 예제는 USB의 `HMGAPI/maps/`에서 선택한 후 해당 구역에서 사용할 수 있습니다. [지도 저작권·라이선스](https://www.openstreetmap.org/copyright)
- 주행 중 자동으로 풍경을 받으려면 Android 8 이상 휴대폰에서 핫스팟과 `당근 TM 풍경 공유 → 지도 공유 시작`을 켭니다. 차량의 `설정 → 오프라인 풍경 지도 → 휴대폰 지도 공급 연결`에서 8자리 코드를 저장하면 자동 수신이 켜집니다. 차량과 콤마를 같은 핫스팟에 연결합니다. 자동 주소가 맞지 않으면 휴대폰에 표시된 핫스팟 IPv4 주소를 입력합니다. [설치와 확인](docs/작업순서.md#주행-중-풍경-지도)
- 주행 중 받은 구역은 헤드유닛의 앱 전용 저장 공간에 최대 256곳·24 MiB까지 보관합니다. 재시작 후에도 최근 7일 안에 받은 구역은 저장본을 씁니다. 7일이 지난 구역은 재방문하면 먼저 표시하고 서버에 갱신을 요청합니다. 용량이나 개수 한도에 닿으면 가장 오래 사용하지 않은 구역부터 정리합니다. 수동·USB 지도 5곳은 별도로 보관합니다. `오프라인 풍경 지도 → 자동 저장 구역 지우기`로 방문 구역을 삭제할 수 있습니다. [차량 지도 설정 화면](docs/previews/2.12/map-cache.png)
- 기본 지도 서버는 Private.coffee입니다. 응답이 늦으면 핫스팟 공유 앱에서 `dresel 아시아 서버 사용`을 켤 수 있습니다. 차량이 직접 받을 때는 차량의 지도 설정에서 선택합니다. PC 다운로드 도구에는 `--provider dresel-asia`를 지정합니다. 두 서버 모두 OSM 구역 쿼리를 HTTPS POST로 받으며, 검색어나 목적지명은 요청에 포함하지 않습니다. [Private.coffee 운영 정책](https://overpass.private.coffee/) · [OSM 공개 서버 목록](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances)
- 감지가 끝난 앞차와 지도 표시 범위를 벗어난 개별 건물·나무·숲은 마지막 확인 위치에서 약 0.28초 동안 페이드아웃됩니다. 다시 감지되면 최신 위치로 표시됩니다.
- 3D 내비 화면을 벗어나 다른 앱이나 순정 화면으로 가면 화면 가장자리에 `3D 내비` 버튼이 떠 있습니다. 누르면 3D 내비로 돌아오고, 끌어서 옮기면 가까운 좌우 가장자리에 붙습니다. 길게 누르면 3D 내비를 다시 열 때까지 숨깁니다. `설정 → 다른 화면에서 3D 내비 복귀 버튼 표시`로 끌 수 있습니다.
- `설정 → 시뮬레이션 보기`에서는 콤마 연결 없이 약 46초 주기로 곡선, 분기와 추천 차로, 짧은 수신 지연과 복구, 교차로 신호, 경로 이탈, 목적지 접근과 긴 수신 끊김을 확인할 수 있습니다.
- 오른쪽 표지는 도로 제한속도를 표시합니다. 카메라가 1~300m 앞이면 수신한 단속 제한을 적용합니다. 구간단속 진행이 확인되면 남은 거리와 관계없이 구간 제한을 적용합니다. 301~1,000m 앞의 단속은 왼쪽에 종류·거리·속도로 예고합니다. 표시 속도가 적용 제한보다 1km/h 넘게 높으면 속도 숫자와 표지가 빨강으로 바뀝니다.
- 46초 시뮬레이션에서 20초 무렵에는 30km/h 단속 구간을 36km/h로 접근하는 장면, 24초에는 노란 앞차, 25.5초에는 빨간 앞차, 약 26초에는 전방 충돌 경고 점멸을 볼 수 있습니다. 28초에는 전방 경고와 과속 표시가 해제됩니다. [과속 표시](docs/previews/2.10/overspeed.png) · [앞차 접근 주의](docs/previews/2.10/closing-yellow.png) · [앞차 접근 경고](docs/previews/2.10/closing-red.png) · [전방 충돌 경고](docs/previews/2.10/fcw.png)
- 차도 밖에서 감지된 물체는 회색 마름모로 표시합니다. 콤마 비전의 도로 가장자리와 차선을 물체와 같은 전방 거리에서 비교하므로 옆 차로의 차는 차량 모양을 유지합니다. 경계를 확인할 수 없을 때도 기존 표시를 유지합니다. 이 표식은 물체 종류를 특정하지 않습니다. 시뮬레이션 시작 후 6~11초에 오른쪽 길가에서 볼 수 있습니다. [시뮬레이션 화면](docs/previews/2.12/roadside.png)

- 긴 터널은 지도에 연결된 중심선과 진행 방향이 확인된 뒤부터 표시합니다. 상단에 터널 이름과 지도에서 계산한 남은 거리가 나옵니다. 폭은 OSM의 폭·차로 수, 콤마가 관측한 도로 가장자리, 기본 폭 15.2m 순으로 정합니다. 위치가 끊기면 받은 차속으로 중심선을 따라 진행하고, 출구 예상 지점을 50m 지나거나 이동량을 판단할 수 없으면 마지막 장면을 흐리게 유지합니다. 위치가 돌아오면 약 0.5초 동안 장면을 보정합니다.
- 주변 풍경 표시를 켜고 핫스팟 지도 공급을 쓰는 경우 **휴대폰 지도 공유 앱도 1.2.0으로 업데이트**하세요. 기존에 저장한 구역은 같은 위치에서 다시 받으면 터널 정보가 반영됩니다. 시뮬레이션에서는 시작 약 4초에 터널 내부, 12~19초에 지하차도 접근과 내부를 확인할 수 있습니다. [터널 화면](docs/previews/2.12/tunnel.png) · [지하차도 진입 화면](docs/previews/2.12/underpass.png)

## HMG-API와 화면 설정

- HMG-API **1.1.0-rc.10 이상**이 필요합니다. 핸들 ★를 길게 누르면 앱을 열고, 당근 TM 전체화면에서 한 번 더 누르면 이전 화면으로 돌아갑니다. 내비 버튼을 길게 눌러도 앱을 열 수 있습니다. 짧게 누르면 순정 동작을 합니다. 두 길게 누르기는 HMG-API의 모드 설정에서 끌 수 있습니다.
- TUNE 노브 입력을 차량이 당근 TM 전체화면에 전달하면 돌려서 확대·축소하고, 길게 눌러 기본 시점으로 돌아갈 수 있습니다. 키 전달과 화면 복귀는 차량 펌웨어에 따라 확인합니다.
- `설정 → 자동 낮·밤 테마`를 켜면 실차 위치와 시각에서 일출·일몰을 계산합니다. 낮에는 밝은 테마, 밤에는 설정한 클래식 또는 미니멀을 사용합니다. `조향각·제동압·P단 시점 표시`를 켜면 HMG의 읽기 값을 표시하고 P단에서 위에서 내려다보는 시점으로 전환합니다. 콤마 차속이 없으면 현재 HMG 차속을 사용할 수 있습니다.
- 미니멀에서 콤마의 측정 가속도로 감속 쉐브론을 표시합니다. 유효한 레이더 앞차가 3m/s보다 빠르게 가까워질 때, 같은 속도로 접근한다고 가정한 시간이 4초 미만이면 앞차를 노랑, 2초 미만이면 빨강으로 표시합니다. 콤마가 전방 충돌 경고(FCW)를 보내면 앞차와 그 사이 노면이 0.5초 주기로 함께 빨갛게 점멸합니다. 두 데이터가 만료되면 표시가 사라집니다. 읽어온 차량 수치에는 조향각과 제동압 원값이 포함됩니다.
- `오프라인 풍경 지도 → 주차 후 홈 Wi-Fi에서 자동 갱신`은 기본값이 꺼짐입니다. 켜면 HMG가 주차 상태와 홈 Wi-Fi 연결을 확인한 뒤 7일 지난 저장 구역을 갱신합니다. 현재 차량 위치를 서버에 요청하지 않으며, 출차·연결 종료 시 이전 저장본을 사용할 수 있습니다.
- 순정 내비는 GRT 브리지 상태 파일과 콤마로 받습니다. GRT 단독 구성에서 콤마 쪽 안내는 `carrotMan`(GRT가 UDP 7706으로 보낸 패킷의 중계)으로 들어오며, `carrotNavi`는 TCP 7714로 별도 안내가 들어올 때만 채워집니다. 두 출처의 회전 종류가 같을 때 회전 거리와 남은 거리·시간은 더 자주 갱신되는 `carrotMan` 값을 씁니다. 차로 정보는 `carrotNavi`에서만 받으므로 GRT 단독 구성에서는 표시되지 않습니다. 회전 좌표는 유효한 위치·진행 방향과 관측 경로가 일치할 때 마커에 추가로 반영합니다. 도로 제한속도의 원형 표지는 콤마 안내에서 유효 표시를 받은 값에 사용합니다.
- 공식 rc.10 TMFL 맵에서 순정 내비 호출 프로세스를 특정할 정보는 확인되지 않았습니다. `내비 수신 기록`에서 GRT·콤마별 수신 항목과 마지막 확인 시각을 확인할 수 있습니다. [rc.10 모드 API](https://github.com/Open-HMG/HMG-API/blob/v1.1.0-rc.10/docs/mod-reference.md) · [TMFL 맵](https://github.com/Open-HMG/HMG-API/blob/v1.1.0-rc.10/maps/hyundai/hmc/kor/260902/car.json)
- 별도 진단 모드는 회전 안내와 교차로 등을 포함한 계기판 메서드 12곳의 첫 호출을 기록합니다. 다른 앱 프로세스까지 관찰하는 설정과 HMG-API에서 로그를 확인하는 방법은 작업순서에 있습니다. [순정 내비 호출 확인](docs/작업순서.md#순정-내비-호출-확인)

## 현재 위치와 목적지 검색

전체화면 오른쪽에 현재 지명과 목적지가 표시됩니다. GRT는 현재 도로명이 비면 교차로명을 같은 필드로 보낼 수 있어 화면에는 `현재 위치`라고 표기합니다. 회전 안내와 같은 교차로명만 들어오거나 지명이 비면 유효한 GPS로 `현재 좌표`를 표시합니다. 목적지에는 GRT가 제공한 이름 또는 주소가 표시되며, 도착지를 바꾸거나 길안내를 종료하면 다음 유효한 수신에 맞춰 갱신합니다. 콤마와 GRT의 안내가 서로 다르면 GRT의 목적지 이름을 콤마의 회전에 붙이지 않습니다. 시뮬레이션의 서울시청은 예시입니다. [GRT 1.3.7 패킷 생성](https://github.com/GRT47/HKG_5W_CarrotNavi/blob/41d793699f306be79659ffb47e8042b7af973b3c/package_carrotnavi_bridge/src_java/com/hkg/carrotbridge/CarrotBridgeMain.java#L2508-L2536)

전체화면을 탭하고 **목적지 검색**을 누릅니다. 순정 내비가 Android 검색 또는 지도 검색을 공개한 차량에서는 당근 TM에 장소명·주소를 입력하고 순정 화면에서 결과를 선택합니다. 앱 실행만 지원하는 차량에서는 순정 내비가 먼저 열립니다. 두 방식이 모두 막혀 있으면 차량의 NAV 버튼을 짧게 눌러 검색합니다. 목적지를 선택한 뒤 당근 TM으로 돌아오면 새 안내를 받습니다. 입력한 검색어는 순정 앱으로만 전달합니다. HMG-API 1.1.0의 공개 모드 API에서 순정 장소 목록 조회나 목적지 설정 명령은 확인되지 않았습니다. [HMG-API 1.1.0](https://github.com/Open-HMG/HMG-API/blob/v1.1.0/docs/mod-reference.md) · [Android 검색](https://developer.android.com/develop/ui/views/search/search-dialog) · [Android 지도 검색](https://developer.android.com/guide/components/intents-common#Maps)

| 검색 방식 | 적용 범위와 판단 근거 |
| --- | --- |
| 순정 내비 | 이번 버전에 연결했습니다. 차량에 설치된 지도에서 검색 결과를 고르므로 순정 경로와 음성 안내를 그대로 사용할 수 있습니다. |
| 갤럭시에서 상호·주소 검색 | 카카오 로컬은 키워드·주소 검색과 좌표의 주소 변환을 제공합니다. 휴대폰 지도 공급 앱에 붙이면 도로명 미수신 구간에서 동 이름도 보완할 수 있습니다. API 키와 인터넷이 필요하고 위치 조회 때 좌표가 제공사로 전송됩니다. 순정 앱이 외부 목적지 전달을 허용하는지는 별도입니다. [카카오 로컬 API](https://developers.kakao.com/docs/latest/ko/local/dev-guide) |
| 오프라인 지역 검색 | 다운로드한 OSM 구역에 이름·주소 색인을 추가하면 인터넷 없이 해당 구역에서 검색할 수 있습니다. 현재 풍경 지도에는 전국 주소·상호 색인이 없고 지역별 등록 범위도 다릅니다. [OSM 지명 데이터](https://wiki.openstreetmap.org/wiki/Key:place) |

[1024×600 시뮬레이션 화면](docs/previews/2.12/places.png)

## 빌드와 모드 패키징

Linux 또는 WSL에서 JDK 17, Python 3, OpenSSL, zip/unzip, Android SDK 플랫폼 19와 빌드 도구 35.0.0이 필요합니다. APK에 들어가는 OkHttp와 Okio, 글꼴의 출처와 라이선스는 `app/src/main/assets/licenses/`에 있습니다.

```sh
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash build-apk.sh

export ANDROID_BUILD_TOOLS="$ANDROID_SDK_ROOT/build-tools/35.0.0"
export HMGAPI_SDK=/path/to/unpacked-hmgapi-mod-sdk-1.1.0-rc.10
sh tools/package-mod.sh build/widget.apk /path/to/author.key build/dist
sh tools/package-nemesis.sh build/dist/tm-road-view-2.12.0-rc.9.zip build/dist
# 휴대폰 APK · Android SDK 플랫폼 35 추가 필요
bash phone/build.sh
```

`tools/package-nemesis.sh`에 세 번째 인수로 Overpass JSON 파일을 주면 USB 이미지의 `HMGAPI/maps/`에 포함합니다. 다운로드가 어려운 단말에서는 PC에서 `python3 tools/download-scenery.py 37.5664 126.9781 -o seoul-city-hall.json`으로 공개 예제 구역을 받을 수 있습니다. 다운로드할 때 선택한 구역의 범위가 공개 Overpass 서버로 전송됩니다. 지도 저장 시각과 OSM 원본 기준 시각은 앱에서 볼 수 있습니다.

동일 설치본에 업데이트하려면 이전 Android APK 키와 HMG-API 작성자 키를 함께 사용해야 합니다. [공식 rc.10 SDK](https://github.com/Open-HMG/HMG-API/releases/tag/v1.1.0-rc.10)

분할 위젯에서 업데이트할 수 있도록 Android 패키지 `kr.carrot.tmwidget`, 설정 저장소 `widget`, 기본 APK 서명 디렉터리 `tm-split-widget/signing`을 이어서 사용합니다.

### 릴리스 서명 키 위치

`build-apk.sh`는 `TM_WIDGET_SIGNING_DIR`를 먼저 사용합니다. 변수가 비어 있으면 `${XDG_STATE_HOME:-$HOME/.local/state}/tm-split-widget/signing`을 찾습니다.

| 용도 | 2.6.0을 배포한 Codex 작업 환경의 경로 |
| --- | --- |
| APK 서명 디렉터리 (`TM_WIDGET_SIGNING_DIR`) | `/workspace/scratch/tm-widget-signing` |
| HMG-API 작성자 키 (`package-mod.sh`의 두 번째 인수) | `/workspace/scratch/tm-road-signing/author.key` |

공식 릴리스를 빌드하기 전에 APK 서명 폴더의 `widget.p12`, `password`와 HMG-API 작성자 키가 있는지 확인합니다. APK 키가 없는 경로에서 빌드하면 새 키가 생성되고, 그 키로 서명한 APK는 기존 공식 설치본을 업데이트할 수 없습니다. 새 작업 환경에서 공식 릴리스를 만들려면 기존 키가 등록된 환경을 사용합니다. 키와 암호는 로컬 서명 디렉터리에 보관합니다. 설치 테스트에 사용할 서명된 ZIP은 GitHub에서 받을 수 있습니다. [공식 릴리스](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/latest)

### GitHub Actions 서명 릴리스

`.github/workflows/release.yml`은 `v*` 태그를 올리거나, Actions에서 기존 태그를 지정해 실행하면 서명된 릴리스를 만듭니다. 키는 저장소의 암호화된 Actions Secrets에만 두므로, 로컬 서명 디렉터리가 없는 작업 환경에서도 같은 키로 릴리스할 수 있습니다.

| 종류 | 이름 | 내용 |
| --- | --- | --- |
| Secret | `TM_WIDGET_P12_B64` | `widget.p12`의 base64 |
| Secret | `TM_WIDGET_PASSWORD` | `password` 파일 내용 |
| Secret | `HMG_AUTHOR_KEY_B64` | `author.key`의 base64 |
| Variable | `TM_WIDGET_CERT_SHA256` | 2.6.0 APK 서명 인증서 SHA-256 (콜론 없는 소문자 16진수) |

- Secret이 하나라도 비어 있으면 새 키를 만들지 않고 중단합니다.
- 서명 인증서가 `TM_WIDGET_CERT_SHA256`과 다르면 중단합니다.
- 태그·`packaging/mod.json`·`AndroidManifest.xml`의 버전이 다르거나, `CHANGELOG.md`에 해당 버전 항목이 없으면 중단합니다.
- 같은 태그의 릴리스가 이미 있으면 릴리스는 건드리지 않고, 빌드 결과만 Actions 아티팩트로 남깁니다.

### 차량 3D 모델 교체

외부에서 구한 차량 모델(GLB·glTF·OBJ)을 앱용 `santafe.tm3`·`santafe-motion.tm3`로 바꿀 수 있습니다. Python 3, numpy, trimesh, embreex, vtk, matplotlib가 필요합니다.

```sh
python3 tools/import-vehicle-model.py model.glb /tmp/x.tm3 --list-materials
python3 tools/import-vehicle-model.py model.glb app/src/main/assets/santafe.tm3
python3 tools/import-vehicle-model.py model.glb app/src/main/assets/santafe-motion.tm3 --motion
python3 tools/preview-vehicle-mesh.py app/src/main/assets/santafe.tm3 preview.png
python3 tools/app-view-vehicle-mesh.py appview.png app/src/main/assets/santafe.tm3   # 앱 카메라·해상도·깊이 버퍼로 렌더링
```

- 차체 길이를 4785mm에 맞추고, 바퀴 바닥을 높이 0에 놓습니다.
- 위쪽 반구로 쏜 광선이 빠져나가지 못하는 면(실내·하부·가려진 면)은 버립니다.
- 재질 이름과 색으로 차체·유리·램프·타이어 등으로 나눈 뒤, 기본 1,700면(이동 중 700면)으로 줄입니다.
- 앞뒤나 위쪽이 다르면 `--forward`·`--up`, 분류가 틀리면 `--map`으로 지정합니다.
- 외부 모델은 GitHub 공개 저장소에 재배포할 수 있는 라이선스인지 확인합니다.

현재 `santafe.tm3`·`santafe-motion.tm3`는 `tools/vehicle-src/SantaFe_TM_2021_v1.glb`(출처와 제약은 같은 폴더의 README)에서 아래 명령으로 만들었습니다. 같은 입력이면 같은 파일이 나옵니다.

```sh
python3 tools/import-vehicle-model.py tools/vehicle-src/SantaFe_TM_2021_v1.glb app/src/main/assets/santafe.tm3 \
  --forward +z --up +y --map tools/vehicle-maps/santafe-tm-2021.json --wheel-wells
python3 tools/import-vehicle-model.py tools/vehicle-src/SantaFe_TM_2021_v1.glb app/src/main/assets/santafe-motion.tm3 \
  --forward +z --up +y --map tools/vehicle-maps/santafe-tm-2021.json --wheel-wells --motion
```

설정에서 주행 기록을 켜고 보존하면 시뮬레이션에서 1배·4배속으로 재생하거나 USB로 위치 제거 사본을 내보낼 수 있습니다. [사용법·1분 기록량](docs/drive-recordings.md) · [1배 재생 화면](docs/previews/2.11/replay-1x.png) · [4배 재생 화면](docs/previews/2.11/replay-4x.png)

전체 화면과 설정 미리보기의 성능 진단 열과 측정 방법은 [렌더링 성능 진단](docs/render-performance.md)에 있습니다.

## 주행감 설정

네메시스 앱 설정에서 시각 효과를 개별로 켜고 끌 수 있습니다. 기본값은 켜짐이며 실차·시뮬레이션·기록 재생에 적용됩니다.

- **흐르는 차선 점선**　양옆 차로의 경계가 확인되면 주행거리만큼 점선이 뒤로 흐릅니다. 도색 길이 3m와 간격 7m는 화면용 값입니다. 차속이 0.3m/s 아래로 내려가면 멈추며, 1초 이상 수신이 끊기거나 재생 시간이 건너뛰면 그 구간의 거리를 더하지 않습니다.

- **길가 반사기둥**　콤마가 신뢰도 높게 관측한 도로 가장자리에서 바깥쪽 0.5m에 시각용 기둥을 18m 간격으로 그립니다. 위치와 시각으로 밤을 확인하면 반사부가 밝아집니다.

- **가감속·커브 차체 반응**　가속할 때 차 앞이 살짝 들리고 제동할 때 숙여집니다. 커브에서는 바깥쪽으로 기울며, 피치와 롤은 각각 최대 2°입니다.

- **경로 위 흐르는 빛**　관측된 주행 경로에 옅은 빛줄기가 진행 방향으로 흐릅니다. 정차하면 같은 자리에 머물고 경고 표시와 겹치는 상황에서는 숨깁니다.

## 검증

Android 4.4 에뮬레이터에서 차량 비트맵과 캐시 회수를 검증하려면 Android SDK 경로를 지정한 뒤 `ANDROID_SERIAL=emulator-5582 ./performance-tests/test-cache-android.sh`를 실행합니다. 기기 번호는 `adb devices`에서 확인한 값으로 바꿉니다. [장시간 시험 재현](docs/soak-test.md) · [공식 SDK로 복귀 시험 재현](docs/rollback.md)

자동 시점 테스트는 저속·고속 경계, 보간 속도 제한, 좌우 회전 방향, 10초 수동 유지와 5초 이내 복귀를 확인합니다. 시뮬레이션에서는 첫 우측 분기를 지나 직진 안내로 바뀔 때의 시점과 드래그 후 자동 복귀를 확인할 수 있습니다.

정속 주행 재현은 OpenJDK 21.0.13에서 같은 입력을 100ms마다 60초 동안 넣습니다. 중심 차속에 `0, +2, -1, +1, -2, 0, -1, +2, -2, +1`km/h를 반복해 더합니다. 피치·회전각·줌 중 하나가 바뀐 구간의 시간과, 렌더러가 저해상도 차량 모델을 선택한 시간을 각각 합산합니다.

| 재현 조건 | 수정 전 시점 이동 | 수정 후 시점 이동 | 수정 전 저해상도 모델 | 수정 후 저해상도 모델 |
| --- | ---: | ---: | ---: | ---: |
| 60±2km/h, 시작 포함 60초 | 100.00% | 3.33% | 90.33% | 0.00% |
| 60±2km/h, 시작 5초 이후 | 100.00% | 0.00% | 90.00% | 0.00% |
| 구간 경계를 넘나드는 63±2km/h, 시작 포함 60초 | 100.00% | 3.83% | 90.33% | 0.00% |

정지 상태에서 50km/h로 즉시 올리면 수정 전후 모두 2.1초 뒤 시점이 안정됩니다. 5초 동안 균일하게 가속하면 50km/h에 도달한 뒤 수정 전 1.5초, 수정 후 1.7초가 걸립니다. 자동으로 시점이 변하는 동안 차량은 기본 모델로 표시되며, 드래그·핀치 중에는 가벼운 모델로 전환됩니다.

```sh
./camera-tests/test-camera.sh --measure 16af5c2
./camera-tests/test-camera.sh
```

후측방 신호가 켜지면 경고 쪽 노면과 인접 구역의 관측 차량이 반투명 빨강으로 표시됩니다. 같은 쪽 방향지시등이 켜지면 더 진해집니다. 경고가 켜진 쪽의 노면 추천 화살표는 경고가 풀리면 다시 표시되며 안내 카드에서는 계속 추천 차로를 확인할 수 있습니다. 경고 신호에는 트랙 ID가 없어 어느 차량이 센서를 작동시켰는지는 식별할 수 없습니다. 시뮬레이션의 9~11초에는 오른쪽 경고와 방향지시등이 함께 켜지고 26~32초에는 제동 중 왼쪽 경고를 볼 수 있습니다. [우측 분기 화면](docs/previews/2.9/right-indicator.png) · [교차로 감속 화면](docs/previews/2.9/left-warning-brake.png)

좌우 방향지시등과 제동등은 차량 신호가 1초 미만일 때 표시합니다. 시뮬레이션에서는 6~14초에 오른쪽, 17~23초에 왼쪽 방향지시등을 볼 수 있고 22~36초에는 제동등이 켜집니다.

콤마 차량 신호의 송신 브랜치, 필드별 바이트 위치와 수신 상태 확인 방법은 [carState 레코드](docs/car-state.md)에 있습니다.

### 단속 제한과 구간단속 확인

- CarrotPilot의 SDI 코드 2는 구간 시작, 3은 끝, 4는 구간단속 안내입니다. 순정 내비 스트림(`carrotNavi`)은 `sectionPresent`와 `sectionActive`가 모두 켜지고 일시중지·구간 이탈·경로 이탈이 없을 때 `sectionSpeedLimitKph`를 사용합니다. [SDI 유형](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_serv.py#L719-L735) · [구간 진행 조건](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_navi_control.py#L230-L248)
- GRT 1.3.7은 시작점에 접근할 때도 `nSdiType=4`, `nSdiBlockType=2`를 보냅니다. 이 경로에서는 같은 패킷에 유효한 구간 평균속도(1~254km/h)까지 들어올 때만 300m 밖에서 구간 제한을 적용합니다. `carrotMan.xSpdLimit`만 수신하면 콤마의 보정된 감속 목표이므로 알림에 ‘목표’로 표시하고, 오른쪽 표지는 도로 제한을 따릅니다. [GRT 패킷 생성](https://github.com/GRT47/HKG_5W_CarrotNavi/blob/41d793699f306be79659ffb47e8042b7af973b3c/package_carrotnavi_bridge/src_java/com/hkg/carrotbridge/CarrotBridgeMain.java#L2350-L2408) · [콤마 속도 보정](https://github.com/rownlvh8875-coder/carrotpilot-autotune/blob/dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056/openpilot/selfdrive/carrot/carrot_serv.py#L944-L965)
- Android 4.4 에뮬레이터에 도로 60km/h, 단속 30km/h, 차속 55km/h를 같은 값으로 보내고 카메라 거리만 바꾼 화면입니다. [800m 전 예고](docs/previews/2.10/camera-800m.png) · [250m 전 과속 표시](docs/previews/2.10/camera-250m.png)

아래 테스트는 JDK로 실행합니다.

```sh
./lane-tests/test-lanes.sh
./guidance-tests/test-guidance.sh
./camera-tests/test-camera.sh
./motion-tests/test-motion.sh
./motion-tests/test-path-flow.sh
./motion-tests/test-posts.sh
./motion-tests/test-travel-distance.sh
./motion-tests/test-lane-dashes.sh
./scenery-tests/test-geometry.sh
./scenery-tests/test-daylight.sh
./motion-tests/test-turn-countdown.sh
./motion-tests/test-cues.sh
./carrotman-tests/test-carrotman.sh
./radar-tests/test-radar.sh
./floating-tests/test-floating.sh
./car-state-tests/test-car-state.sh
./survey-tests/test-survey.sh
./motion-tests/test-ego-lights.sh
./radar-tests/test-blindspot.sh
./radar-tests/test-lead-cues.sh
./guidance-tests/test-speed-readout.sh
./recording-tests/test-recording.sh
./replay-tests/test-replay.sh
./performance-tests/test-performance.sh
./diagnostics-tests/test-storage.sh
cadence_classes=$(mktemp -d)
javac -d "$cadence_classes" app/src/main/java/kr/carrot/tmwidget/UiCadence.java pacing-tests/UiCadenceTest.java
java -cp "$cadence_classes" kr.carrot.tmwidget.UiCadenceTest
```

브리지 테스트에는 Android SDK 플랫폼 19가 필요합니다. Maven에 접속할 수 없으면 검사에 사용할 JAR을 미리 받아 `TEST_ANDROID_JSON_JAR`에 `android-json-0.0.20131108.vaadin1.jar`, `MAP_ANDROID_TEST_JAR`에 `android-all-4.4_r1-robolectric-r2.jar`의 절대 경로를 지정합니다. 스크립트가 두 파일의 SHA-256을 확인합니다.

```sh
./bridge-tests/test-bridge.sh
./bridge-tests/test-nav-history.sh
./map-io-tests/test-maps.sh
./privacy-tests/test-privacy.sh
./diagnostics-tests/test-bundle.sh
```

수신 파싱과 WebSocket 연결 테스트는 Python 3과 `websockets` 13 이상을 사용합니다.

```bash
src=app/src/main/java/kr/carrot/tmwidget
javac -cp 'app/libs/*' -d live-tests/classes \
  "$src"/{NavInfo,Scenery,SceneryProjector,RoadFrame,RadarTargets,CarrotManNav,CompactNavigation,CompactSurvey,CompactParser,DriveLog,DriveCapture,LiveClient}.java \
  live-tests/*Test.java
java -cp live-tests/classes kr.carrot.tmwidget.CombinationTest
java -cp live-tests/classes kr.carrot.tmwidget.FrameIdentityTest
python3 live-tests/test-navigation.py
python3 live-tests/test-live.py
```

공개 설치본 검증에는 2.12.0-rc.9 릴리스의 네메시스 USB ZIP과 HMG-API ZIP, 그리고 2.12.0-rc.8 릴리스의 HMG-API ZIP을 같은 폴더에 내려받습니다. 아래 예시는 저장소 루트에 파일을 둔 경우입니다. `HMGAPI_SDK`는 압축을 푼 공식 SDK의 경로입니다. 분할 위젯에서 바로 올리는 경우도 비교하려면 마지막 인수에 1.5.0 HMG-API ZIP을 넣습니다. [2.12.0-rc.9 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.9) · [2.12.0-rc.8 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.8) · [1.5.0 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v1.5.0)

```sh
sh nemesis-tests/test-install.sh ./tm-road-view-2.12.0-rc.9-nemesis.zip \
  ./tm-road-view-2.12.0-rc.9.zip ./tm-road-view-2.12.0-rc.8.zip
./nemesis-tests/test-nav-probe.sh
```
