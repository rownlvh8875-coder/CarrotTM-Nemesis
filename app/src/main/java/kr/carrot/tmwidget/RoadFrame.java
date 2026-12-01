package kr.carrot.tmwidget;

/** A single display observation. X is forward and Y is left, both in metres. */
public final class RoadFrame {
    public int speedKph = -1;
    public int limitKph = -1;

    public float[] pathX = new float[0];
    public float[] pathY = new float[0];
    public float[][] laneX = new float[0][];
    public float[][] laneY = new float[0][];
    public float[] laneProb = new float[0];
    public float leadX = Float.NaN;
    public float leadY = Float.NaN;
}
