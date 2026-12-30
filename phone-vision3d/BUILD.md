# Android 휴대폰판 빌드

> 2.31 소스의 버전 코드는 38입니다. 공개 APK는 포함되지 않습니다. 로컬 검증 전용 패키지는 `python tools/build_personal.py`로 서명 전에 빌드할 수 있습니다. [검증 절차와 모델 안내](docs/traffic-231.md)를 참조하세요.

이 프로젝트는 `www/index.html`과 ES 모듈, `android/com/`의 Java 코드 전체, `android/res/`의 리소스로 APK를 만듭니다. 빌드 입력은 이 디렉터리 안에 있습니다. 배포 APK, 역컴파일 도구, Gradle 서버에 연결하지 않고도 로컬 SDK로 빌드할 수 있습니다.

## 도구 준비

Linux 또는 Windows에서 Python 3.9 이상, OpenJDK 21 JDK와 Android SDK를 준비합니다. `java`, `keytool`이 있는 JDK를 사용합니다. Android Studio의 SDK Manager 또는 다음 명령으로 Android SDK Platform 35와 Build Tools 35.0.0을 설치합니다.

```sh
sdkmanager 'platforms;android-35' 'build-tools;35.0.0'
export ANDROID_HOME="$HOME/Android/Sdk"
```

`ANDROID_HOME`에는 설치한 SDK 경로를 지정합니다. 검증 당시 Linux x86_64에서 사용한 플랫폼은 API 35 revision 2였으며 `platforms/android-35/android.jar`의 SHA-256은 `4566663c3876e022b4fa4ced8c8697c4ab1688267f090114fd92d027b32e619b`입니다. Build Tools의 `lib/d8.jar` SHA-256은 `305622ad00535684534eb8f742cbf5e628a9abc09d8ea4d39d1babb95bf0cee5`입니다.

## 빌드

`phone-vision3d/`에서 실행합니다.

```sh
python3 tools/build_apk.py
```

Windows PowerShell에서는 `py tools/build_apk.py`를 실행합니다. 결과는 `build/carrot-vision3d-v2.31-santafe-tm-unsigned.apk`입니다. 스크립트가 `aapt2`로 매니페스트와 리소스를 컴파일하고, Java 소스를 컴파일한 뒤 D8으로 DEX를 만듭니다. `www/` 전체를 `assets/www/`에 넣고 `zipalign`을 실행합니다. 다른 경로에서 생성한 웹 파일을 사용할 때는 `--assets /경로/웹루트`를 지정합니다. 버전 이름과 코드는 `android/AndroidManifest.xml`에서 관리합니다.

## 휴대폰 서명과 업데이트 확인

휴대폰 배포 키를 보관하는 환경에서만 다음 명령을 실행합니다. `PHONE_SIGNING_STORE`에는 기존 저장소의 경로, `PHONE_SIGNING_PASS_FILE`에는 해당 저장소의 암호 한 줄을 보관한 로컬 파일의 경로를 지정합니다. 기본 별칭은 `santafe-tm`이며 동일한 인증서를 다른 별칭으로 보관한 경우 `PHONE_SIGNING_ALIAS`로 지정합니다.

```sh
python3 tools/build_apk.py --sign
apk=build/carrot-vision3d-v2.31-santafe-tm.apk
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs "$apk"
"$ANDROID_HOME/build-tools/35.0.0/aapt2" dump badging "$apk"
sha256sum "$apk"
```

서명 전에 공개 인증서의 SHA-256을 검사하고 서명 뒤 완성된 APK의 인증서를 다시 검사합니다. 패키지는 `com.carrotvision3d.stm`, 소스 버전은 `2.31` / `38`, 휴대폰 인증서는 `f9013fbd8a558edb76acdced5156823b77b212ec3ebfa104f9a427af5cdcc80c`입니다. Android 8.0 이상에서 사용할 수 있게 APK 서명 방식 v2와 v3를 사용합니다.

같은 커밋의 독립된 두 체크아웃을 동일한 JDK, SDK, Python, zlib로 빌드한 뒤 APK를 `cmp`로 비교할 수 있습니다. 빌드는 파일의 수정 시각과 체크아웃 경로를 ZIP에 기록하지 않습니다. 소스 `2.31`의 versionCode 38은 정식판 2.21의 27보다 높습니다. 패키지와 서명 인증서가 같으면 업데이트 후 저장된 지도와 설정을 유지합니다. 시험 빌드는 로컬과 개인 기기에서 검증합니다.

```sh
adb install -r "$apk"
adb shell am start -n com.carrotvision3d.stm/com.carrotvision3d.app.MainActivity
```

## Android 호스트의 복원 기준

원래의 Android 프로젝트를 확인할 수 없어, 공개 2.18 APK의 매니페스트, 리소스와 DEX를 읽어 호스트 동작을 Java로 복원했습니다. 이 APK의 SHA-256은 `e35bd0bf2e30481323ab63756f99f34a9cc8db7fddc5dcbe66fde9cbaf68dcc3`입니다. 복원한 항목은 WebView 생명주기와 뒤로가기, 핫스팟 콤마 찾기, 녹화 저장, 티맵·네이버지도 실행 및 런처 리소스입니다. [2.18 공개 기준본](https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/01edd53e1f5c5dc06de2ebeccfff0429f909667b/phone-v2.18/carrot-vision3d-v2.18-santafe-tm.apk) · [웹 소스의 복원 범위](SOURCE.md)

`http://appassets.androidplatform.net` 주소와 패키지 이름을 유지하여 업데이트 뒤에도 같은 WebView 저장소를 엽니다. Android 클라이언트는 앱 시작 문서만 화면으로 열고, 실행할 JavaScript는 앱에 포함된 파일로 제한합니다. 콤마는 기존 핫스팟 WebSocket으로 연결합니다. 파일 선택은 Android 시스템 문서 선택기를 사용합니다. 발열 상태는 Android 10 이상에서 앱이 포그라운드로 요청한 OS 상태값이며, 지원하지 않는 기기에서는 값이 없습니다.
