package kr.carrot.mapshare;

import java.io.*;
import java.net.Socket;
import java.net.InetAddress;
import java.util.LinkedHashMap;
import java.util.concurrent.TimeUnit;
import java.security.MessageDigest;
import kr.carrot.maplink.MapGrid;

/** A single authenticated tile resource on the tether interface. One request per connection. */
final class MapRelay {
    interface Source { byte[] get(long key) throws IOException; }
    // MapService serves peers sequentially. Attempts and cooldowns live only for this sharing session.
    static final class PairingAttempts {
        private static final long WINDOW = TimeUnit.SECONDS.toNanos(60);
        private static final int LIMIT = 5, MAX_PEERS = 32;
        private final LinkedHashMap<InetAddress, Failure> peers = new LinkedHashMap<>(8, 0.75f, true);

        private static final class Failure {
            int count;
            long started;
            Failure(long now) { started = now; }
        }

        boolean blocked(InetAddress peer, long now) {
            Failure failure = peers.get(peer);
            if (failure == null) return false;
            if (now - failure.started >= WINDOW) {
                peers.remove(peer);
                return false;
            }
            return failure.count >= LIMIT;
        }

        void failed(InetAddress peer, long now) {
            Failure failure = peers.get(peer);
            if (failure == null || now - failure.started >= WINDOW) {
                if (failure == null && peers.size() == MAX_PEERS) peers.remove(peers.keySet().iterator().next());
                failure = new Failure(now);
                peers.put(peer, failure);
            }
            if (++failure.count == LIMIT) failure.started = now;
        }

        void accepted(InetAddress peer) { peers.remove(peer); }
    }

    private final PairingAttempts attempts = new PairingAttempts();
    private final Source source;
    private final byte[] code;
    private long lastKey = MapGrid.NONE, nextFetch;
    private byte[] lastReply;
    volatile int supplied;
    volatile String status = "차량 요청 대기";

    MapRelay(String code, Source source) throws IOException {
        if (!code.matches("[0-9]{8}")) throw new IOException("연결 코드 오류");
        this.code = code.getBytes("US-ASCII");
        this.source = source;
    }

    void serve(Socket socket) throws IOException {
        try (Socket peer = socket) {
            peer.setSoTimeout(3000);
            InputStream in = new BufferedInputStream(peer.getInputStream());
            ByteArrayOutputStream header = new ByteArrayOutputStream();
            int tail = 0;
            long deadline = System.nanoTime() + 3000000000L;
            while (header.size() < 4096 && System.nanoTime() < deadline) {
                int ch = in.read();
                if (ch < 0) return;
                header.write(ch);
                tail = (tail << 8) | ch;
                if (tail == 0x0d0a0d0a) break;
            }
            if (tail != 0x0d0a0d0a) { send(peer, "400 Bad Request", null); return; }
            String[] lines = header.toString("US-ASCII").split("\r\n");
            String pin = "";
            for (int i = 1; i < lines.length; i++) {
                int split = lines[i].indexOf(':');
                if (split > 0 && "X-TM-Code".equalsIgnoreCase(lines[i].substring(0, split))) {
                    pin = lines[i].substring(split + 1).trim();
                }
            }
            InetAddress address = peer.getInetAddress();
            long checkedAt = System.nanoTime();
            if (attempts.blocked(address, checkedAt)) {
                send(peer, "429 Too Many Requests", null);
                return;
            }
            if (!MessageDigest.isEqual(code, pin.getBytes("US-ASCII"))) {
                attempts.failed(address, checkedAt);
                send(peer, "403 Forbidden", null);
                return;
            }
            attempts.accepted(address);
            if (!lines[0].matches("GET /tile/[0-9]{1,18} HTTP/1[.][01]")) {
                send(peer, "400 Bad Request", null); return;
            }
            long key = Long.parseLong(lines[0].substring(10, lines[0].indexOf(' ', 10)));
            if (!MapGrid.valid(key)) { send(peer, "400 Bad Request", null); return; }
            if (key != lastKey) {
                long now = System.nanoTime();
                if (now < nextFetch) { send(peer, "429 Too Many Requests", null); return; }
                nextFetch = now + 5000000000L;
                try {
                    status = "지도 서버에서 수신 중";
                    byte[] result = source.get(key);
                    if (result.length == 0 || result.length > 2 * 1024 * 1024) throw new IOException();
                    lastReply = result;
                    lastKey = key;
                } catch (IOException e) {
                    status = "지도 서버 수신 실패";
                    send(peer, "502 Bad Gateway", null); return;
                }
            }
            send(peer, "200 OK", lastReply);
            supplied++;
            status = "차량에 지도 전달 완료";
        }
    }

    private static void send(Socket peer, String result, byte[] body) throws IOException {
        OutputStream out = peer.getOutputStream();
        String header = "HTTP/1.1 " + result + "\r\nContent-Type: application/json\r\nContent-Length: "
                + (body == null ? 0 : body.length) + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
        out.write(header.getBytes("US-ASCII"));
        if (body != null) out.write(body);
        out.flush();
    }
}
