# Android 휴대폰판 빌드

> 2.32부터 정식 패키지와 서명이 새로 정해졌습니다. Android 8.0 이상에서 이전 앱과 함께 설치할 수 있습니다. [설치와 검증](../docs/phone-vision3d.md) · [2.36.12 정식 릴리스](https://github.com/rownlvh8875-coder/CarrotTM-Nemesis/releases/tag/phone-v2.36.12)

이 프로젝트는 `www/index.html`과 ES 모듈, `android/com/`의 Java 코드 전체, `android/res/`의 리소스로 APK를 만듭니다. 저장소의 기본 모델로는 로컬 SDK만으로 빌드할 수 있습니다. 2.36.10부터 정식 APK의 내 차 외장은 외부 빌드 입력으로 지정합니다.

## 도구 준비

Linux 또는 Windows에서 Python 3.9 이상, OpenJDK 21 JDK와 Android SDK를 준비합니다. `java`, `keytool`이 있는 JDK를 사용합니다. Android Studio의 SDK Manager 또는 다음 명령으로 Android SDK Platform 35와 Build Tools 35.0.0을 설치합니다.

```sh
sdkmanager 'platforms;android-35' 'build-tools;35.0.0'
export ANDROID_HOME="$HOME/Android/Sdk"
```

`ANDROID_HOME`에는 설치한 SDK 경로를 지정합니다. 검증 당시 Linux x86_64에서 사용한 플랫폼은 API 35 revision 2였으며 `platforms/android-35/android.jar`의 SHA-256은 `4566663c3876e022b4fa4ced8c8697c4ab1688267f090114fd92d027b32e619b`입니다. Build Tools의 `lib/d8.jar` SHA-256은 `305622ad00535684534eb8f742cbf5e628a9abc09d8ea4d39d1babb95bf0cee5`입니다.

## 빌드

`phone-vision3d/`에서 실행합니다.

개인 시험판은 `python tools/build_personal.py`로 빌드합니다. 시험판 매니페스트를 읽어 `build/CarrotTM-Trial-<버전>-unsigned.apk`를 만듭니다. 이 파일은 미서명으로 바로 설치할 수 없습니다. 기존 시험판과 같은 키로만 서명하며 공개 릴리스에는 첨부하지 않습니다. Windows 한글 경로에서는 기본 출력 폴더를 사용하면 AAPT2와 zipalign이 프로젝트 상대 경로로 실행됩니다.

개인 모델이 있으면 시험판 빌드가 `private/santafe-tm-2021.glb`와 `private/NOTICE.txt`를 빌드 임시 폴더에만 적용합니다. 2021년형 외장의 전장과 축 위치를 유지하며 차량의 실제 제어에는 관여하지 않습니다. 차종 모델과 원작자 표시는 APK의 `assets/www/models/`에서 확인할 수 있습니다. 개인 모델이 없으면 저장소의 기본 모델로 빌드합니다. `private/`와 이 파일을 포함한 백업은 GitHub에 게시하지 않습니다.

개인 APK의 `assets/www`를 별도 폴더에 풀고 `TRIAL_WWW`에 그 절대 경로를 지정한 뒤 `node tests/vehicle-driving.cjs`를 실행하면 실제 포함된 모델의 휠, 조향과 조명을 확인합니다. 두 환경변수 `TRIAL_WWW`와 `RELEASE_WWW`를 모두 생략하면 저장소의 기본 모델을 검사합니다.

### 정식판용 내 차 외장

정식 배포 시 `--release-ego`로 지정한 모바일 GLB의 SHA-256을 확인하고 APK 안에서만 내 차 모델을 교체합니다. 자세한 출처는 [2.36.10 모델 기록](docs/traffic-23610.md)과 [원작 기록](docs/traffic-2369.md)에 있습니다. 원본 ZIP과 GLB는 Git에 추가하지 않습니다.

2.36.10부터 쓰는 외장은 저장소에 없는 별도 파일입니다. 전달받은 `santafe-tm-2021.glb`를 소스 폴더 밖에 두고 SHA-256이 `614ee6e882f030b72b76161dc14884f3fde022750594cf578e5b0d6e9b23c122`인지 확인합니다. 2.36.9 APK에서 꺼낸 이전 외장, 다른 파일이나 원본 Draco 모델을 지정하면 빌드가 중단됩니다.

```sh
python3 tools/build_apk.py --release-ego /local/santafe-tm-2021.glb
```

정식 APK의 `assets/www`를 별도 폴더에 풀고 `RELEASE_WWW`에 해당 경로를 지정한 뒤 `node --test tests/santafe-mobile.test.mjs`와 `node tests/vehicle-driving.cjs`로 차체, 휠, 조명, 미리보기와 주변 모델 분리를 확인합니다.

### 기본 모델로 로컬 빌드

아래 명령은 저장소의 기본 모델을 사용하는 미서명 빌드입니다.

```sh
python3 tools/build_apk.py
```

Windows PowerShell에서는 `py tools/build_apk.py`를 실행합니다. 결과는 `build/CarrotTM-<버전>-unsigned.apk`입니다. 스크립트가 `aapt2`로 매니페스트와 리소스를 컴파일하고, Java 소스를 컴파일한 뒤 D8으로 DEX를 만듭니다. `www/` 전체를 `assets/www/`에 넣고 `zipalign`을 실행합니다. 다른 경로에서 생성한 웹 파일을 사용할 때는 `--assets /경로/웹루트`를 지정합니다. 버전 이름과 코드는 `android/AndroidManifest.xml`에서 관리합니다.

## 휴대폰 서명과 업데이트 확인

키를 보관하는 환경에서만 서명합니다. `PHONE_SIGNING_STORE`에 정식 PKCS#12 경로를 지정합니다. 서명 암호는 운영체제의 비밀 저장소에서 자식 프로세스의 `PHONE_SIGNING_SECRET`으로 전달하거나, 접근을 제한한 기존 로컬 파일을 `PHONE_SIGNING_PASS_FILE`로 지정합니다. 별칭은 `carrottm-release`입니다. 다른 별칭이 필요하면 `PHONE_SIGNING_ALIAS`를 사용합니다. 개인키와 암호를 소스, 명령줄, 로그, 릴리스에 넣지 마세요.

```sh
python3 tools/build_apk.py --release-ego /local/santafe-tm-2021.glb --sign
apk=build/CarrotTM-2.36.12.apk
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs "$apk"
"$ANDROID_HOME/build-tools/35.0.0/aapt2" dump badging "$apk"
sha256sum "$apk"
```

서명 전에 공개 인증서의 SHA-256을 검사하고 서명 뒤 완성된 APK의 인증서를 다시 검사합니다. 패키지는 `com.carrottm.nemesis`, 소스 버전은 `2.36.12` / `56`, 휴대폰 인증서는 `2847b7d414f03845144d7d38851fed70384345bc6a3c4c5447be9b150499a0d9`입니다. Android 8.0 이상에서 사용할 수 있게 APK 서명 방식 v2와 v3를 사용합니다.

같은 커밋의 독립된 두 체크아웃을 동일한 JDK, SDK, Python, zlib로 빌드한 뒤 APK를 `cmp`로 비교할 수 있습니다. 빌드는 파일의 수정 시각과 체크아웃 경로를 ZIP에 기록하지 않습니다. 소스의 versionCode는 Android 매니페스트에서 확인합니다. 기존 2.21과 시험판은 패키지와 서명이 다릅니다. 패키지와 서명 인증서가 같으면 업데이트 후 저장된 지도와 설정을 유지합니다. 시험 빌드는 로컬과 개인 기기에서 검증합니다.

```sh
adb install -r "$apk"
adb shell am start -n com.carrottm.nemesis/com.carrotvision3d.app.MainActivity
```

## 배포 절차와 자동 업데이트

1. `node --test tests/*.test.mjs`로 시험합니다. 로컬 시험 빌드는 `python tools/build_personal.py`로 만들며, 시험판에는 설치 권한과 업데이트 경로가 없습니다.
2. 업데이트 판정은 JDK와 [org.json](https://repo.maven.apache.org/maven2/org/json/json/20250517/)을 사용해 아래와 같이 확인합니다. Android 빌드에서는 플랫폼 내장 구현을 사용합니다. Windows의 클래스 경로 구분자는 세미콜론입니다.

```sh
javac -encoding UTF-8 -d build/tests -cp json-20250517.jar android/com/carrotvision3d/app/PhoneRelease.java tests/PhoneReleaseTest.java
java -cp "build/tests:json-20250517.jar" com.carrotvision3d.app.PhoneReleaseTest
javac -encoding UTF-8 -d build/tests android/com/carrotvision3d/app/StateSocket.java android/com/carrotvision3d/app/StateRelay.java tests/StateSocketTest.java
java -cp build/tests com.carrotvision3d.app.StateSocketTest
```

3. 병합한 커밋에서 `phone-v<버전>` 정식 릴리스 초안을 만듭니다. `CarrotTM-<버전>.apk`와 `SHA256SUMS.txt`를 첨부합니다. GitHub가 반환한 APK의 `digest`와 크기를 확인하고 최신 정식판으로 공개합니다. 공개 파일을 다시 내려받아 해시, 패키지, 버전, v2/v3 서명, 인증서와 정렬을 확인합니다.
4. `PhoneReleaseTest` 뒤에 이전 버전, 공개 버전, 비어 있는 출력 경로를 순서대로 지정하면 실제 최신 릴리스에서 다운로드 경로와 해시를 확인할 수 있습니다. 시험판과 소스 릴리스는 최신 정식판으로 지정하지 않습니다.

## Android 호스트의 복원 기준

원래의 Android 프로젝트를 확인할 수 없어, 공개 2.18 APK의 매니페스트, 리소스와 DEX를 읽어 호스트 동작을 Java로 복원했습니다. 이 APK의 SHA-256은 `e35bd0bf2e30481323ab63756f99f34a9cc8db7fddc5dcbe66fde9cbaf68dcc3`입니다. 복원한 항목은 WebView 생명주기와 뒤로가기, 핫스팟 콤마 찾기, 녹화 저장, 티맵·네이버지도 실행 및 런처 리소스입니다. [2.18 공개 기준본](https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/01edd53e1f5c5dc06de2ebeccfff0429f909667b/phone-v2.18/carrot-vision3d-v2.18-santafe-tm.apk) · [웹 소스의 복원 범위](SOURCE.md)

`http://appassets.androidplatform.net` 주소를 사용합니다. 2.32부터 새 패키지의 WebView 저장소를 사용합니다. Android 클라이언트는 앱 시작 문서만 화면으로 열고, 실행할 JavaScript는 앱에 포함된 파일로 제한합니다. 콤마의 주행 데이터는 `StateSocket`이 핫스팟에서 직접 받아 화면에 전달합니다. 파일 선택은 Android 시스템 문서 선택기를 사용합니다. 발열 상태는 Android 10 이상에서 앱이 포그라운드로 요청한 OS 상태값이며, 지원하지 않는 기기에서는 값이 없습니다.
