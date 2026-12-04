package kr.carrot.tmwidget;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

final class HdLanePaintTest {
    private static void check(boolean ok) { if (!ok) throw new AssertionError(); }

    private static void style() {
        for (int color = 1; color <= 3; color++) {
            int base = color * 100;
            for (int shape : new int[]{11,12,21,22,23,24}) check(HdLaneStyle.known(base + shape));
            for (int shape : new int[]{0,13,14,25,31}) check(!HdLaneStyle.known(base + shape));
            check(!HdLaneStyle.paired(base + 12) && HdLaneStyle.paired(base + 22));
            for (boolean left : new boolean[]{true,false}) for (boolean reversed : new boolean[]{true,false}) {
                check(!HdLaneStyle.dashed(base + 11, left, reversed));
                check(HdLaneStyle.dashed(base + 12, left, reversed));
                check(!HdLaneStyle.dashed(base + 21, left, reversed));
                check(HdLaneStyle.dashed(base + 22, left, reversed));
                check(HdLaneStyle.dashed(base + 23, left, reversed) == (left != reversed));
                check(HdLaneStyle.dashed(base + 24, left, reversed) == (left == reversed));
            }
        }
        check(!HdLaneStyle.known(999) && !HdLaneStyle.known(411));
        check(HdLaneStyle.color(111) == 0xffffca31 && HdLaneStyle.color(211) == 0xfffafafa
                && HdLaneStyle.color(311) == 0xff347de9);
    }

    public static void main(String[] args) {
        style();
        final List<Float> ends = new ArrayList<Float>();
        HdLaneClip clip = new HdLaneClip(new RoadPattern.Strip() {
            public void segment(float x0, float y0, float x1, float y1) {
                check(x0 < x1 && y0 == x0 * .25f && y1 == x1 * .25f);
                ends.add(x0);
                ends.add(x1);
            }
            public void end() {}
        });
        // Disjoint features can arrive out of order or meet/overlap across a B2 seam.
        clip.cover(24, 30);
        clip.cover(2, 7);
        clip.cover(5, 12);
        clip.cover(22, 24);
        clip.segment(0, 0, 8, 2);
        clip.segment(8, 2, 24, 6);
        clip.segment(24, 6, 40, 10);
        check(ends.equals(Arrays.asList(0f,2f,12f,22f,30f,40f)));
        ends.clear();
        clip.clear();
        check(clip.empty());
        clip.segment(0, 0, 40, 10);
        check(ends.equals(Arrays.asList(0f,40f)));
        System.out.println("PASS B2 paint styles, digitized direction and camera continuation");
    }
}
