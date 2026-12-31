package com.carrotvision3d.app;

import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Base64;

/** Hands socket events to the page in order, one script at a time. */
final class StateRelay implements StateSocket.Listener {
  interface Page {
    /** Runs the script on the page and calls done afterwards. */
    void run(String script, Runnable done);
  }

  // A page that stalls gets the newest driving state, not a growing backlog.
  static final int MAX_FRAMES = 60;
  // Two seconds of video.
  static final int MAX_PICTURES = 40;

  private final String id;
  private final Page page;
  private final Runnable ended;
  private final boolean video;
  private final ArrayDeque<String> events = new ArrayDeque<>();
  private final ArrayDeque<String> frames = new ArrayDeque<>();
  private String end;
  private boolean busy;
  private boolean stopped;

  StateRelay(String id, Page page, Runnable ended) {
    this(id, page, ended, false);
  }

  StateRelay(String id, Page page, Runnable ended, boolean video) {
    this.video = video;
    this.id = id;
    this.page = page;
    this.ended = ended;
  }

  static boolean valid(String id) {
    return id != null && id.matches("[a-z0-9-]{4,40}");
  }

  synchronized void stop() {
    stopped = true;
    events.clear();
    frames.clear();
  }

  @Override
  public void opened() {
    synchronized (this) { events.add("[\"open\"]"); }
    flush();
  }

  @Override
  public void text(String message) {
    String body = Base64.getEncoder().encodeToString(message.getBytes(StandardCharsets.UTF_8));
    synchronized (this) { events.add("[\"text\",\"" + body + "\"]"); }
    flush();
  }

  @Override
  public void frame(byte[] message) {
    String body = Base64.getEncoder().encodeToString(message);
    synchronized (this) {
      if (video && frames.size() >= MAX_PICTURES) {
        // Each picture builds on the one before. Tell the page that some are missing.
        frames.clear();
        frames.add("[\"gap\"]");
      } else if (frames.size() >= MAX_FRAMES) frames.removeFirst();
      frames.add("[\"frame\",\"" + body + "\"]");
    }
    flush();
  }

  @Override
  public void closed(String reason) {
    synchronized (this) { end = "[\"close\",\"" + reason.replaceAll("[^a-z0-9-]", "") + "\"]"; }
    ended.run();
    flush();
  }

  private void flush() {
    StringBuilder script = new StringBuilder();
    synchronized (this) {
      if (busy || stopped || (events.isEmpty() && frames.isEmpty() && end == null)) return;
      busy = true;
      script.append("window.__cvState?.(\"").append(id).append("\",[");
      String comma = "";
      for (String event : events) { script.append(comma).append(event); comma = ","; }
      for (String frame : frames) { script.append(comma).append(frame); comma = ","; }
      events.clear();
      frames.clear();
      if (end != null) {
        script.append(comma).append(end);
        stopped = true;
      }
      script.append("])");
    }
    page.run(script.toString(), () -> {
      synchronized (this) { busy = false; }
      flush();
    });
  }
}
