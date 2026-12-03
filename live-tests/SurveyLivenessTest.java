package kr.carrot.tmwidget;

/** Optional telemetry is visible in diagnostics while waiting for the original road stream. */
public final class SurveyLivenessTest {
    public static void main(String[] args) {
        try {
            verify(Integer.parseInt(args[0]));
            System.exit(0);
        } catch (Exception | AssertionError failure) {
            failure.printStackTrace();
            System.exit(1);
        }
    }

    private static void verify(int port) throws Exception {
        LiveClient client = new LiveClient("127.0.0.1", port);
        try {
            client.start();
            long deadline = System.nanoTime() + 15_000_000_000L;
            boolean sawSurvey = false;
            while (System.nanoTime() < deadline) {
                RoadFrame road = client.snapshot();
                if (road != null && road.speedKph == 54 && sawSurvey) {
                    System.out.println("PASS survey-only packets recorded without masking road timeout; road connection recovered");
                    return;
                }
                if (client.surveyStatus().contains("hasFix=1")) {
                    sawSurvey = true;
                    if (client.connected()) throw new AssertionError("Survey-only connection marked road stream healthy");
                }
                Thread.sleep(25);
            }
            throw new AssertionError("Road watchdog did not reconnect");
        } finally {
            client.close();
        }
    }
}
