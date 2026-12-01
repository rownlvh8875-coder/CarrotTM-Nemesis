package kr.carrot.tmwidget;

/** Offline sunrise/sunset classification at sea level and a level horizon. */
final class Daylight {
    private static final double J2000_MILLIS = 946728000000.0; // 2000-01-01 12:00 UTC
    private static final double RISE_SET = Math.sin(Math.toRadians(-0.833));

    private Daylight() {}

    /** Longitude is positive east. Missing or out-of-range coordinates yield false. */
    static boolean isDay(long utcMillis, double latitude, double longitude) {
        if (!(latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180)) return false;
        double days = (utcMillis - J2000_MILLIS) / 86400000.0;
        // Low-precision solar coordinates (USNO Astronomical Applications).
        double anomaly = radians(357.528 + 0.9856003 * days);
        double ecliptic = radians(280.460 + 0.9856474 * days
                + 1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly));
        double obliquity = radians(23.439 - 0.0000004 * days);
        double rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic));
        double sinDeclination = Math.sin(obliquity) * Math.sin(ecliptic);
        double cosDeclination = Math.sqrt(1 - sinDeclination * sinDeclination);
        double localSidereal = radians(280.46061837 + 360.98564736629 * days + longitude);
        double lat = Math.toRadians(latitude);
        // Comparing altitude directly also works on days when the Sun never rises or never sets.
        double sinAltitude = Math.sin(lat) * sinDeclination
                + Math.cos(lat) * cosDeclination * Math.cos(localSidereal - rightAscension);
        return sinAltitude >= RISE_SET;
    }

    private static double radians(double degrees) {
        return Math.toRadians(degrees % 360.0);
    }
}
