# 개발과 배포

- 현재 개발 대상은 Android 휴대폰용 당근 TM입니다. 화면과 지도 코드는 `phone-vision3d/`, 설치 안내는 `docs/phone-vision3d.md`에서 관리합니다. 네메시스 소스와 실차 시험 기록은 `archive/nemesis` 브랜치의 참고 자료입니다.
- 휴대폰 업데이트는 기존 Android 패키지 `com.carrotvision3d.stm`과 휴대폰용 서명 인증서를 사용합니다. 배포 전에 서명을 [공개한 인증서 지문](docs/phone-vision3d.md)과 대조합니다. 개인 키와 암호는 로컬 서명 환경에만 보관합니다.
- 휴대폰 버전은 배포 커밋에 `phone-v<버전>` 태그를 붙입니다. GitHub 릴리스에 APK 다운로드, SHA-256, 설치 방법과 변경 내용을 게시하고 공개 파일을 다시 받아 검증합니다.
