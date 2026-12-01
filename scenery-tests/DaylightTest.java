package kr.carrot.tmwidget;

import java.time.Instant;
import java.util.TimeZone;

public final class DaylightTest {
    private static void check(boolean value, String note) {
        if (!value) throw new AssertionError(note);
    }

    private static void sun(String utc, double lat, double lon, boolean expected) {
        check(Daylight.isDay(Instant.parse(utc).toEpochMilli(), lat, lon) == expected,
                utc + " at " + lat + ", " + lon + " expected daylight=" + expected);
    }

    private static void seoul(String utc, boolean day) {
        sun(utc, 37.5665, 126.978, day);
    }

    private static double channel(int value) {
        double c = (value & 255) / 255.0;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }

    private static double luminance(int color) {
        return .2126 * channel(color >> 16) + .7152 * channel(color >> 8) + .0722 * channel(color);
    }

    public static void main(String[] args) {
        // USNO one-day ephemerides for Seoul (UTC+9): June 21 rise/set 05:11/19:57,
        // December 1 rise/set 07:28/17:14. Bracket each published event by two minutes.
        seoul("2026-06-20T20:09:00Z", false);
        seoul("2026-06-20T20:13:00Z", true);
        seoul("2026-06-21T10:55:00Z", true);
        seoul("2026-06-21T10:59:00Z", false);
        seoul("2026-11-30T22:26:00Z", false);
        seoul("2026-11-30T22:30:00Z", true);
        seoul("2026-12-01T08:12:00Z", true);
        seoul("2026-12-01T08:16:00Z", false);
        TimeZone previous = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("Pacific/Honolulu"));
            seoul("2026-12-01T22:31:00Z", true);
        } finally {
            TimeZone.setDefault(previous);
        }
        for (int hour : new int[]{0, 6, 12, 18}) {
            String clock = hour == 0 ? "00" : hour == 6 ? "06" : String.valueOf(hour);
            String summer = "2026-06-21T" + clock + ":00:00Z";
            String winter = "2026-12-21T" + clock + ":00:00Z";
            sun(summer, 90, 0, true);
            sun(winter, 90, 0, false);
            sun(summer, -90, 25, false);
            sun(winter, -90, 25, true);
        }
        for (double longitude : new double[]{-180, 180}) {
            sun("2027-01-01T00:00:00Z", 0, longitude, true);
            sun("2027-01-01T12:00:00Z", 0, longitude, false);
        }
        sun("2027-01-01T00:00:00Z", 0, 0, false);
        sun("2027-01-01T12:00:00Z", 0, 0, true);
        sun("2027-01-01T12:00:00Z", Double.NaN, 0, false);
        sun("2027-01-01T12:00:00Z", 0, Double.POSITIVE_INFINITY, false);
        sun("2027-01-01T12:00:00Z", -91, 0, false);
        sun("2027-01-01T12:00:00Z", 0, 181, false);

        SceneTheme day = SceneTheme.DAY;
        check(day.routeHalfWidth == SceneTheme.MINIMAL.routeHalfWidth
                && day.laneHalfWidth == SceneTheme.MINIMAL.laneHalfWidth, "day road widths");
        SceneTheme.Overlay ui = day.overlay;
        for (int fg : new int[]{ui.text, ui.muted, ui.active, ui.secondaryStatus}) {
            for (int bg : new int[]{ui.panel, ui.pressed, ui.focused}) {
                check((luminance(bg) + .05) / (luminance(fg) + .05) >= 4.5, "day overlay text contrast");
            }
        }
        check(luminance(day.sceneryHaze(0xff335648, 140)) > luminance(day.sceneryHaze(0xff335648, 20)),
                "distant features blend into a brighter horizon");
        check(luminance(day.leadColor(0xffcad4d7)) > luminance(day.leadColor(0xff344655)),
                "day lead preserves material contrast");
        System.out.println("PASS Seoul sunrise/sunset, next day, dateline, UTC, poles, invalid fixes and day theme");
    }
}
