package kr.carrot.tmwidget;

import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Reads the public HMG-API mod interfaces. Call only from a worker. */
final class HmgRead {
    private static final String DAEMON = "/system/bin/hmgapid";
    private static final String HOME_WIFI = "/data/hmgapi/public/wifi.json";
    private static final int MAX_REPLY = 4096;

    private HmgRead() {}

    static Map<String, String> vehicle(String... names) throws IOException {
        String[] args = new String[names.length + 2];
        args[0] = DAEMON;
        args[1] = "vehicle";
        for (int i = 0; i < names.length; i++) {
            String name = names[i];
            if (!("speed".equals(name) || "gear.park".equals(name) || "steering.angle".equals(name)
                    || "brake.pressure".equals(name) || "parked".equals(name))) {
                throw new IllegalArgumentException("Unsupported vehicle reading");
            }
            args[i + 2] = name;
        }
        return parseVehicle(readReply(args), names);
    }

    static Map<String, String> parseVehicle(String reply, String... names) {
        Map<String, String> result = new LinkedHashMap<String, String>();
        for (String line : reply.split("\n")) {
            int split = line.indexOf(' ');
            if (split < 1) continue;
            String name = line.substring(0, split);
            for (String requested : names) {
                if (name.equals(requested)) {
                    result.put(name, line.substring(split + 1).trim());
                    break;
                }
            }
        }
        return result;
    }

    private static String readReply(String[] args) throws IOException {
        Process child = new ProcessBuilder(args).redirectErrorStream(true).start();
        long deadline = System.nanoTime() + 1_500_000_000L;
        byte[] buffer = new byte[256];
        ByteArrayOutputStream reply = new ByteArrayOutputStream();
        try (InputStream stream = child.getInputStream()) {
            while (System.nanoTime() < deadline) {
                int queued = stream.available();
                if (queued > 0) {
                    int count = stream.read(buffer, 0, Math.min(queued, buffer.length));
                    if (count > 0) {
                        if (reply.size() + count > MAX_REPLY) throw new IOException("HMG-API reply too long");
                        reply.write(buffer, 0, count);
                        continue;
                    }
                }
                int status;
                try { status = child.exitValue(); }
                catch (IllegalThreadStateException running) {
                    try { Thread.sleep(16); }
                    catch (InterruptedException cancelled) {
                        Thread.currentThread().interrupt();
                        throw new IOException("HMG-API read interrupted", cancelled);
                    }
                    continue;
                }
                if (stream.available() > 0) continue;
                if (status != 0) throw new IOException("HMG-API read unavailable");
                return reply.toString("UTF-8");
            }
            throw new IOException("HMG-API read timed out");
        } finally {
            child.destroy();
        }
    }

    static boolean homeWifiUp() {
        try (InputStream stream = new FileInputStream(HOME_WIFI)) {
            ByteArrayOutputStream reply = new ByteArrayOutputStream();
            byte[] buffer = new byte[256];
            int count;
            while ((count = stream.read(buffer)) > 0) {
                if (reply.size() + count > MAX_REPLY) return false;
                reply.write(buffer, 0, count);
            }
            return "up".equals(new JSONObject(reply.toString("UTF-8")).optString("state"));
        } catch (IOException | JSONException | SecurityException unavailable) {
            return false;
        }
    }
}
