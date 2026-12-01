package kr.carrot.tmprobe;

import hmgapi.hook.LoadedApp;
import hmgapi.hook.MethodHook;
import hmgapi.hook.ModContext;
import hmgapi.hook.ModEntry;

import java.util.concurrent.atomic.AtomicBoolean;

public final class NavigationProbe extends ModEntry {
    private static final String STOCK_NAV = "com.mnsoft.navi";
    private static final String[] POINTS = {
            "update_tp_turn_list", "update_tp_turn_list_new", "update_tp_lane_info", "update_remain_dis"
    };

    @Override public void appLoaded(ModContext mod, LoadedApp app) {
        String process = app.processName;
        if (!STOCK_NAV.equals(app.packageName) || process == null
                || !(STOCK_NAV.equals(process) || process.startsWith(STOCK_NAV + ":"))) return;

        mod.log("process loaded: " + process);
        for (String point : POINTS) {
            observe(mod, app, point);
        }
    }

    private static void observe(final ModContext mod, LoadedApp app, final String point) {
        final String process = app.processName;
        final AtomicBoolean recorded = new AtomicBoolean();
        MethodHook listener = new MethodHook() {
            @Override protected void afterHookedMethod(Param param) {
                if (recorded.compareAndSet(false, true)) {
                    mod.log("called " + process + " " + point);
                }
            }
        };
        boolean installed;
        try {
            installed = mod.hook(app.classLoader, "framework.navigation_cluster." + point, listener) != null;
        } catch (RuntimeException | LinkageError unavailable) {
            installed = false;
        }
        mod.log((installed ? "watching " : "unavailable ") + process + " " + point);
    }
}
