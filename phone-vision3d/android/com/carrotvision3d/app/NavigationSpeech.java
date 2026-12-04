package com.carrotvision3d.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

import java.util.Comparator;
import java.util.Locale;
import java.util.Set;

/** Owned by a single WebView bridge. Engine operations are confined to the main looper. */
final class NavigationSpeech {
  private final Context context;
  private final Handler main = new Handler(Looper.getMainLooper());
  private TextToSpeech engine;
  private boolean ready;
  private boolean foreground;
  private boolean closed;
  private boolean unavailable;
  private String pending;
  private long pendingAt;
  private float volume;
  private int utteranceId;

  NavigationSpeech(Context context) {
    this.context = context.getApplicationContext();
  }

  void setForeground(boolean value) {
    foreground = value;
    if (!value) stop();
  }

  void speak(String text, int percent) {
    if (text == null || text.isEmpty() || text.length() > 100 || percent <= 0) return;
    main.post(() -> {
      if (!foreground || closed || unavailable) return;
      pending = text;
      pendingAt = SystemClock.elapsedRealtime();
      volume = Math.min(100, percent) / 100f;
      if (engine == null) {
        try {
          engine = new TextToSpeech(context, status -> main.post(() -> configure(status)));
        } catch (RuntimeException engineUnavailable) {
          unavailable = true;
          pending = null;
        }
      } else if (ready) {
        deliver();
      }
    });
  }

  private void configure(int status) {
    if (closed || engine == null) return;
    if (status != TextToSpeech.SUCCESS) {
      unavailable = true;
      return;
    }
    Set<Voice> voices = engine.getVoices();
    Voice korean = voices == null ? null : voices.stream()
        .filter(voice -> Locale.KOREAN.getLanguage().equals(voice.getLocale().getLanguage()))
        .filter(voice -> !voice.isNetworkConnectionRequired()
            && (voice.getFeatures() == null || !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))
        .max(Comparator.comparingInt(Voice::getQuality).thenComparing(Voice::getName))
        .orElse(null);
    if (korean == null || engine.setVoice(korean) != TextToSpeech.SUCCESS) {
      unavailable = true;
      return;
    }
    engine.setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
    ready = true;
    deliver();
  }

  private void deliver() {
    String text = pending;
    pending = null;
    if (text == null || !foreground || SystemClock.elapsedRealtime() - pendingAt > 2500) return;
    Bundle params = new Bundle();
    params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
    engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, "carrot-nav-" + ++utteranceId);
  }

  void requestStop() {
    main.post(this::stop);
  }

  private void stop() {
    pending = null;
    if (engine != null) engine.stop();
  }

  void close() {
    closed = true;
    stop();
    if (engine != null) {
      engine.shutdown();
      engine = null;
    }
  }
}
