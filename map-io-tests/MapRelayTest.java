package kr.carrot.mapshare;

import java.io.*;
import java.net.*;
import java.util.concurrent.atomic.AtomicInteger;
import kr.carrot.maplink.MapGrid;

public final class MapRelayTest {
    static void check(boolean pass) { if (!pass) throw new AssertionError(); }
    static String request(int port, String path, String pin) throws IOException {
        try (Socket peer = new Socket("127.0.0.1", port)) {
            peer.setSoTimeout(3000);
            peer.getOutputStream().write(("GET " + path + " HTTP/1.1\r\nX-TM-Code: " + pin + "\r\n\r\n").getBytes("US-ASCII"));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[512]; int n;
            while ((n = peer.getInputStream().read(b)) != -1) out.write(b, 0, n);
            return out.toString("UTF-8");
        }
    }

    static void pairingCooldown() throws Exception {
        MapRelay.PairingAttempts attempts = new MapRelay.PairingAttempts();
        InetAddress car = InetAddress.getByName("192.168.1.2"), phone = InetAddress.getByName("192.168.1.3");
        long second = java.util.concurrent.TimeUnit.SECONDS.toNanos(1);
        for (int i = 0; i < 5; i++) {
            check(!attempts.blocked(car, i * second));
            attempts.failed(car, i * second);
        }
        check(attempts.blocked(car, 63 * second) && !attempts.blocked(phone, 63 * second));
        check(!attempts.blocked(car, 64 * second));
        for (int i = 0; i < 4; i++) attempts.failed(car, 65 * second);
        attempts.accepted(car);
        attempts.failed(car, 66 * second);
        check(!attempts.blocked(car, 66 * second));
    }

    public static void main(String[] args) throws Exception {
        pairingCooldown();
        AtomicInteger fetches = new AtomicInteger();
        long tile = MapGrid.key(37.5664, 126.9781);
        check(MapGrid.privateHost("192.168.27.1") && !MapGrid.privateHost("127.0.0.1")
                && !MapGrid.privateHost("8.8.8.8") && !MapGrid.privateHost("10.01.1.2"));
        final MapRelay relay = new MapRelay("13572468", key -> {
            check(key == tile);
            fetches.incrementAndGet();
            return "{\"elements\":[]}".getBytes("UTF-8");
        });
        try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            Thread worker = new Thread(() -> {
                try { for (int i = 0; i < 11; i++) relay.serve(server.accept()); }
                catch (IOException e) { throw new AssertionError(e); }
            });
            worker.start();
            int port = server.getLocalPort();
            String path = "/tile/" + tile;
            check(request(port, path, "00000000").startsWith("HTTP/1.1 403"));
            check(request(port, "/tile/99999999999999999999", "13572468").startsWith("HTTP/1.1 400"));
            check(request(port, path, "13572468").endsWith("{\"elements\":[]}"));
            check(request(port, path, "13572468").startsWith("HTTP/1.1 200"));
            check(request(port, "/tile/" + (tile+1), "13572468").startsWith("HTTP/1.1 429"));
            for (int i = 0; i < 5; i++) check(request(port, path, "00000000").startsWith("HTTP/1.1 403"));
            check(request(port, path, "13572468").startsWith("HTTP/1.1 429"));
            worker.join(3000);
            check(!worker.isAlive() && fetches.get() == 1);
        }
        System.out.println("PASS paired map link: socket response, access code, invalid tile, cache and rate limit");
    }
}
