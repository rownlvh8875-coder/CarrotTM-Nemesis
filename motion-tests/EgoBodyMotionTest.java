package kr.carrot.tmwidget;

import java.io.DataInputStream;
import java.io.FileInputStream;
import java.util.Arrays;

public final class EgoBodyMotionTest {
    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static RoadFrame turn(float coefficient, float acceleration) {
        RoadFrame f = new RoadFrame();
        f.freshVision = true;
        f.motionAccelMps2 = acceleration;
        f.pathX = new float[]{0, 3, 9, 15, 19};
        f.pathY = new float[f.pathX.length];
        for (int i = 0; i < f.pathX.length; i++) {
            float x = f.pathX[i];
            f.pathY[i] = 1.8f + .06f*x + coefficient*x*x;
        }
        return f;
    }

    private static void sampling() {
        RoadFrame left = turn(.002f, 1.5f);
        EgoBodyMotion body = new EgoBodyMotion();
        check(!body.sample(left, 10, 0, false), "first timestamp establishes a neutral pose");
        int redraws = 0;
        for (int t = 1; t <= 1600; t++) {
            if (body.sample(left, 10, t, false)) redraws++;
            if (t == 100) check(body.pitch > 0 && body.pitch < .8f, "acceleration pitches up gradually");
        }
        check(redraws > 1 && redraws < 12, "bounded raster updates");
        check(body.pitch > .9f && body.roll > 0, "accelerating in a left bend lifts nose and left side");
        float slowRoll = body.roll;
        for (int t = 1680; t <= 3200; t += 80) body.sample(left, 20, t, false);
        check(Math.abs(body.roll - 4*slowRoll) <= .13f, "lateral response follows curvature times v squared");
        for (int t = 3201; t <= 3400; t++)
            check(!body.sample(left, 20, t, false), "stable car reuses its tile");

        RoadFrame right = turn(-.02f, -12);
        for (int t = 3480; t <= 5200; t += 80) body.sample(right, 30, t, false);
        check(body.pitch == -2f && body.roll == -2f, "hard braking/right bend saturate at minus two degrees");
        check(!body.sample(left, 10, 5200, false) && body.roll == -2f, "paused replay freezes pose");
        right.freshVision = false;
        check(body.sample(right, 30, 5201, false) && body.roll == 0 && body.pitch == -2f,
                "expired path clears roll independently");
        right.motionAccelMps2 = Float.NaN;
        check(body.sample(right, 30, 5202, false) && body.pitch == 0, "expired acceleration clears pitch");
        check(!body.sample(right, 30, 5203, false), "neutral reset draws once");

        RoadFrame straight = turn(0, 12);
        for (int t = 5280; t <= 7200; t += 80) body.sample(straight, 30, t, false);
        check(body.pitch == 2f && body.roll == 0, "heading and lateral offset are not curvature");
        check(body.sample(straight, Float.NaN, 7201, false) && body.pitch == 0, "missing physical speed");
        for (int t = 7280; t <= 8000; t += 80) body.sample(straight, 30, t, false);
        check(body.sample(straight, 0, 8001, false) && body.pitch == 0, "standing vehicle");
        for (int t = 8080; t <= 8800; t += 80) body.sample(straight, 30, t, false);
        check(body.sample(straight, 30, 100, true) && body.pitch == 0, "seek clears preceding pose");
        check(!body.sample(null, 30, 101, false), "disabled pose already neutral");
    }

    private static int trial(float zoom) {
        float distance = 8.4f / zoom, focal = 696f; // 1024 × 600 default fullscreen camera
        EgoBodyMotion body = new EgoBodyMotion();
        body.setProjection(focal, distance);
        EgoBodyMesh exact = new EgoBodyMesh(), rendered = new EgoBodyMesh();
        float[] corners = new float[24];
        for (int i = 0; i < 8; i++) {
            corners[3*i] = (i & 1) == 0 ? -2.39f : 2.39f;
            corners[3*i+1] = (i & 2) == 0 ? -1.13f : 1.13f;
            corners[3*i+2] = (i & 4) == 0 ? .3f : 1.71f;
        }
        int[] faces = {0,1,2, 2,3,4, 4,5,6, 6,7,0};
        float pitch = 0, roll = 0;
        double worstError = 0;
        int updates = 0;
        RoadFrame f = new RoadFrame();
        f.freshVision = true;
        f.pathX = new float[33];
        for (int i = 0; i < 33; i++) f.pathX[i] = (float)(110 * Math.pow(i/32.0, 1.6)) - 1.52f;
        for (int ms = 0; ms < 29000; ms += 80) {
            double t = ms/1000.0, bend = -.0022*Math.sin(t*.39);
            float speed = (float)((68 + 26*Math.sin(t*.26)) / 3.6);
            f.motionAccelMps2 = (float)(26*.26*Math.cos(t*.26) / 3.6);
            f.pathY = new float[33];
            for (int i = 0; i < 33; i++) {
                double x = f.pathX[i] + 1.52;
                f.pathY[i] = (float)(bend*x*x);
            }
            if (body.sample(f, speed, ms, false)) updates++;
            if (ms > 0) {
                double blend = 1 - Math.exp(-80/220.0);
                float targetPitch = .7f*f.motionAccelMps2;
                double slope = 2*bend*(9+1.52);
                double curvature = 2*bend/Math.pow(1+slope*slope, 1.5);
                double targetRoll = Math.max(-2, Math.min(2, .65*curvature*speed*speed));
                pitch += blend*(targetPitch-pitch);
                roll += blend*(targetRoll-roll);
            }
            float[] wanted = exact.vertices(corners, faces, pitch, roll);
            float[] shown = rendered.vertices(corners, faces, body.pitch, body.roll);
            for (int i = 0; i < corners.length; i += 3) {
                // Project in the fixed rear view using the documented 38-degree camera.
                double y0 = .61566*wanted[i] + .78801*(wanted[i+2]-.72);
                double y1 = .61566*shown[i] + .78801*(shown[i+2]-.72);
                double d0 = distance + .78801*wanted[i] - .61566*(wanted[i+2]-.72);
                double d1 = distance + .78801*shown[i] - .61566*(shown[i+2]-.72);
                double dx = focal*(shown[i+1]/d1-wanted[i+1]/d0);
                double dy = focal*(y1/d1-y0/d0);
                worstError = Math.max(worstError, Math.hypot(dx, dy));
            }
        }
        System.out.printf("29s body trial at zoom %.2f: %d raster invalidations, %.3f px max corner error%n",
                zoom, updates, worstError);
        check(worstError < 1.0, "subpixel pose error");
        check(body.sample(f, 0, 29000, false) && body.pitch == 0 && body.roll == 0,
                "stop repaints exact neutral once");
        check(!body.sample(f, 0, 29080, false), "reuse parked tile");
        return updates;
    }

    private static void geometry() throws Exception {
        for (String name : new String[]{"santafe", "santafe-motion"}) {
            try (DataInputStream in = new DataInputStream(new FileInputStream("app/src/main/assets/"+name+".tm3"))) {
                check(in.readInt() == 0x544d5631, "TM3");
                int nv = in.readUnsignedShort(), nf = in.readUnsignedShort();
                float[] xyz = new float[3*nv];
                int[] faces = new int[3*nf];
                for (int i = 0; i < xyz.length; i++) xyz[i] = in.readShort()*.001f;
                for (int i = 0; i < faces.length; i += 3) {
                    faces[i] = in.readUnsignedShort();
                    faces[i+1] = in.readUnsignedShort();
                    faces[i+2] = in.readUnsignedShort();
                    in.readInt();
                }
                float[] original = xyz.clone();
                EgoBodyMesh mesh = new EgoBodyMesh();
                check(mesh.vertices(xyz, faces, 0, 0) == xyz, "neutral path reuses shared mesh");
                float[] posed = mesh.vertices(xyz, faces, -2, 2);
                int contacts = 0, ends = 0;
                for (int i = 0; i < xyz.length; i += 3) {
                    float x = xyz[i], z = xyz[i+2];
                    if (z < .10f) {
                        check(posed[i] == x && posed[i+1] == xyz[i+1] && posed[i+2] == z,
                                "wheel contact pinned in all camera views");
                        contacts++;
                    }
                    if (Math.abs(x) > 2.25f && z > .5f) {
                        check(x > 0 ? posed[i+2] < z : posed[i+2] > z, "braking lowers front, raises rear");
                        ends++;
                    }
                }
                check(contacts >= 4 && ends >= 8 && Arrays.equals(xyz, original), "both immutable LODs exercised");
                check(mesh.vertices(xyz, faces, -2, 2) == posed, "same pose reuses transformed vertices");
                float[] roof = {0,0,0, 0,1,1.5f, 0,-1,1.5f};
                float[] roll = mesh.vertices(roof, new int[]{0,1,2}, 0, 2);
                check(roll[0]==0 && roll[1]==0 && roll[2]==0, "road anchor fixed");
                check(roll[5]>1.5f && roll[8]<1.5f && roll[4]<1 && roll[7]<-1,
                        "left bend rolls roof toward right in vehicle coordinates before projection");
            }
        }
    }

    public static void main(String[] args) throws Exception {
        sampling();
        geometry();
        int normal = trial(.41f), close = trial(.9f);
        check(normal > 6 && normal <= 30, "rebuild at most 30 ego tiles in default 29-second trial");
        check(close > normal, "close zoom resolves smaller changes");
        System.out.println("Ego acceleration, cornering, replay time and both vehicle meshes verified");
    }
}
