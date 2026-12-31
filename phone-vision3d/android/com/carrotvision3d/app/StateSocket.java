package com.carrotvision3d.app;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;

/**
 * Receive-only WebSocket for the comma's compact driving state and its road camera.
 *
 * Carrot Web refuses sockets opened by a page of another origin, and a WebView
 * always names its page. A program that sends no Origin is accepted by both the
 * present and the earlier web, so the phone app reads the state itself.
 */
final class StateSocket implements Runnable {
  interface Listener {
    void opened();
    void text(String message);
    void frame(byte[] message);
    /** reason: closed, unreachable, refused, http-<status> or protocol. */
    void closed(String reason);
  }

  static final int PORT = 7000;
  static final int CONNECT_MS = 5000;
  // The server pings every 20 s even while no driving data is sent.
  static final int READ_MS = 45000;
  private static final int MAX_MESSAGE = 1024 * 1024;
  private static final int MAX_HEADER = 16 * 1024;

  private final String host;
  private final String path;
  private final int port;
  private final Listener listener;
  private final Object writing = new Object();
  private volatile boolean stopped;
  private volatile Socket socket;

  StateSocket(String host, String services, Listener listener) {
    this(host, services, PORT, listener);
  }

  /** No services: the road camera, which Carrot Web documents for programs. */
  StateSocket(String host, String services, int port, Listener listener) {
    this.host = host;
    this.path = services == null ? "/ws/camera/road"
        : "/ws/compact_state?services=" + services.replace(",", "%2C");
    this.port = port;
    this.listener = listener;
  }

  static boolean valid(String host, String services) {
    return host != null && services != null && host.length() <= 253 && services.length() <= 512
        && host.matches("[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*")
        && services.matches("[A-Za-z0-9]{1,40}(,[A-Za-z0-9]{1,40}){0,31}");
  }

  /** The page asked to leave, so nothing more is reported. */
  void stop() {
    stopped = true;
    Socket open = socket;
    if (open != null) {
      try { open.close(); } catch (IOException ignored) { }
    }
  }

  @Override
  public void run() {
    String reason = "closed";
    boolean opened = false;
    try (Socket open = new Socket()) {
      socket = open;
      if (stopped) return;
      open.setTcpNoDelay(true);
      open.connect(new InetSocketAddress(host, port), CONNECT_MS);
      open.setSoTimeout(CONNECT_MS);
      InputStream in = new BufferedInputStream(open.getInputStream(), 32 * 1024);
      OutputStream out = open.getOutputStream();
      int status = handshake(in, out);
      if (status != 101) {
        reason = status > 0 ? "http-" + status : "protocol";
        return;
      }
      open.setSoTimeout(READ_MS);
      opened = true;
      if (!stopped) listener.opened();
      read(in, out);
    } catch (ConnectException refused) {
      String text = String.valueOf(refused.getMessage()).toLowerCase(Locale.ROOT);
      reason = text.contains("refused") ? "refused" : "unreachable";
    } catch (SocketTimeoutException | UnknownHostException | java.net.NoRouteToHostException silent) {
      // A quiet socket that was open is a lost connection, not a wrong address.
      reason = opened ? "closed" : "unreachable";
    } catch (ProtocolError broken) {
      reason = "protocol";
    } catch (IOException | RuntimeException lost) {
      reason = "closed";
    } finally {
      socket = null;
      if (!stopped) listener.closed(reason);
    }
  }

  private static final class ProtocolError extends IOException {
    private static final long serialVersionUID = 1L;
  }

  private int handshake(InputStream in, OutputStream out) throws IOException {
    byte[] nonce = new byte[16];
    new SecureRandom().nextBytes(nonce);
    String key = Base64.getEncoder().encodeToString(nonce);
    // Only these headers. The server checks Host against its own address.
    String request = "GET " + path + " HTTP/1.1\r\n"
        + "Host: " + host + ":" + port + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
        + "Sec-WebSocket-Key: " + key + "\r\nSec-WebSocket-Version: 13\r\n\r\n";
    out.write(request.getBytes(StandardCharsets.US_ASCII));
    out.flush();
    ByteArrayOutputStream head = new ByteArrayOutputStream();
    for (int matched = 0; matched < 4;) {
      int b = in.read();
      if (b < 0) throw new EOFException();
      if (head.size() >= MAX_HEADER) throw new ProtocolError();
      head.write(b);
      matched = b == "\r\n\r\n".charAt(matched) ? matched + 1 : b == '\r' ? 1 : 0;
    }
    String[] lines = new String(head.toByteArray(), StandardCharsets.ISO_8859_1).split("\r\n");
    if (!lines[0].matches("HTTP/1\\.1 [1-5][0-9]{2}( .*)?")) throw new ProtocolError();
    int status = Integer.parseInt(lines[0].substring(9, 12));
    if (status != 101) return status;
    String accept = null;
    for (String line : lines) {
      int colon = line.indexOf(':');
      if (colon > 0 && "sec-websocket-accept".equals(line.substring(0, colon).trim().toLowerCase(Locale.ROOT)))
        accept = line.substring(colon + 1).trim();
    }
    if (!accept(key).equals(accept)) throw new ProtocolError();
    return status;
  }

  static String accept(String key) {
    try {
      byte[] hash = MessageDigest.getInstance("SHA-1")
          .digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII));
      return Base64.getEncoder().encodeToString(hash);
    } catch (java.security.NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }

  private void read(InputStream in, OutputStream out) throws IOException {
    ByteArrayOutputStream partial = null;
    boolean text = false;
    while (!stopped) {
      int first = octet(in), second = octet(in);
      int code = first & 15;
      boolean last = (first & 128) != 0;
      long size = second & 127;
      // No extension was negotiated, and a server never masks.
      if ((first & 112) != 0 || (second & 128) != 0) throw new ProtocolError();
      if (size == 126) size = octet(in) << 8 | octet(in);
      else if (size == 127) {
        size = 0;
        for (int i = 0; i < 8; i++) {
          size = size << 8 | octet(in);
          if (size > MAX_MESSAGE) throw new ProtocolError();
        }
      }
      if (size > MAX_MESSAGE || (code >= 8 && (size > 125 || !last))) throw new ProtocolError();
      byte[] body = new byte[(int) size];
      for (int at = 0; at < body.length;) {
        int n = in.read(body, at, body.length - at);
        if (n < 0) throw new EOFException();
        at += n;
      }
      if (code == 8) {
        send(out, 8, body.length >= 2 ? new byte[] {body[0], body[1]} : new byte[0]);
        return;
      }
      if (code == 9) send(out, 10, body);
      else if (code == 1 || code == 2) {
        if (partial != null) throw new ProtocolError();
        text = code == 1;
        if (last) deliver(text, body);
        else (partial = new ByteArrayOutputStream()).write(body);
      } else if (code == 0) {
        if (partial == null || partial.size() + body.length > MAX_MESSAGE) throw new ProtocolError();
        partial.write(body);
        if (last) {
          deliver(text, partial.toByteArray());
          partial = null;
        }
      } else if (code != 10) throw new ProtocolError();
    }
  }

  private void deliver(boolean text, byte[] body) {
    if (stopped) return;
    if (text) listener.text(new String(body, StandardCharsets.UTF_8));
    else listener.frame(body);
  }

  private static int octet(InputStream in) throws IOException {
    int b = in.read();
    if (b < 0) throw new EOFException();
    return b;
  }

  private void send(OutputStream out, int code, byte[] body) throws IOException {
    byte[] mask = new byte[4];
    new SecureRandom().nextBytes(mask);
    byte[] frame = new byte[6 + body.length];
    frame[0] = (byte) (128 | code);
    frame[1] = (byte) (128 | body.length);
    System.arraycopy(mask, 0, frame, 2, 4);
    for (int i = 0; i < body.length; i++) frame[6 + i] = (byte) (body[i] ^ mask[i & 3]);
    synchronized (writing) {
      out.write(frame);
      out.flush();
    }
  }
}
