package kr.carrot.tmwidget;

import java.util.Arrays;
import java.util.Locale;
import java.util.Random;

public class HdLaneMatchTest {
    private static final double LAT = 37.376067, LON = 126.931641;
    private static final float WIDTH = 3.6f;
    private float bearing = 0, curve = 0;
    private float[][] x = new float[4][], y = new float[4][];
    private float[] p = {0f, .9f, .9f, 0f};

    private static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
    }

    private HdLaneTile.Line line(int id, int right, int left, int type, int kind, float offset, boolean reverse) {
        int n = 49;
        int[] lat = new int[n], lon = new int[n];
        double yaw = Math.toRadians(bearing);
        for (int i = 0; i < n; i++) {
            int d = -6 + (reverse ? n-1-i : i);
            float m = curve*d*d + offset;
            double north = d*Math.cos(yaw) + m*Math.sin(yaw), east = d*Math.sin(yaw) - m*Math.cos(yaw);
            // Independent spherical local-to-WGS84 conversion; expected scale error < 0.1 m here.
            lat[i] = (int)Math.round(1e7*(LAT + Math.toDegrees(north / 6371008.8)));
            lon[i] = (int)Math.round(1e7*(LON + Math.toDegrees(east / (6371008.8 * Math.cos(Math.toRadians(LAT))))));
        }
        return new HdLaneTile.Line(id, right, left, type, kind, lat, lon);
    }

    private HdLaneTile.Line[] single() {
        return new HdLaneTile.Line[]{
            line(10, 0, 0, 0, 0, 0, false),
            line(20, 10, 0, 111, 501, WIDTH/2, false),
            line(21, 0, 10, 224, 506, -WIDTH/2, true)
        };
    }

    private void observe(float shift, float turn) {
        double angle = Math.toRadians(turn);
        for (int b = 0; b < 4; b++) {
            x[b] = new float[23]; y[b] = new float[23];
            for (int i = 0; i < x[b].length; i++) {
                float d = -4+2*i, m = curve*d*d + WIDTH*(1.5f-b);
                x[b][i] = (float)(Math.cos(angle)*d - Math.sin(angle)*m);
                y[b][i] = (float)(Math.sin(angle)*d + Math.cos(angle)*m + shift);
            }
        }
    }

    private HdLaneMatch.Result fit(HdLaneTile.Line... lines) {
        return HdLaneMatch.fit(new HdLaneTile(lines), LAT, LON, bearing, x, y, p);
    }

    private static void status(String expected, HdLaneMatch.Result r) {
        check(expected.equals(r.status), expected+" vs "+r.status+", error="+r.error);
        check(r.matched == expected.equals("matched"), "matched flag");
        check(r.matched == (r.marks.length > 0), "drawable lines");
    }

    private void transforms() {
        for (float heading : new float[]{0, 90, 180, 270, 314.183f}) {
            bearing = heading; curve = .004f;
            observe(-.65f, 2.5f);
            HdLaneMatch.Result r = fit(single());
            status("matched", r);
            check(r.marks.length == 2 && r.error < .04f, "rigid fit");
            check(r.marks[0].type == 111 && r.marks[0].kind == 501 && r.marks[0].cameraLane == 1
                    && !r.marks[0].reversed, "left mark identity");
            check(r.marks[1].type == 224 && r.marks[1].cameraLane == 2 && r.marks[1].reversed, "right reverse direction");
            for (HdLaneMatch.Mark m : r.marks) {
                check(m.x.length == m.y.length && m.x.length == 15, "limits");
                for (int i = 0; i < m.x.length; i++) {
                    check(i==0 || m.x[i]>m.x[i-1], "points forward");
                    float d = m.x[i], actual = Float.NaN;
                    int b=m.cameraLane;
                    for (int j=1;j<x[b].length;j++) if (x[b][j-1] <= d && d <= x[b][j]) {
                        actual = y[b][j-1] + (y[b][j]-y[b][j-1])*(d-x[b][j-1])/(x[b][j]-x[b][j-1]);
                        break;
                    }
                    check(Math.abs(m.y[i]-actual) <= r.error+.0001f, "published residual");
                }
            }
        }
        bearing = curve = 0f;
    }

    private void rejection() {
        observe(0,0);
        HdLaneTile.Line[] map=single();
        p[1]=.499f; status("no_vision",fit(map));
        p[1]=.5f; status("matched",fit(map));
        p[2]=Float.NaN; status("no_vision",fit(map)); p[2]=1;
        x[1][5]=x[1][4]; status("no_vision",fit(map));
        observe(0,0); x[2]=new float[]{2,30}; y[2]=new float[]{-1.8f,-1.8f};
        status("no_vision",fit(map));
        observe(0,0); x[2][x[2].length-1]=Float.NaN; status("no_vision",fit(map));
        observe(0,0); y[1][10] += 1.3f;
        HdLaneMatch.Result peak = fit(map); status("mismatch",peak); check(peak.error>.5f, "max, not mean");
        observe(0,0);
        for (int b=1;b<=2;b++) {
            x[b]=new float[35]; y[b]=new float[35];
            for (int j=0;j<35;j++) { x[b][j]=j; y[b][j]=(1.5f-b)*WIDTH; }
        }
        y[1][17] += 1.3f;
        status("mismatch",fit(map)); // Camera vertex halfway between map cross-sections.
        observe(0,0);
        HdLaneTile.Line kinked = line(20,10,0,211,503,WIDTH/2,false);
        int middle = 6+17; // x=17, between two sampled cross-sections.
        kinked.lonE7[middle] -= 100;
        status("no_boundary",fit(map[0],kinked,map[2]));
        observe(0,0); status("no_tile", HdLaneMatch.fit(null,LAT,LON,0,x,y,p));
        status("no_pose", HdLaneMatch.fit(new HdLaneTile(map),LAT,LON,Float.NaN,x,y,p));
        status("no_link", HdLaneMatch.fit(new HdLaneTile(map),LAT+.005,LON,0,x,y,p));
        status("no_link", HdLaneMatch.fit(new HdLaneTile(map),LAT,LON,180,x,y,p));
        status("no_boundary",fit(map[0],map[1]));
        status("no_boundary",fit(map[0],map[1],line(21,0,125,211,505,-1.8f,false)));
        status("no_boundary",fit(map[0],map[1],line(21,10,0,211,505,-1.8f,false)));
        status("no_boundary",fit(map[0],map[1],line(21,0,10,999,505,-1.8f,false)));
        status("no_boundary",fit(map[0],map[1],line(21,0,10,211,530,-1.8f,false)));
        // Two nearly co-located directed A2s could belong to separate road levels.
        status("ambiguous",fit(map[0],map[1],map[2],line(15,0,0,0,0,.1f,false)));
        status("no_link",fit(line(10,0,0,0,0,0,true),map[1],map[2]));
    }

    private void neighboringRoads() {
        observe(0,0);
        // Right-hand adjacent lane; both links have identical paint geometry after a lane-wide GPS shift.
        HdLaneTile.Line[] map={
            line(10,11,0,0,0,0,false),
            line(11,0,10,0,0,-WIDTH,false),
            line(20,10,0,111,501,WIDTH/2,false),
            line(21,11,10,212,503,-WIDTH/2,false),
            line(22,0,11,211,505,-1.5f*WIDTH,false)
        };
        status("ambiguous",fit(map));
        // An independently observed right outer line contradicts the alias at its mapped road edge.
        p[3]=.9f;
        HdLaneMatch.Result r=fit(map);
        status("matched",r);
        check(r.marks.length==3 && r.marks[2].cameraLane==3 && r.marks[2].kind==505, "linked neighbor");
        // A close, separate parallel street must not contribute a drawable outer marking.
        map[1]=line(11,0,0,0,0,-WIDTH,false);
        r=fit(map); status("matched",r); check(r.marks.length==2,"missing reciprocal link");
        // A contradicting outer paint measurement cannot be ignored on a fully surveyed neighbor.
        map[1]=line(11,0,10,0,0,-WIDTH,false);
        for (int i=0;i<y[3].length;i++) y[3][i]+=1.15f;
        status("mismatch",fit(map));
        p[3]=0;
    }

    private void sequence() {
        Random noise = new Random(2751);
        float[] error = new float[120];
        int accepted=0, negatives=0;
        long start=System.nanoTime();
        for (int i=0;i<error.length;i++) {
            bearing=(11*i)%360; curve=.003f*(float)Math.sin(i*.1);
            observe(.6f*(float)Math.sin(i*.2),2f*(float)Math.cos(i*.25));
            for (int b=1;b<=2;b++) for (int j=0;j<y[b].length;j++) y[b][j]+=.16f*(noise.nextFloat()-.5f);
            HdLaneTile.Line[] map=single();
            HdLaneMatch.Result r=fit(map);
            if (r.matched) error[accepted++]=r.error;
            // Introduce an independent local deformation greater than twice the acceptance tolerance.
            y[2][10] -= 1.5f;
            if (!fit(map).matched) negatives++;
        }
        check(accepted==error.length && negatives==error.length,"deterministic sequence "+accepted+"/"+negatives);
        Arrays.sort(error);
        System.out.printf(Locale.ROOT,"synthetic frames accepted %d/%d, rejected deformations %d/%d, p95 max residual %.3f m, max %.3f m, %.2f ms/pair%n",
                accepted,error.length,negatives,error.length,error[(int)(.95*accepted)-1],error[accepted-1],
                (System.nanoTime()-start)/1e6/error.length);
    }

    public static void main(String[] args) {
        HdLaneMatchTest t=new HdLaneMatchTest();
        t.transforms(); t.rejection(); t.neighboringRoads(); t.sequence();
        System.out.println("HD lane fit checks passed");
    }
}
