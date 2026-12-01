#!/bin/sh
# Run the observer with the SDK callback classes and a host stand-in for method registration.
set -eu
project=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
runtime=${HMGAPI_SDK:?Set HMGAPI_SDK to the unpacked official SDK}/lib/hmgapi-runtime.jar
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes"
cat > "$work/LoadedApp.java" <<'JAVA'
package hmgapi.hook;
public final class LoadedApp {
    public final String packageName, processName;
    public final ClassLoader classLoader = getClass().getClassLoader();
    public LoadedApp(String packageName, String processName) {
        this.packageName = packageName;
        this.processName = processName;
    }
}
JAVA
cat > "$work/ModContext.java" <<'JAVA'
package hmgapi.hook;
import java.lang.reflect.Member;
import java.util.*;
public final class ModContext {
    final Set<String> requested = new HashSet<>();
    final Map<String, MethodHook> callbacks = new HashMap<>();
    final List<String> log = new ArrayList<>();
    Boolean discover;
    public boolean settingBoolean(String key, boolean fallback) {
        return "observe_all_processes".equals(key) && discover != null ? discover : fallback;
    }
    public Member hook(ClassLoader loader, String point, MethodHook hook) {
        if (!requested.add(point)) throw new AssertionError("Hook registered twice: " + point);
        if (point.endsWith("update_tbt_sub_info_2c")) throw new IllegalArgumentException("Unavailable on fixture");
        callbacks.put(point, hook);
        try { return Object.class.getMethod("toString"); }
        catch (NoSuchMethodException impossible) { throw new AssertionError(impossible); }
    }
    public void log(String text) { log.add(text); }
}
JAVA
cat > "$work/NavProbeTest.java" <<'JAVA'
package hmgapi.hook;
import java.util.*;
import kr.carrot.tmprobe.NavigationProbe;

public final class NavProbeTest {
    private static final String PREFIX = "framework.navigation_cluster.";
    public static void main(String[] args) throws Throwable {
        String stock = "com.mnsoft.navi";
        String projection = "com.google.android.projection.sink";
        ModContext defaultProjection = load(projection, projection, null);
        check(defaultProjection.requested.isEmpty() && defaultProjection.log.isEmpty(), "Default scope must skip projection");
        check(load(stock, projection, null).requested.isEmpty(), "Default scope must also check process name");
        Set<String> expected = new HashSet<>();
        for (String point : new String[]{"update_tp_turn_list", "update_tp_turn_list_new",
                "update_tp_lane_info", "update_remain_dis", "update_tbt_info", "update_tbt_sub_info",
                "update_tbt_sub_info_b", "update_tbt_sub_info2", "update_tbt_sub_info2_b",
                "update_tbt_sub_info_2c", "update_tp_crossroad_name", "update_tp_destination_name"}) {
            expected.add(PREFIX + point);
        }
        ModContext stockProcess = load(stock, stock + ":guidance", null);
        check(stockProcess.requested.equals(expected), "Stock process must observe all 12 navigation points");
        check(stockProcess.log.contains("unavailable " + stock + ":guidance update_tbt_sub_info_2c"), "Missing point must be diagnosable");
        check(load(projection, "", true).requested.isEmpty(), "Process must be identifiable");
        ModContext projectionProcess = load(projection, projection, true);
        check(projectionProcess.requested.equals(expected), "Discovery must observe the projection process");
        check(projectionProcess.log.isEmpty(), "Discovery must omit startup logs from other processes");
        invoke(projectionProcess, "update_tbt_info");
        invoke(projectionProcess, "update_tbt_info");
        invoke(projectionProcess, "update_tp_crossroad_name");
        check(projectionProcess.log.equals(Arrays.asList("called " + projection + " update_tbt_info",
                "called " + projection + " update_tp_crossroad_name")), "Record first calls by process and hook only");
        ModContext other = load("com.other.navigation", "com.other.navigation", true);
        invoke(other, "update_tbt_info");
        check(other.log.equals(Collections.singletonList("called com.other.navigation update_tbt_info")),
                "The same hook must be recorded independently in a different process");
        System.out.println("PASS stock scope, 12 points, failed registration and per-process first calls");
    }

    private static ModContext load(String pkg, String process, Boolean discover) {
        ModContext context = new ModContext();
        context.discover = discover;
        new NavigationProbe().appLoaded(context, new LoadedApp(pkg, process));
        return context;
    }

    private static void invoke(ModContext context, String point) throws Throwable {
        Object[] args = {"private destination"};
        MethodHook.Param call = new MethodHook.Param(null, null, args.clone());
        MethodHook hook = context.callbacks.get(PREFIX + point);
        hook.beforeHookedMethod(call);
        hook.afterHookedMethod(call);
        check(Arrays.equals(call.args, args) && !call.returnEarly && call.getThrowable() == null,
                "The observer must leave arguments and return state alone");
    }

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }
}
JAVA
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
"$@" -encoding UTF-8 -classpath "$runtime" -d "$work/classes" "$work"/*.java \
    "$project/nemesis-nav-probe/src/kr/carrot/tmprobe/NavigationProbe.java"
java -cp "$work/classes:$runtime" hmgapi.hook.NavProbeTest
