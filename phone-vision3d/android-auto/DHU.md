# 갤럭시와 Android Auto Desktop Head Unit으로 투사 화면 확인하기

## 이번 실행 결과

Google SDK 안정 채널의 `extras;google;auto`를 별도 경로에 설치했습니다. Linux DHU 2.0, 빌드 `2022-03-30-438482292`를 실행했고, 내려받은 ZIP의 SHA-1 `77e3f80c2834e1fad33f56539ceb0215da408fab`이 Google SDK 목록과 일치했습니다. [Google SDK 패키지 목록](https://dl.google.com/android/repository/repository2-3.xml)

기본 720p 설정으로 DHU가 시작되어 프로토콜 1.7 연결을 요청했습니다. 이 개발 환경의 `adb devices -l` 결과는 비어 있었고 `adb forward tcp:5277 tcp:5277`은 `no devices/emulators found`를 반환했습니다. 설치된 두 시스템 이미지는 API 19 AOSP(x86, ARM)였으며, USB 기기와 KVM 장치도 없었습니다. PC에 DHU를 설치해도 영상을 보내는 Android Auto 휴대폰이 필요합니다. 실제 실행 로그에서 다음 줄을 확인했습니다.

```text
Starting link. Requested protocol version: 1.7
[I]: Connecting over ADB to 127.0.0.1:5277...
[E]: failed.
[E]: Failed to start Google Automotive Link.
```

이 실행에서 투사 세션은 열리지 않았습니다. **실제 DHU PNG, 차량 화면의 표시 FPS, 종단 간 지연은 미측정입니다.** 휴대폰 화면, 브라우저 및 렌더러 시험 결과는 각각 해당 환경의 결과로 기록합니다.

## Windows에서 자동 설치·실행

갤럭시에서 **USB 디버깅**과 Android Auto **헤드 유닛 서버**를 켜고 PC에 데이터용 USB 케이블로 연결합니다. 저장소를 연 로컬 Codex나 Windows PowerShell에서 아래 명령을 실행합니다.

```powershell
.\phone-vision3d\android-auto\start-dhu.ps1
```

스크립트는 Google의 Windows용 ADB와 DHU, 기존 서명으로 공개한 `2.19-aa.1` APK의 SHA-256을 확인하고 `%LOCALAPPDATA%\CarrotTM-DHU`에 준비합니다. USB 디버깅 승인 후 APK를 업데이트 설치하고, 사용 가능한 로컬 포트를 연결해 DHU 창을 실행합니다. 다운로드·압축 해제만 하려면 `-PrepareOnly`를 붙입니다. DHU에서 **당근 TM**을 열었을 때 3D 도로가 재생되면 확인이 끝납니다. [스크립트](start-dhu.ps1) · [Google 공식 DHU 안내](https://developer.android.com/training/cars/testing/dhu)

## USB로 연결하기

1. 시험용 Android 9 이상 휴대폰과 데이터 전송이 가능한 USB 케이블을 준비합니다. Android 10 이상에서는 휴대폰의 Google Play에 로그인하고 Android Auto를 최신 버전으로 업데이트합니다. Android 개발자 옵션에서 USB 디버깅을 켜고 해당 PC의 연결을 승인합니다. [공식 DHU 설치·연결 절차](https://developer.android.com/training/cars/testing/dhu)
2. Android Auto 설정에서 버전 정보를 열어 열 번 누르고 개발자 모드를 허용합니다. 우측 상단 메뉴에서 **헤드 유닛 서버 시작**을 선택합니다. 서버 실행 알림과 **이전에 연결한 자동차 → Android Auto에 새 자동차 추가** 설정을 확인하고 휴대폰 잠금을 풉니다.
3. 아래 예시는 Linux와 macOS용 Bash 명령입니다. `ANDROID_HOME`은 Android Studio의 Android SDK 경로입니다. `adb devices -l`에 표시되는 시험 휴대폰의 일련번호와 프로토타입 APK 경로를 지정합니다. 이 APK는 휴대폰 일반판과 같은 패키지를 사용하므로 시험 기기의 기존 앱 위에 설치됩니다.

```bash
"${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" 'extras;google;auto' 'platform-tools'
ADB="${ANDROID_HOME}/platform-tools/adb"
DHU_DIR="${ANDROID_HOME}/extras/google/auto"
"$ADB" devices -l

export ANDROID_SERIAL='연결한_시험_기기_일련번호'
APK='/절대/경로/당근-TM-시제품.apk'
"$ADB" shell getprop ro.build.version.sdk
"$ADB" shell pm path com.google.android.projection.gearhead
"$ADB" shell dumpsys package com.google.android.projection.gearhead | grep -m1 versionName
"$ADB" install -r "$APK"
"$ADB" shell dumpsys package com.carrotvision3d.stm | grep -E -m2 'versionCode=|versionName='
"$ADB" forward --no-rebind tcp:5277 tcp:5277
"$ADB" forward --list

cd "$DHU_DIR"
chmod +x desktop-head-unit
./desktop-head-unit --version
./desktop-head-unit -c config/default_720p.ini --adb=127.0.0.1:5277
```

시험 대상은 `com.carrotvision3d.stm`, 버전 `2.19-aa.1`, versionCode `22`입니다. Windows에서는 동일한 SDK 폴더의 `desktop-head-unit.exe`를 사용합니다. Linux DHU 2.x에는 glibc 2.32 이상과 libc++ 및 libc++abi가 필요합니다. 5277번에 기존 포워딩이 있다면 `forward --list`로 같은 기기로 연결되는지 먼저 확인합니다.

첫 연결에서는 휴대폰에 표시되는 Android Auto의 동의·권한 화면을 완료합니다. DHU 앱 목록에서 **당근 TM**을 열면 포함된 지도 데모가 자동으로 재생됩니다. 휴대폰 기본 화면의 **지도 데모**에서 같은 자료를 볼 수 있습니다. 앱이 목록에 없으면 Android Auto 버전, 설치된 앱 버전, 설치 출처와 호스트 오류를 먼저 기록합니다. 실제 차량의 Car App Library 앱 시험은 Google Play 내부 테스트 등 Android Auto가 신뢰하는 설치 경로를 이용합니다. Google은 실제 차량에서 Car App Library 앱에 ‘알 수 없는 소스’ 개발자 옵션이 적용되지 않는다고 안내합니다. [Android for Cars 시험 안내](https://developer.android.com/training/cars/testing)

## 실제 DHU 캡처

DHU 앱 목록과 당근 TM의 도로 장면이 각각 나타났을 때 **DHU를 실행한 터미널**에 아래 명령을 한 번씩 입력합니다. 파일을 쓸 수 있는 절대 경로를 사용합니다. 이는 헤드 유닛 측에서 수신한 화면을 저장합니다. 휴대폰 화면이 필요한 경우 별도 파일에 저장합니다.

```text
screenshot /tmp/carrot-dhu-launcher.png
screenshot /tmp/carrot-dhu-road.png
```

다른 터미널에서 폰 캡처와 시험 정보를 보관할 수 있습니다.

```bash
"${ANDROID_HOME}/platform-tools/adb" exec-out screencap -p > phone.png
"${ANDROID_HOME}/platform-tools/adb" shell getprop ro.product.model
"${ANDROID_HOME}/platform-tools/adb" shell getprop ro.build.fingerprint
```

DHU 화면과 폰 화면은 다른 시점에 시작할 수 있습니다. 같은 장면을 대조할 때는 동일한 재생 파일과 동일한 프레임 또는 교차로 진입 같은 식별 가능한 사건을 맞춥니다. DHU에서 창 크기, 터치·회전 입력, 연결 해제 후 재접속도 확인하고 PNG/로그에 시험 구간을 남깁니다. 시험 후 DHU 콘솔에서 `quit`를 입력하고, 해당 휴대폰에 만든 포워딩만 `adb -s "$ANDROID_SERIAL" forward --remove tcp:5277`로 해제합니다.

## 프레임과 지연 측정

**렌더러 제출 FPS.** 동일한 재생 구간에서 첫 5초를 제외하고 60초씩 세 번 측정합니다. 테스트 계측에서 `window.__carProjection.snapshot()`의 누적 렌더 프레임 차이를 같은 런타임의 단조 시계로 잰 구간 길이로 나눕니다. `replayTimeMs`, `modelFrameId`, 루프 번호로 구간을 대조합니다. `submittedAtMs`는 WebGL 제출 쪽 시각입니다. 휴대폰의 네이티브 로그에는 약 5초 간격으로 `replayMs`, `modelFrameId`, `frame`, `loop`가 기록됩니다. 아래 명령으로 단조 시계가 표시된 로그를 저장합니다. 같은 세션에서 약 60초 떨어진 두 로그의 `frame` 차이를 실제 로그 시각 차이로 나누면 제출률을 확인할 수 있습니다. 재접속이나 페이지 재시작으로 카운터가 초기화되면 새 구간으로 계산합니다. 영상 인코딩·전송, DHU 수신과 모니터 표시는 별도 단계입니다.

```bash
"${ANDROID_HOME}/platform-tools/adb" logcat -T 1 -v threadtime -v monotonic \
  -s CarrotProjection:I '*:S' > phone-projection.log
```

**DHU 화면의 유효 갱신률.** `default_720p.ini`는 1280×720, 30 FPS를 요청합니다. 실제 갱신률을 구하려면 움직임이 지속되는 동일한 도로 구간을 DHU 쪽에서 녹화합니다. Linux X11에서 아래 명령의 `xwininfo`를 실행하고 DHU 창을 클릭합니다. 상단 표시줄과 시계를 피하고, 움직이는 차선·건물·차량이 포함된 영역을 첫 캡처에서 확인해 `ROI`를 정합니다. 아래 좌표는 1280×720 창의 예입니다.

```bash
WID=$(xwininfo -int | awk '/Window id:/ {print $4; exit}')
ffmpeg -hide_banner -f x11grab -framerate 60 -draw_mouse 0 -window_id "$WID" \
  -i "$DISPLAY" -t 65 -c:v ffv1 dhu-65s.mkv
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=width,height,r_frame_rate,nb_read_frames -of default=nw=1 dhu-65s.mkv
ROI='640:320:320:320'
ffmpeg -hide_banner -ss 5 -i dhu-65s.mkv -t 60 -an \
  -vf "trim=duration=60,crop=$ROI,mpdecimate=hi=768:lo=320:frac=0.33,showinfo" \
  -fps_mode vfr -f null - 2>dhu-frames.log
awk '/Parsed_showinfo/ && / n:[ ]*[0-9]+ pts:/ {n++} END {print n, "changed frames,", n / 60, "updates/s"}' dhu-frames.log
```

촬영 구간마다 같은 ROI와 임계값을 사용합니다. 녹화 누락과 창 가림을 확인하고 원본 영상도 보관합니다. 이 수치는 정지 화면과 유사 프레임을 합친 **가시적인 장면 변화율**입니다. 느린 장면에서는 과소 집계될 수 있고 압축 노이즈도 영향을 줍니다. 제출 FPS, DHU 설정값, 화면 변화율을 결과표의 별도 열에 적습니다.

**종단 간 표시 지연.** 화면을 120 FPS 이상으로 촬영할 수 있는 카메라로 하나의 입력 표식과 DHU 모니터를 한 화면에 담습니다. 시제품의 공개 조작으로 두 구간을 측정할 수 있습니다.

1. **런처 선택 → 첫 도로 장면.** 런처에서 당근 TM을 선택하고, 입력 순간을 확인할 수 있는 터치 접점이나 마우스 클릭과 동기화된 램프, 그리고 첫 도로 장면을 촬영합니다. 앱 첫 실행과 이미 실행 중인 재진입은 따로 집계합니다.
2. **재생 재시작 입력 → 처음 장면으로 전환.** 18초 녹화의 첫 1초와 9~10초 정차 장면을 먼저 저장해 차량 위치·차선 모양을 구분할 수 있는 지점을 정합니다. 자동 루프와 멀리 떨어진 정차 구간에 DHU의 **녹화 재생 · 처음부터**를 누릅니다. 입력 표식부터 투사 화면이 처음 장면으로 돌아오는 프레임까지 같은 카메라로 촬영합니다. 이 수치는 재생 제어 입력부터 출력까지의 지연입니다.

촬영 영상의 입력 프레임과 첫 표시 프레임 사이 PTS 차이를 구합니다. 조건마다 20회 이상 측정해 중앙값, 95백분위수, 촬영률을 함께 기록합니다. 각 표식 판독에 한 프레임 오차가 있으면 120 FPS 촬영에서 두 경계의 보수적 오차 범위는 약 ±17 ms입니다.

주행 중 **입력 프레임 → 화면 표시** 지연까지 측정하려면 동일한 사건을 송신할 때 외부 표식을 내고, 그 사건에 대응하는 구별 가능한 화면 변화와 표식을 한 영상에서 관측해야 합니다. 현재 데모의 내부 재생 시각이나 폰과 DHU에서 각각 시작한 데모의 시각 차이로는 이 지연을 계산할 수 없습니다. 두 끝점을 관측한 표본만 주행 중 종단 간 지연으로 보고합니다.
