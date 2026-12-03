# Sourced by the CSV launcher and regression suite. Keep JSON in the JDK tool, outside the APK.
compile_replay() {
  local dest=$1
  shift
  local src="$root/app/src/main/java"
  local digest=dfb7bae2f404cfe0b72b4d23944698cb716b7665171812a0a4d0f5926c0fac79
  json=${TEST_ANDROID_JSON_JAR:-${XDG_CACHE_HOME:-$HOME/.cache}/tm-replay/android-json.jar}
  if [[ ! -f "$json" && -z ${TEST_ANDROID_JSON_JAR:-} ]]; then
    mkdir -p -- "$(dirname -- "$json")"
    curl -fsSL -o "$dest/android-json.jar" https://repo.maven.apache.org/maven2/com/vaadin/external/google/android-json/0.0.20131108.vaadin1/android-json-0.0.20131108.vaadin1.jar
    echo "$digest  $dest/android-json.jar" | sha256sum -c --status
    local staged
    staged=$(mktemp "$(dirname -- "$json")/.android-json.XXXXXXXX")
    if cp -- "$dest/android-json.jar" "$staged" && mv -f -- "$staged" "$json"; then :
    else rm -f -- "$staged"; return 1; fi
  fi
  echo "$digest  $json" | sha256sum -c --status || { echo 'Missing or invalid Android JSON library' >&2; return 1; }
  local -a compiler
  if command -v javac >/dev/null; then compiler=(javac)
  else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
  "${compiler[@]}" -encoding UTF-8 -cp "$json" -sourcepath "$src" -d "$dest" "$@"
}
