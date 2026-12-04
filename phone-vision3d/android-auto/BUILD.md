# Android Auto 프로토타입 빌드

이 디렉터리에서 휴대폰 런처와 Android Auto 투사 서비스를 같은 APK로 빌드합니다. 프로토타입의 패키지는 `com.carrotvision3d.stm`이고 버전은 `2.19-aa.1`(versionCode 22)입니다. 일반 휴대폰판 `2.19`(21)은 상위 디렉터리에서 빌드합니다. [일반 휴대폰판 빌드](../BUILD.md)

## 도구

Linux에서 Python 3.9 이상, OpenJDK 17 JDK, Android SDK Platform 35와 Build Tools 35.0.0을 준비합니다. 검증에는 Temurin 17.0.21.1+2와 플랫폼 revision 2를 사용했습니다. `JAVA_HOME`은 설치한 JDK 경로로 설정합니다.

```sh
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="$HOME/Android/Sdk"
sdkmanager 'platforms;android-35' 'build-tools;35.0.0'
cd phone-vision3d/android-auto
```

저장소의 Gradle Wrapper는 Gradle 8.10.2 배포 ZIP의 SHA-256을 확인합니다. Google Maven의 Android Gradle Plugin 8.8.2와 AndroidX Car App Library의 `app`, `app-projected` 1.7.0을 사용합니다. 런타임과 테스트의 전이 의존성 버전은 `gradle.lockfile`에 고정합니다. 플랫폼 `android.jar`의 검증 당시 SHA-256은 `4566663c3876e022b4fa4ced8c8697c4ab1688267f090114fd92d027b32e619b`입니다. [Gradle 체크섬](https://gradle.org/release-checksums/) · [AndroidX Car App 릴리스](https://developer.android.com/jetpack/androidx/releases/car-app)

## 빌드와 검사

```sh
python3 build_apk.py
./gradlew testReleaseUnitTest
```

첫 실행에서 Gradle과 Maven 의존성을 내려받습니다. 캐시를 준비한 뒤에는 `python3 build_apk.py --offline`으로 빌드합니다. 기본 결과물은 `build/dist/carrot-vision3d-v2.19-aa.1-santafe-tm-unsigned.apk`입니다. 어댑터 테스트에는 JUnit 4.13.2, AndroidX `app-testing` 1.7.0, Robolectric 4.14.1을 사용합니다. 결과는 `build/reports/tests/testReleaseUnitTest/index.html`에 저장됩니다.

Gradle은 `../android/`의 휴대폰 Java 소스·리소스·매니페스트와 `src/main/`의 투사 서비스를 합칩니다. Android Auto 진입점은 `com.carrotvision3d.app.ProjectionService`이며 최소 Car API 수준은 1입니다. 웹 자산은 `../www/`에서 APK의 `assets/www/`로 복사합니다. 빌드 스크립트는 해당 파일의 경로와 바이트를 원본과 대조하고 최종 APK에서 패키지·버전, DEX 진입점, 매니페스트와 템플릿 선언을 확인합니다.

## 기존 휴대폰 인증서로 서명

두 환경 변수에 보관 중인 키 저장소와 암호 파일의 절대 경로를 지정합니다. 기본 키 별칭은 `santafe-tm`입니다.

```sh
export PHONE_SIGNING_STORE=/path/to/existing-phone-keystore.p12
export PHONE_SIGNING_PASS_FILE=/path/to/existing-password-file
python3 build_apk.py --offline --sign --output-dir ./build/dist
apk=build/dist/carrot-vision3d-v2.19-aa.1-santafe-tm.apk
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs "$apk"
sha256sum "$apk"
```

서명을 요청하면 먼저 Gradle clean을 실행해 이전 의존성 구성의 중간 산출물을 지웁니다. 서명에는 일반 휴대폰판의 기존 검증 코드를 사용합니다. 이 코드는 공개 인증서 SHA-256 `f9013fbd8a558edb76acdced5156823b77b212ec3ebfa104f9a427af5cdcc80c`와 일치하는 키로 APK v2·v3 서명을 적용하고, 최종 APK의 단일 서명자와 정렬을 다시 검사합니다. 같은 소스에서 재현성을 검사하려면 별도 경로에 같은 커밋을 체크아웃한 뒤 동일한 JDK·SDK로 각각 빌드하고 두 APK를 `cmp`로 비교합니다.

기존 서명의 휴대폰판 위에 `adb install -r "$apk"`로 업데이트할 수 있습니다. 프로토타입 설치 뒤 Android 패키지 관리자는 versionCode가 더 낮은 일반판 21로의 일반 업데이트를 차단합니다. 프로토타입을 삭제하면 앱의 로컬 설정과 데이터도 삭제됩니다. 갤럭시와 개발용 헤드 유닛 연결 절차는 별도 안내에 있습니다. [DHU 시험 절차](DHU.md)
