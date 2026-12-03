package kr.carrot.tmwidget;

import android.content.SharedPreferences;

enum MotionOption {
    DASHES(1, "motion_dashes", "흐르는 차선 점선 (시각 효과)"),
    POSTS(2, "motion_posts", "길가 반사기둥 (시각 효과)"),
    BODY(4, "motion_body", "가감속·커브 차체 반응"),
    FLOW(8, "motion_flow", "경로 위 흐르는 빛");

    final int bit;
    final String key, label;
    MotionOption(int bit, String key, String label) {
        this.bit = bit;
        this.key = key;
        this.label = label;
    }

    static int mask(SharedPreferences prefs) {
        int mask = 0;
        for (MotionOption effect : values()) {
            if (prefs.getBoolean(effect.key, true)) mask |= effect.bit;
        }
        return mask;
    }
}
