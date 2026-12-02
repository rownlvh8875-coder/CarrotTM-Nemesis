package kr.carrot.mapshare;

import java.io.*;
import java.net.*;
import kr.carrot.maplink.MapGrid;

final class OverpassSource implements MapRelay.Source {
    private static final String BASE = "https://ovp.dresel.systems/api-as/interpreter";
    private final String template;
    private HttpURLConnection active;
    private boolean closed;

    OverpassSource(InputStream template) throws IOException {
        try (InputStream in = template) { this.template = new String(read(in, 16384), "UTF-8"); }
    }

    @Override public byte[] get(long key) throws IOException {
        String query = template.replace("{bbox}", MapGrid.bbox(key));
        HttpURLConnection conn = (HttpURLConnection)new URL(BASE + "?data=" + URLEncoder.encode(query, "UTF-8")).openConnection();
        synchronized (this) {
            if (closed) throw new InterruptedIOException();
            active = conn;
        }
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(25000);
            conn.setUseCaches(false);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "CarrotTM-MapShare/1.0");
            if (conn.getResponseCode() != 200) throw new IOException("지도 서버 상태 " + conn.getResponseCode());
            try (InputStream in = conn.getInputStream()) {
                byte[] data = read(in, 2 * 1024 * 1024);
                // A timed-out Overpass query can return HTTP 200 with a partial result.
                try (android.util.JsonReader reader = new android.util.JsonReader(
                        new InputStreamReader(new ByteArrayInputStream(data), "UTF-8"))) {
                    boolean complete = false;
                    reader.beginObject();
                    while (reader.hasNext()) {
                        String field = reader.nextName();
                        if ("remark".equals(field)) throw new IOException("불완전한 지도 응답");
                        if ("elements".equals(field)) complete = reader.peek() == android.util.JsonToken.BEGIN_ARRAY;
                        reader.skipValue();
                    }
                    reader.endObject();
                    if (!complete || reader.peek() != android.util.JsonToken.END_DOCUMENT) throw new IOException("지도 응답 형식 오류");
                } catch (IllegalStateException invalid) { throw new IOException("지도 응답 형식 오류", invalid); }
                return data;
            }
        } finally {
            synchronized (this) { active = null; }
            conn.disconnect();
        }
    }

    synchronized void close() {
        closed = true;
        if (active != null) active.disconnect();
    }

    private static byte[] read(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream result = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int count;
        while ((count = in.read(buf)) != -1) {
            if (result.size() + count > limit) throw new IOException("지도 응답 크기 초과");
            result.write(buf, 0, count);
        }
        return result.toByteArray();
    }
}
