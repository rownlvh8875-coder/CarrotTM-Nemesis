# 시험판에서 이전 버전으로 돌아가기

**현재 정식판 2.12.0으로 올리는 경우**에는 기존 모드를 설치한 방법 그대로 업데이트하면 됩니다. 아래 제거 절차는 예전 2.11.0이나 더 낮은 시험판으로 돌아갈 때 사용하세요. [2.12.0 설치 안내](작업순서.md)

**2.12.0 시험판에서 안정판 2.11.0으로 돌아가려면 정차 중에 기록을 내보낸 뒤, 당근 TM 모드만 제거하고 안정판을 새로 설치하세요.** 이전 ZIP을 덮어쓰면 HMG-API가 설치된 버전이 더 높다고 거부합니다. 정상적으로 제거하면 앱 안의 설정·지도·주행 기록이 지워집니다. HMG-API에 저장한 핸들 ★·내비 길게 누르기 설정은 다시 설치해도 유지됩니다. [안정판 2.11.0 설치 파일](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.11.0)

## 제거하기 전

1. 필요한 주행이 있으면 당근 TM 설정에서 **지금까지 주행 보존 → 진단 묶음 내보내기 → USB에 내보내기**를 선택합니다. PC에서 USB의 `CarrotTM-*.zip`이 열리고 보존 세그먼트가 들어 있는지 확인하세요. 기본 **위치 제거** 사본에는 좌표·도로명·목적지명이 빠집니다. 진단 ZIP은 PC 분석에 쓸 수 있습니다. 앱에서 내 설정이나 보존 기록을 다시 가져오는 기능은 제공하지 않습니다. [기록과 내보내기](drive-recordings.md)
2. 콤마 수동 주소·포트, 휴대폰 지도 공급 주소와 연결 코드, 테마 및 켜 둔 옵션을 적어 둡니다. 수동 지도를 복구하려면 USB 원본 Overpass JSON도 보관합니다. 제거 뒤 앱 안의 수동 지도와 주행 중 받은 캐시가 함께 지워지므로 원본을 다시 불러오거나 구역을 다시 받습니다.
3. 복귀할 릴리스에서 설치에 쓸 ZIP과 `SHA256SUMS.txt`를 받아 파일 해시를 확인합니다. 현재 설치된 시험판 USB는 뺍니다. 아래 두 방법 중 설치할 때 사용한 방법을 따릅니다.

## 네메시스 USB 설치본을 사용한 경우

1. **NEMESIS Manager → 설치된 패키지 → 당근 TM 3D 내비 → Uninstall**을 선택합니다. 제거 대상 ID는 `hmgapi.tm-road-view`입니다. HMG-API 본체는 계속 필요합니다.
2. 당근 TM이 설치 목록과 앱 목록에서 사라질 때까지 기다립니다. HMG-API에 변경 적용이나 헤드유닛 재시작 안내가 뜨면 완료합니다.
3. FAT32 또는 exFAT USB 최상위에 **복귀할 버전의** `tm-road-view-<버전>-nemesis.zip`을 풉니다. USB를 열면 `NEMESIS.data`와 `packages/hmgapi.tm-road-view.zip`이 바로 보여야 합니다. 예를 들어 rc.7에서 안정판으로 돌아갈 때 쓰는 파일은 `tm-road-view-2.11.0-nemesis.zip`입니다.
4. USB를 꽂고 네메시스의 당근 TM 설치 안내를 따릅니다. 재시작 안내가 있으면 완료합니다. HMG-API 모드 목록에서 대상 버전을 확인하고, 앱 목록에서 당근 TM을 실행합니다. [공식 USB 설치·제거 동작](https://github.com/Open-HMG/HMG-API/blob/v1.1.0/wiki/Installing-and-removing-mods.md#with-nemesis)

이미 이전 USB로 덮어쓰기를 시도했다면 HMG-API 모드 목록에서 실제 버전을 먼저 확인하세요. NEMESIS 1.17.1은 패키지를 목록에 올린 뒤 설치 훅을 실행하므로, 훅이 거부된 뒤에는 네메시스에 보이는 버전과 HMG-API에 남은 버전이 다를 수 있습니다. [NEMESIS 1.17.1 설치 처리](https://github.com/xwtk/hmg_nemesis/blob/48b0e3916ff9d33968866099267f6374395b1795/NEMESIS%20Source/native/pkg.c#L731-L736)

## HMG-API 업데이트 ZIP을 사용한 경우

1. **HMG-API → Mods → 당근 TM 3D 내비 → Remove**를 확인하고, 메인 화면에서 **Apply changes**를 누릅니다. 모드 목록과 앱 목록에서 당근 TM이 사라지는지 확인합니다. 모드의 켜기·끄기 스위치만 바꾸면 현재 버전이 계속 설치되어 있습니다.
2. 복귀할 버전의 `tm-road-view-<버전>.zip`을 **압축 그대로** USB의 `HMGAPI/updates/`에 넣습니다. 이 USB의 루트에는 네메시스 설치용 `NEMESIS.data`를 두지 않습니다. rc.7에서 안정판으로 돌아갈 때는 `HMGAPI/updates/tm-road-view-2.11.0.zip`입니다.
3. **Check USB updates**에서 대상 버전이 **New mod**로 보이면 **Install**을 선택하고 **Apply changes**를 누릅니다. 재시작 안내가 있으면 완료합니다. 여전히 **Can't install … is older than the installed …**라고 나오면 1단계에서 현재 버전의 제거·적용을 마쳤는지 확인합니다.
4. HMG-API 모드 목록에서 버전을 확인하고 당근 TM을 엽니다. 필요한 연결 설정을 다시 입력하고 지도를 불러옵니다. [공식 모드 설치와 제거](https://github.com/Open-HMG/HMG-API/blob/v1.1.0/wiki/Installing-and-removing-mods.md)

## 설정별 결과

| 항목 | 정상 상향 업데이트 | 제거 후 이전 버전 새 설치 |
| --- | --- | --- |
| HMG-API 모드 설정 `controls_enabled` | 선택값 유지 | 선택값 유지. 새 설치 후 길게 누르기 동작도 같은 값 적용 |
| 앱 설정(미니멀 테마, 콤마 연결, 주행 기록 켜기 등) | 같은 Android 패키지에서 유지 | 기본값에서 다시 설정 |
| 주행 기록과 보존본, 앱 내부 수동 지도·자동 캐시 | 앱 전용 저장소 유지 | 앱 전용 저장소 삭제. 미리 내보낸 USB 사본과 외부 지도 원본은 사용할 수 있음 |
| 시험판 전용 화면 설정 | 해당 키를 아는 버전에서 사용 | 2.11.0에는 rc.7의 점선·반사기둥·차체 반응·경로 빛 설정이 없음. 다시 rc.7로 업데이트하면 네 옵션은 기본 켜짐 |

## 시험판별 복귀 대상

아래 표는 각 시험판에서 당시 안정판 **2.11.0** 또는 그 직전 시험판으로 낮추는 경우를 정리한 것입니다. 기능이 바뀌기 직전의 시험판과 비교할 때는 아래 대상도 사용할 수 있습니다. 이전 시험판으로 돌아갈 때도 제거·재설치 순서는 같습니다.

| 현재 시험판 | 바로 전 공개 버전 |
| --- | --- |
| rc.1 | [2.11.0 안정판](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.11.0) |
| rc.2 | [2.12.0-rc.1](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.1) |
| rc.3 | [2.12.0-rc.2](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.2) |
| rc.4 | [2.12.0-rc.3](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.3) |
| rc.5 | [2.12.0-rc.4](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.4) |
| rc.6 | [2.12.0-rc.5](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.5) |
| rc.7 | [2.12.0-rc.6](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.6) |
| rc.8 | [2.12.0-rc.7](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.7) |
| rc.9 | [2.12.0-rc.8](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.12.0-rc.8) |

## 릴리스 노트에 붙일 간단 안내

> 이전 버전으로 돌아가려면 먼저 당근 TM 설정에서 주행 기록을 USB로 내보내세요. 당근 TM만 제거한 뒤 [2.11.0 안정판](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/v2.11.0) 또는 위 표의 바로 전 버전을 새로 설치합니다. 네메시스는 대상 USB ZIP을 루트에 풀고, HMG-API는 Remove → Apply changes 후 대상 ZIP을 `HMGAPI/updates/`에 넣어 Install → Apply changes를 누릅니다. HMG 버튼 설정은 이어지고 앱 내부 설정·지도·기록은 지워집니다.

## 릴리스 검증

공식 HMG-API SDK 1.1.0-rc.10과 1.1.0에서 rc.1~9 각각의 안정판 복귀, rc.2~9 각각의 직전 시험판 복귀를 확인했습니다. 두 설치 경로, 두 SDK, 17개 버전 조합으로 총 **68건**입니다. 네메시스 쪽은 실제 배포 ZIP 안의 설치·제거 훅, HMG-API 쪽은 실제 SDK의 USB 검사·설치·적용과 앱 동기화를 실행했습니다. SDK는 Android 패키지 작업을 기록합니다. 실차의 USB 자동 감지나 네메시스 화면 조작은 이 시험에 포함하지 않았습니다.

재현하려면 설치 중인 버전과 대상 버전의 `-nemesis.zip`, 일반 `.zip`, `-SHA256SUMS.txt`를 각각 `downloads/v<버전>/`에 둡니다. 다음 명령은 각 경로를 새 임시 디렉터리에서 실행합니다.

```sh
HMGAPI_SDK=/path/to/hmgapi-mod-sdk-1.1.0-rc.10 \
  python3 nemesis-tests/test-rollback.py downloads 2.12.0-rc.7 2.11.0
HMGAPI_SDK=/path/to/hmgapi-mod-sdk-1.1.0 \
  python3 nemesis-tests/test-rollback.py downloads 2.12.0-rc.8 2.12.0-rc.7
```

별도 Android 4.4.2(API 19) 에뮬레이터에서는 배포된 서명 APK를 시스템 패키지 관리자로 설치했습니다. 2.11.0에서 미니멀 테마와 주행 기록을 켜고 설정에서 기록을 보존했습니다. rc.7로 업데이트한 뒤 점선을 껐습니다. 이 상태에서 2.11.0을 덮어쓰자 `INSTALL_FAILED_VERSION_DOWNGRADE`가 반환됐고 rc.7 버전, 테마, 점선 설정, 보존한 파일 3개(823바이트)의 해시가 그대로였습니다. 앱 제거 뒤에는 앱 전용 디렉터리가 사라졌고, 2.11.0 재설치 후 보존 세그먼트 0개와 기본 테마를 확인했습니다.

2.11.0에 포함된 APK와 소스에는 rc.7에서 추가된 `motion_dashes`, `motion_posts`, `motion_body`, `motion_flow` 키를 읽는 코드가 없습니다. 2.11.0 재설치 후 rc.7로 올리면 점선은 기본 켜짐으로 나타났습니다. rc.7에서 다시 끈 점선과 켜 둔 테마는 rc.8 일반 업데이트에서도 유지됐습니다. rc.8에서 rc.7 또는 안정판으로 덮어쓰는 경우에도 Android가 같은 오류를 반환했습니다. rc.8을 제거한 뒤 rc.7을 새로 설치하면 미니멀 테마는 꺼짐, 점선은 켜짐으로 돌아갔습니다. [시험 출력](validation/rollback.txt) · [HMG-API의 앱 설치·제거 처리](https://github.com/Open-HMG/HMG-API/blob/v1.1.0/core/runtime/java/hmgapi/engine/ModApps.java)
