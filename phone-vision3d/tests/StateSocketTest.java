package com.carrotvision3d.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** JVM test against a loopback server. No Android, network or signing key needed. */
public final class StateSocketTest {
  private interface Script { void run(InputStream in, OutputStream out) throws Exception; }

  private static final class Seen implements StateSocket.Listener {
    final List<String> events = Collections.synchronizedList(new ArrayList<>());
    @Override public void opened() { events.add("open"); }
    @Override public void text(String message) { events.add("text " + message); }
    @Override public void frame(byte[] message) { events.add("frame " + message.length + " " + (message.length > 0 ? message[0] : 0)); }
    @Override public void closed(String reason) { events.add("close " + reason); }
  }

  private static void expect(Object wanted, Object value) {
    if (!wanted.equals(value)) throw new AssertionError(wanted + " / " + value);
  }

  private static String request;

  private static String header(InputStream in) throws IOException {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    while (!bytes.toString("US-ASCII").endsWith("\r\n\r\n")) {
      int b = in.read();
      if (b < 0) throw new IOException();
      bytes.write(b);
    }
    return request = bytes.toString("US-ASCII");
  }

  private static void upgrade(InputStream in, OutputStream out) throws IOException {
    String key = header(in).replaceAll("(?s).*Sec-WebSocket-Key: ([^\r]+)\r.*", "$1");
    out.write(("HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nSEC-WebSocket-Accept: "
        + StateSocket.accept(key) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
  }

  private static void send(OutputStream out, int first, byte[] body) throws IOException {
    out.write(first);
    if (body.length < 126) out.write(body.length);
    else if (body.length < 65536) out.write(new byte[] {126, (byte) (body.length >> 8), (byte) body.length});
    else out.write(new byte[] {127, 0, 0, 0, 0, (byte) (body.length >> 24), (byte) (body.length >> 16),
        (byte) (body.length >> 8), (byte) body.length});
    out.write(body);
  }

  private static byte[] masked(InputStream in, int code) throws IOException {
    expect(128 | code, in.read());
    int size = in.read();
    expect(true, (size & 128) != 0);
    byte[] mask = new byte[4], body = new byte[size & 127];
    for (int i = 0; i < 4; i++) mask[i] = (byte) in.read();
    for (int i = 0; i < body.length; i++) body[i] = (byte) (in.read() ^ mask[i & 3]);
    return body;
  }

  private static byte[] filled(int size, int value) {
    byte[] body = new byte[size];
    Arrays.fill(body, (byte) value);
    return body;
  }

  private static List<String> play(Script script) throws Exception {
    try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
      Seen seen = new Seen();
      Throwable[] failed = {null};
      Thread peer = new Thread(() -> {
        try (Socket socket = server.accept()) {
          script.run(socket.getInputStream(), socket.getOutputStream());
        } catch (Throwable problem) { failed[0] = problem; }
      });
      peer.start();
      new StateSocket("127.0.0.1", "carState,modelV2", server.getLocalPort(), seen).run();
      peer.join(5000);
      if (failed[0] != null) throw new AssertionError(failed[0]);
      return seen.events;
    }
  }

  private static void lostPictures() {
    // A page that stalls learns that pictures are missing.
    List<String> scripts = new ArrayList<>();
    Runnable[] next = {null};
    StateRelay relay = new StateRelay("cam-1", (script, done) -> { scripts.add(script); next[0] = done; }, () -> { }, true);
    relay.opened();
    for (int i = 0; i <= StateRelay.MAX_PICTURES; i++) relay.frame(new byte[] {(byte) i});
    next[0].run();
    expect("window.__cvState?.(\"cam-1\",[[\"gap\"],[\"frame\",\"KA==\"]])", scripts.get(1));
  }

  public static void main(String[] args) throws Exception {
    if (args.length > 0) { serve(Integer.parseInt(args[0])); return; }

    // RFC 6455 example.
    expect("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=", StateSocket.accept("dGhlIHNhbXBsZSBub25jZQ=="));

    expect(true, StateSocket.valid("192.168.0.10", "carState,modelV2"));
    expect(true, StateSocket.valid("comma.local", "carState"));
    for (String host : new String[] {"", "a b", "1.2.3.4:80", "1.2.3.4/x", "a\r\nOrigin: x", "a..b", "-a"})
      expect(false, StateSocket.valid(host, "carState"));
    for (String services : new String[] {"", ",", "a&b=1", "carState ", "a\r\nX: y"})
      expect(false, StateSocket.valid("192.168.0.10", services));

    List<String> events = play((in, out) -> {
      upgrade(in, out);
      send(out, 0x81, "hello 당근".getBytes(StandardCharsets.UTF_8));
      send(out, 0x82, filled(3, 7));
      send(out, 0x82, filled(300, 8));
      send(out, 0x82, filled(70000, 9));
      send(out, 0x89, filled(4, 5));
      expect(4, masked(in, 10).length);
      send(out, 0x02, filled(10, 4));
      send(out, 0x89, new byte[0]);
      expect(0, masked(in, 10).length);
      send(out, 0x80, filled(5, 4));
      send(out, 0x88, new byte[] {3, (byte) 0xe8});
      expect(2, masked(in, 8).length);
    });
    expect(Arrays.asList("open", "text hello 당근", "frame 3 7", "frame 300 8", "frame 70000 9",
        "frame 15 4", "close closed"), events);
    // Carrot Web accepts a program only without these headers.
    expect(false, request.matches("(?is).*\r\n(origin|cookie|sec-fetch-[a-z]+|user-agent):.*"));
    expect(true, request.startsWith("GET /ws/compact_state?services=carState%2CmodelV2 HTTP/1.1\r\nHost: 127.0.0.1:"));

    try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
      Seen seen = new Seen();
      Thread camera = new Thread(new StateSocket("127.0.0.1", null, server.getLocalPort(), seen));
      camera.start();
      try (Socket socket = server.accept()) { upgrade(socket.getInputStream(), socket.getOutputStream()); }
      camera.join(5000);
      expect(true, request.startsWith("GET /ws/camera/road HTTP/1.1\r\n"));
      expect(false, request.matches("(?is).*\r\n(origin|cookie|sec-fetch-[a-z]+|user-agent):.*"));
      expect(Arrays.asList("open", "close closed"), seen.events);
    }
    lostPictures();

    for (int status : new int[] {403, 404, 503}) {
      events = play((in, out) -> {
        header(in);
        out.write(("HTTP/1.1 " + status + " No\r\nContent-Length: 0\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
      });
      expect(Collections.singletonList("close http-" + status), events);
    }
    expect(Collections.singletonList("close protocol"), play((in, out) -> {
      header(in);
      out.write("SSH-2.0-x\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
    }));
    expect(Collections.singletonList("close protocol"), play((in, out) -> {
      header(in);
      out.write("HTTP/1.1 101 x\r\nSec-WebSocket-Accept: wrong\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
    }));
    expect(Arrays.asList("open", "close protocol"), play((in, out) -> {
      upgrade(in, out);
      out.write(new byte[] {(byte) 0x82, 127, 0, 0, 0, 1, 0, 0, 0, 0}); // 4 GiB
    }));
    expect(Arrays.asList("open", "close closed"), play((in, out) -> upgrade(in, out)));

    int free;
    try (ServerSocket server = new ServerSocket(0)) { free = server.getLocalPort(); }
    Seen refused = new Seen();
    new StateSocket("127.0.0.1", "carState", free, refused).run();
    expect(Collections.singletonList("close refused"), refused.events);

    // The page leaving is not a lost connection.
    try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
      Seen quiet = new Seen();
      StateSocket socket = new StateSocket("127.0.0.1", "carState", server.getLocalPort(), quiet);
      Thread thread = new Thread(socket);
      thread.start();
      try (Socket peer = server.accept()) {
        upgrade(peer.getInputStream(), peer.getOutputStream());
        while (quiet.events.isEmpty()) Thread.sleep(5);
        socket.stop();
        thread.join(3000);
      }
      expect(false, thread.isAlive());
      expect(Collections.singletonList("open"), quiet.events);
    }

    // One script at a time, in order, and the newest frames after a stall.
    List<String> scripts = new ArrayList<>();
    List<Runnable> done = new ArrayList<>();
    int[] ended = {0};
    StateRelay relay = new StateRelay("state-1", (script, next) -> { scripts.add(script); done.add(next); }, () -> ended[0]++);
    relay.opened();
    for (int i = 0; i < 200; i++) relay.frame(new byte[] {(byte) i});
    relay.closed("http-503\"]);alert(1)");
    expect(1, scripts.size());
    expect("window.__cvState?.(\"state-1\",[[\"open\"]])", scripts.get(0));
    done.get(0).run();
    expect(2, scripts.size());
    expect(StateRelay.MAX_FRAMES, scripts.get(1).split("\"frame\"", -1).length - 1);
    expect(true, scripts.get(1).contains("[\"frame\",\"xw==\"],[\"close\",\"http-503alert1\"]])"));
    done.get(1).run();
    relay.frame(new byte[] {1});
    expect(2, scripts.size());
    expect(1, ended[0]);
    System.out.println("OK");
  }

  /** Lets a browser test use the same Java code as the phone: one command a line. */
  private static void serve(int port) throws IOException {
    java.util.Map<String, StateSocket> open = new java.util.concurrent.ConcurrentHashMap<>();
    java.util.Scanner input = new java.util.Scanner(System.in, "UTF-8");
    while (input.hasNextLine()) {
      String[] part = input.nextLine().split(" ");
      if ("close".equals(part[0])) {
        StateSocket socket = open.remove(part[1]);
        if (socket != null) socket.stop();
        continue;
      }
      StateRelay relay = new StateRelay(part[1], (script, done) -> {
        synchronized (System.out) { System.out.println(script); System.out.flush(); }
        done.run();
      }, () -> open.remove(part[1]));
      StateSocket socket = new StateSocket(part[2], part[3], port, relay);
      open.put(part[1], socket);
      new Thread(socket).start();
    }
  }
}
