package kr.carrot.tmwidget;

import android.view.Choreographer;

/** Samples before traversal so a synchronous View.invalidate() joins the same display frame. */
abstract class UiFrameLoop implements Choreographer.FrameCallback {
    private final Choreographer display = Choreographer.getInstance();
    private final UiCadence cadence = new UiCadence();
    private boolean running, idle, pendingDraw;
    private long sampleCost, previousActiveVsync, activeGap;

    abstract int sample();

    void measured(int targetFps, long activeGapNanos) {}

    void start() {
        stop();
        cadence.reset();
        running = true;
        display.postFrameCallback(this);
    }

    void stop() {
        running = idle = pendingDraw = false;
        previousActiveVsync = 0;
        display.removeFrameCallback(this);
    }

    void wake() {
        if (running && idle) {
            idle = false;
            display.removeFrameCallback(this);
            display.postFrameCallback(this);
        }
    }

    @Override public void doFrame(long frameTimeNanos) {
        if (!running) return;
        int delay = 0;
        if (cadence.due(frameTimeNanos)) {
            long start = System.nanoTime();
            int result = sample();
            sampleCost = System.nanoTime() - start;
            pendingDraw = result == UiCadence.CHANGED;
            activeGap = previousActiveVsync == 0 ? 0 : frameTimeNanos - previousActiveVsync;
            previousActiveVsync = pendingDraw ? frameTimeNanos : 0;
            delay = cadence.sampled(frameTimeNanos, result);
        }
        if (!running) return;
        idle = delay > 0;
        if (idle) display.postFrameCallbackDelayed(this, delay);
        else display.postFrameCallback(this);
    }

    void drawn(long drawStarted) {
        if (running && pendingDraw) {
            pendingDraw = false;
            int target = cadence.targetFps();
            cadence.rendered(sampleCost + System.nanoTime() - drawStarted, activeGap);
            measured(target, activeGap);
        }
    }
}
