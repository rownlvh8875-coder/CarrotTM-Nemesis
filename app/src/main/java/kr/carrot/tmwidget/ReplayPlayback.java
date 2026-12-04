package kr.carrot.tmwidget;

import android.content.Context;
import android.os.SystemClock;

import java.io.File;
import java.io.IOException;

/** Serves UI sample requests on a worker. File I/O and decoding never hold the UI lock. */
final class ReplayPlayback implements Runnable {
    private final Context context;
    private final String session;
    private final Thread worker;
    private int rate;
    private long requested = -1;
    private boolean stopped;
    private ReplayClock clock;
    private RoadFrame published, publishedRaw, sampledRaw;
    private long publishedModelTime, sampledModelTime, publishedModelClock, sampledModelClock;
    private Scenery.Odometry publishedMotion, sampledMotion;
    private float publishedYawRate, sampledYawRate;
    private long publishedTime, sampledTime;
    private long publishedWallTime = -1, sampledWallTime = -1;
    private volatile String state = "기록 여는 중";
    private static final String RUNNING = "재생 중";

    ReplayPlayback(Context context, String session, int rate) {
        this.context = context.getApplicationContext();
        this.session = session;
        this.rate = rate == 4 ? 4 : 1;
        worker = new Thread(this, "TM-drive-replay");
        worker.setDaemon(true);
        worker.start();
    }

    synchronized RoadFrame frame() {
        if (clock != null && !stopped) {
            requested = clock.position(SystemClock.elapsedRealtime());
            notifyAll();
        }
        sampledRaw = publishedRaw;
        sampledModelTime = publishedModelTime;
        sampledModelClock = publishedModelClock;
        sampledMotion = publishedMotion;
        sampledYawRate = publishedYawRate;
        sampledTime = publishedTime;
        sampledWallTime = publishedWallTime;
        return published;
    }

    RoadFrame sampledRaw() { return sampledRaw; }
    long sampledModelTime() { return sampledModelTime; }
    long sampledModelClock() { return sampledModelClock; }
    Scenery.Odometry sampledMotion() { return sampledMotion; }
    float sampledYawRate() { return sampledYawRate; }
    long sampledTime() { return sampledTime; }

    long sampledWallTime() { return sampledWallTime; }

    synchronized void setRate(int selected) {
        if (selected == rate) return;
        rate = selected == 4 ? 4 : 1;
        if (clock != null) clock.setRate(SystemClock.elapsedRealtime(), rate);
    }

    String status() { return RUNNING.equals(state) ? (rate == 4 ? "4배 재생 중" : "1배 재생 중") : state; }

    synchronized void close() {
        stopped = true;
        worker.interrupt();
        notifyAll();
    }

    private synchronized long awaitRequest() throws InterruptedException {
        while (!stopped && requested < 0) wait();
        long offset = requested;
        requested = -1;
        return stopped ? -1 : offset;
    }

    @Override public void run() {
        try {
            File saved = DriveRecorder.savedDirectory(context);
            File dir = new File(saved, session);
            if (!saved.getCanonicalFile().equals(dir.getCanonicalFile().getParentFile()) || !dir.isDirectory()) {
                throw new IOException("Invalid saved session");
            }
            try (DriveRecorder.Lease lease = DriveRecorder.openSaved(context, dir);
                 ReplaySource source = new ReplaySource(lease.segments)) {
                synchronized (this) {
                    if (stopped) return;
                    clock = new ReplayClock(SystemClock.elapsedRealtime(), rate);
                    requested = 0;
                    state = RUNNING;
                }
                while (!source.ended()) {
                    long at = awaitRequest();
                    if (at < 0) return;
                    RoadFrame next = source.frameAt(at);
                    synchronized (this) {
                        published = next;
                        publishedRaw = source.sampledRaw();
                        publishedModelTime = source.sampledModelTime();
                        publishedModelClock = source.sampledModelClock();
                        publishedMotion = source.sampledMotion();
                        publishedYawRate = source.sampledYawRate();
                        publishedTime = source.sampledTime();
                        publishedWallTime = source.sampledWallTime();
                    }
                }
                // Hold the final recorded observation with an explicit, stopped display clock.
                state = "재생 완료";
            }
        } catch (IOException | SecurityException invalid) {
            synchronized (this) { published = publishedRaw = null; publishedMotion = null; publishedTime = publishedWallTime = -1; }
            state = "기록 읽기 실패";
        } catch (InterruptedException closed) {
            Thread.currentThread().interrupt();
        } finally {
            synchronized (this) { stopped = true; }
        }
    }
}
