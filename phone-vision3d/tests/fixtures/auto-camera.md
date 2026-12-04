# 자동 시점 기준값

`auto-camera.tsv`에는 입력과 Java 출력이 함께 들어 있습니다. 같은 시나리오의 다음 행은 앞 행의 카메라 상태를 이어받습니다. 각 행의 시작 및 끝 시각을 포함해 `stepMs`마다 업데이트합니다. `changes`는 해당 구간에서 카메라가 움직인 횟수이고 뒤 세 값은 구간 끝의 좌우 각도(도), 높이 각도(도), 확대 비율입니다. `curve`는 차량 기준 전방 거리 x에서 왼쪽 변위가 ½ × curve × x²인 시험 경로를 만듭니다.

기준값은 보관 커밋 `ed8a290406199c1bbd1f251bcd06d5dbd12d5a5e`의 `AutoCamera`, `EgoBodyMotion.curvature`, `LaneEstimator.at`을 직접 실행해 생성했습니다. 개발 머신에서 다음 명령으로 값을 다시 만들고 대조할 수 있습니다. Bash, Git과 JDK가 필요합니다.

```sh
tmp=$(mktemp -d)
ref=ed8a290406199c1bbd1f251bcd06d5dbd12d5a5e
src=app/src/main/java/kr/carrot/tmwidget
fx=phone-vision3d/tests/fixtures
git archive "$ref" "$src" | tar -x -C "$tmp"
java -m jdk.compiler/com.sun.tools.javac.Main -encoding UTF-8 -d "$tmp" \
  "$tmp/$src"/{AutoCamera,GuidanceDisplay,NavInfo,RoadFrame,RadarTargets,Scenery,SceneryProjector,EgoBodyMotion,LaneEstimator}.java \
  "$fx/CameraReference.java"
java -cp "$tmp" kr.carrot.tmwidget.CameraReference "$fx/auto-camera.tsv" > "$tmp/result.tsv"
diff -u "$fx/auto-camera.tsv" "$tmp/result.tsv"
```
