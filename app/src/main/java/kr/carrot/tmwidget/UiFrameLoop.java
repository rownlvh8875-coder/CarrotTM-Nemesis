package kr.carrot.tmwidget;

import android.view.Choreographer;

/** Samples before traversal so a synchronous View.invalidate() joins the same display frame. */
abstract class UiFrameLoop implements Choreographer.FrameCallback {
    private final Choreographer display = Choreographer.getInstance();
    private final UiCadence cadence = new UiCadence();
    private final RenderPerformance performance = new RenderPerformance();
    private final int view;
    private boolean running, idle, pendingDraw;
    private long sampleCost, previousActiveVsync, activeGap;

    UiFrameLoop(int view) { this.view = view; }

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
        performance.reset();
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
        RenderPerformance.Window window = performance.tick(frameTimeNanos);
        if (window != null) {
            RenderDiagnostics.update(view, window);
            DeviceStats.tick();
            if (DriveCapture.enabled()) DriveCapture.offer(DriveLog.PERF, DriveCapture.now(), window.encode());
        }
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
        if (idle) {
            performance.idle();
            display.postFrameCallbackDelayed(this, delay);
        }
        else display.postFrameCallback(this);
    }

    void drawn(long drawStarted, RenderPerformance.Stages stages) {
        if (!running) return;
        long end = System.nanoTime();
        performance.drawn(drawStarted, end, stages);
        if (idle) performance.idle();
        if (pendingDraw) {
            pendingDraw = false;
            int target = cadence.targetFps();
            cadence.rendered(sampleCost + end - drawStarted, activeGap);
            measured(target, activeGap);
        }
    }
}
