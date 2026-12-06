package com.carrotvision3d.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import java.util.Comparator;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

/** One utterance per WebView, with audio focus limited to actual playback. */
final class NavigationSpeech {
  private static final long ENGINE_WAIT_MS = 2500;
  private static final long SPEECH_TIMEOUT_MS = 9000;
  private static final AudioAttributes ATTRIBUTES = new AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();

  private static final class Utterance {
    final String text;
    final float volume;
    String id;
    AudioFocusRequest focus;
    Runnable timeout;

    Utterance(String text, float volume) {
      this.text = text;
      this.volume = volume;
    }
  }

  private final Context context;
  private final AudioManager audio;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final AtomicReference<Utterance> current = new AtomicReference<>();
  private TextToSpeech engine;
  private boolean ready;
  private volatile boolean foreground;
  private volatile boolean closed;
  private volatile boolean unavailable;
  private int utteranceId;

  NavigationSpeech(Context context) {
    this.context = context.getApplicationContext();
    audio = this.context.getSystemService(AudioManager.class);
  }

  void setForeground(boolean value) {
    foreground = value;
    if (!value) finish(current.get(), true);
  }

  boolean speak(String text, int percent) {
    if (!foreground || closed || unavailable || audio == null
        || text == null || text.isEmpty() || text.length() > 100 || percent <= 0) return false;
    Utterance next = new Utterance(text, Math.min(100, percent) / 100f);
    if (!current.compareAndSet(null, next)) return false;
    main.post(() -> {
      if (current.get() != next) return;
      if (!foreground || closed || unavailable) {
        finish(next, false);
        return;
      }
      setTimeout(next, ENGINE_WAIT_MS);
      if (ready) {
        deliver(next);
      } else if (engine == null) {
        try {
          engine = new TextToSpeech(context, status -> main.post(() -> configure(status)));
        } catch (RuntimeException engineUnavailable) {
          disableEngine();
        }
      }
    });
    return true;
  }

  private void configure(int status) {
    if (closed || engine == null) return;
    if (status != TextToSpeech.SUCCESS) {
      disableEngine();
      return;
    }
    try {
      Set<Voice> voices = engine.getVoices();
      Voice korean = voices == null ? null : voices.stream()
          .filter(voice -> Locale.KOREAN.getLanguage().equals(voice.getLocale().getLanguage()))
          .filter(voice -> !voice.isNetworkConnectionRequired()
              && (voice.getFeatures() == null || !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))
          .max(Comparator.comparingInt(Voice::getQuality).thenComparing(Voice::getName))
          .orElse(null);
      if (korean == null || engine.setVoice(korean) != TextToSpeech.SUCCESS
          || engine.setAudioAttributes(ATTRIBUTES) != TextToSpeech.SUCCESS
          || engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { finishedByEngine(id); }
            @Override public void onError(String id) { finishedByEngine(id); }
            @Override public void onStop(String id, boolean interrupted) { finishedByEngine(id); }
          }) != TextToSpeech.SUCCESS) {
        disableEngine();
        return;
      }
      ready = true;
      deliver(current.get());
    } catch (RuntimeException engineUnavailable) {
      disableEngine();
    }
  }

  private void deliver(Utterance next) {
    if (next == null || current.get() != next || next.id != null) return;
    AudioFocusRequest focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(ATTRIBUTES)
        .setWillPauseWhenDucked(true)
        .setOnAudioFocusChangeListener(change -> {
          if (change < 0) finish(next, true);
        }, main)
        .build();
    try {
      if (!foreground || audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
        finish(next, false);
        return;
      }
      next.focus = focus;
      next.id = "carrot-nav-" + ++utteranceId;
      Bundle params = new Bundle();
      params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, next.volume);
      setTimeout(next, SPEECH_TIMEOUT_MS);
      if (engine.speak(next.text, TextToSpeech.QUEUE_ADD, params, next.id) != TextToSpeech.SUCCESS) {
        finish(next, false);
      }
    } catch (RuntimeException playbackUnavailable) {
      finish(next, true);
    }
  }

  private void setTimeout(Utterance next, long delay) {
    if (next.timeout != null) main.removeCallbacks(next.timeout);
    next.timeout = () -> finish(next, true);
    main.postDelayed(next.timeout, delay);
  }

  private void finishedByEngine(String id) {
    main.post(() -> {
      Utterance next = current.get();
      if (next != null && id != null && id.equals(next.id)) finish(next, false);
    });
  }

  private void disableEngine() {
    unavailable = true;
    finish(current.get(), true);
  }

  void requestStop() {
    Utterance next = current.get();
    if (next != null) main.post(() -> finish(next, true));
  }

  private void finish(Utterance next, boolean interrupt) {
    if (next == null || !current.compareAndSet(next, null)) return;
    if (next.timeout != null) main.removeCallbacks(next.timeout);
    try {
      if (interrupt && next.id != null && engine != null) engine.stop();
    } finally {
      if (next.focus != null) audio.abandonAudioFocusRequest(next.focus);
    }
  }

  void close() {
    closed = true;
    finish(current.get(), true);
    if (engine != null) {
      engine.shutdown();
      engine = null;
    }
  }
}
