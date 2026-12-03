package kr.carrot.maplink;

/** Provider and contact shown to the public service by both Android clients. */
public final class PublicOverpass {
    public static final String USE_ASIA = "overpass_asia";
    private static final String ASIA = "https://ovp.dresel.systems/api-as/interpreter";
    private static final String ENDPOINT = "https://overpass.private.coffee/api/interpreter";
    private static final String CONTACT = " (+https://github.com/rownlvh8875-coder/CarrotTM-Nemesis)";

    public static String endpoint(boolean asia) { return asia ? ASIA : ENDPOINT; }

    public static String userAgent(String product, String version) {
        return product + (version == null || version.isEmpty() ? "" : "/" + version) + CONTACT;
    }

    private PublicOverpass() {}
}
