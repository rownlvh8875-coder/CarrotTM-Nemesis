package kr.carrot.tmprobe;

import hmgapi.hook.LoadedApp;
import hmgapi.hook.MethodHook;
import hmgapi.hook.ModContext;
import hmgapi.hook.ModEntry;

import java.util.concurrent.atomic.AtomicBoolean;

public final class NavigationProbe extends ModEntry {
    private static final String STOCK_NAV = "com.mnsoft.navi";
    private static final String[] POINTS = {
            "update_tp_turn_list", "update_tp_turn_list_new", "update_tp_lane_info", "update_remain_dis",
            "update_tbt_info", "update_tbt_sub_info", "update_tbt_sub_info_b", "update_tbt_sub_info2",
            "update_tbt_sub_info2_b", "update_tbt_sub_info_2c", "update_tp_crossroad_name",
            "update_tp_destination_name"
    };

    @Override public void appLoaded(ModContext mod, LoadedApp app) {
        String process = app.processName;
        if (process == null || process.isEmpty()) return;
        boolean stock = STOCK_NAV.equals(app.packageName)
                && (STOCK_NAV.equals(process) || process.startsWith(STOCK_NAV + ":"));
        if (!stock && !mod.settingBoolean("observe_all_processes", false)) return;

        if (stock) mod.log("process loaded: " + process);
        for (String point : POINTS) {
            observe(mod, app, point, stock);
        }
    }

    private static void observe(final ModContext mod, LoadedApp app, final String point,
                                boolean logRegistration) {
        final String process = app.processName;
        final AtomicBoolean recorded = new AtomicBoolean();
        MethodHook listener = new MethodHook() {
            @Override protected void afterHookedMethod(Param param) {
                if (!recorded.get() && recorded.compareAndSet(false, true)) {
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
        if (logRegistration) {
            mod.log((installed ? "watching " : "unavailable ") + process + " " + point);
        }
    }
}
