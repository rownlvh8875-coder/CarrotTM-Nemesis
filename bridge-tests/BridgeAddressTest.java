package kr.carrot.tmwidget;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

public class BridgeAddressTest {
    private static final long START = 1770000000000L;
    private final File primary, fallback;
    private final BridgeAddress.Cache cache = new BridgeAddress.Cache();

    private BridgeAddressTest(File dir) {
        primary = new File(dir, "primary.json");
        fallback = new File(dir, "fallback.json");
    }

    private String record(long offset, String ip, boolean tx, boolean alive) {
        return "{\"timestampMs\":" + (START + offset) + ",\"discoveredCarrotIp\":\"" + ip
                + "\",\"commaTxEnabled\":" + tx + ",\"commaAlive\":" + alive
                + ",\"targets\":\"[192.168.1.99]\", \"lastPacket\":{\"commaAlive\":true}}";
    }

    private void write(File file, String data) throws IOException {
        Files.write(file.toPath(), data.getBytes(StandardCharsets.UTF_8));
    }

    private void poll(long wallOffset, long monotonic, String expected) {
        cache.update(BridgeAddress.read(primary), BridgeAddress.read(fallback), START + wallOffset, monotonic);
        String host = cache.host(START + wallOffset, monotonic);
        if (!host.equals(expected)) throw new AssertionError("expected [" + expected + "] got [" + host + "]");
    }

    private void run() throws IOException {
        String emulator = "10.0.2.2", car = "192.168.43.189";
        poll(0, 0, "");
        write(primary, record(0, emulator, true, true));
        poll(1000, 1000, emulator);
        write(primary, "{\"timestampMs\":" + (START + 1200));
        poll(2000, 2000, emulator);
        write(fallback, record(4000, car, true, true));
        poll(4200, 4200, car);
        write(primary, record(3500, emulator, true, true));
        poll(4400, 4400, car);
        write(primary, record(4500, car, true, false));
        poll(4600, 4600, "");
        write(primary, "");
        poll(4700, 4700, "");
        write(primary, record(5000, car, true, true));
        poll(5050, 5050, car);
        write(fallback, record(5000, emulator, false, true));
        poll(5100, 5100, "");
        write(fallback, record(6000, emulator, true, true));
        poll(6100, 6100, emulator);
        // Re-reading an unchanged status never extends either expiry deadline.
        poll(17500, 18500, emulator);
        poll(35100, 36101, "");
        poll(35200, 36200, "");
        write(primary, record(36000, car, true, true));
        poll(36500, 36500, car);
        poll(66001, 36550, "");
        write(primary, record(70000, car, true, true));
        write(fallback, record(99000, emulator, true, true));
        poll(70100, 37000, car);
        long next = 71000;
        for (String invalid : new String[]{"", "0.0.0.0", "127.0.0.1", "224.0.0.1", "255.255.255.255",
                "2.4.8.256", "10.00.2.2", "10.0.2.2:7000", "2.4.3", "example.org", "+10.0.2.2"}) {
            write(primary, record(next, invalid, true, true));
            poll(next, 38000 + (next - 71000), "");
            next += 150;
        }
        write(primary, record(next, car, true, true).replace("\"commaAlive\":true,", ""));
        poll(next, 40000, "");
        write(primary, record(next, car, true, true) + "garbage");
        poll(next, 40100, "");
        write(primary, record(next, car, true, true).replace("\"targets\"", "\"extra\":\"" + 
                new String(new char[70000]).replace('\0', 'a') + "\", \"targets\""));
        poll(next, 40200, "");
        write(primary, record(next, car, true, true));
        poll(next, 40300, car);
        // A wall-clock correction cannot keep a formerly current status alive.
        poll(-86400000, 40400, "");
        write(primary, record(-86399000, car, true, true));
        poll(-86398900, 41400, car);
    }

    public static void main(String[] args) throws IOException {
        File dir = Files.createTempDirectory("tm-bridge-status-test").toFile();
        BridgeAddressTest tests = new BridgeAddressTest(dir);
        try {
            tests.run();
        } finally {
            Files.deleteIfExists(tests.primary.toPath());
            Files.deleteIfExists(tests.fallback.toPath());
            Files.deleteIfExists(dir.toPath());
        }
        System.out.println("PASS Android JSON bridge status, file fallback, revocation, clocks and IPv4");
    }
}
