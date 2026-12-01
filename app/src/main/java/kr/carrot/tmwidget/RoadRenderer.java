package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

/** Projects the supplied observations onto a perspective view for a bitmap AppWidget. */
public final class RoadRenderer {
    private static final Typeface READOUT = Typeface.create("sans-serif-condensed", Typeface.BOLD);
    private static final Typeface LABEL = Typeface.create("sans-serif", Typeface.NORMAL);
    private static final Typeface EMPHASIS = Typeface.create("sans-serif", Typeface.BOLD);
    private static Bitmap egoSprite;
    private final Canvas canvas;
    private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final float width;
    private final float height;
    private final float unit;
    private final float horizon;
    private final float egoBase;
    private final float metre;

    private RoadRenderer(Bitmap target) {
        canvas = new Canvas(target);
        width = target.getWidth();
        height = target.getHeight();
        unit = Math.min(width / 280f, height / 330f);
        horizon = height * .26f;
        egoBase = height * .87f;
        metre = Math.min(width * .145f, height * .10f);
    }

    public static Bitmap draw(Resources resources, int width, int height, RoadFrame frame,
                              boolean sim, String status) {
        Bitmap result = Bitmap.createBitmap(Math.max(1, width), Math.max(1, height), Bitmap.Config.ARGB_8888);
        RoadRenderer view = new RoadRenderer(result);
        view.scene(resources, frame == null ? new RoadFrame() : frame, sim, status);
        return result;
    }

    private void paint(int color) {
        brush.setShader(null);
        brush.setStyle(Paint.Style.FILL);
        brush.setColor(color);
    }

    private static boolean finite(float value) {
        return !Float.isNaN(value) && !Float.isInfinite(value);
    }

    private float depth(float forward) {
        return 7.5f / (forward + 7.5f);
    }

    private float groundY(float depth) {
        return horizon + (egoBase - horizon) * depth;
    }

    private float groundX(float left, float depth) {
        return width * .5f - left * metre * depth;
    }

    private void scene(Resources resources, RoadFrame frame, boolean sim, String status) {
        paint(Color.WHITE);
        brush.setShader(new LinearGradient(0, 0, 0, height,
            new int[] { 0xff101a25, 0xff172b38, 0xff2a3943, 0xff1b2730, 0xff0d141d },
            new float[] { 0, .22f, .29f, .67f, 1 }, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, width, height, brush);

        paint(0xff3eabb2);
        brush.setShader(new LinearGradient(0, horizon, 0, egoBase, 0x3111a2ad, 0xb71ab9b2, Shader.TileMode.CLAMP));
        strip(frame.pathX, frame.pathY, .56f, .5f * unit);
        paint(0x9966e0db);
        strip(frame.pathX, frame.pathY, .028f, .65f * unit);
        if (frame.laneX != null && frame.laneY != null && frame.laneProb != null) {
            int count = Math.min(frame.laneProb.length, Math.min(frame.laneX.length, frame.laneY.length));
            for (int i = 0; i < count; i++) {
                float probability = frame.laneProb[i];
                if (!finite(probability) || probability < .5f) continue;
                paint(Color.argb((int) (85 + 140 * Math.min(1, probability)), 214, 230, 232));
                strip(frame.laneX[i], frame.laneY[i], .065f, .6f * unit);
            }
        }
        if (finite(frame.leadX) && finite(frame.leadY) && frame.leadX > 0 && frame.leadX <= 150) {
            lead(frame.leadX, frame.leadY);
        }
        ego(resources);
        header(frame);
        footer(sim, status, UiFont.get(resources));
    }

    private static boolean point(float x, float y) {
        return finite(x) && finite(y) && x >= 0 && x <= 150 && Math.abs(y) < 160;
    }

    /** Break each strip at invalid, reversed or out-of-range samples. */
    private void strip(float[] xs, float[] ys, float halfMetres, float minimumHalfPixels) {
        if (xs == null || ys == null) return;
        int count = Math.min(xs.length, ys.length);
        int first = 0;
        while (first < count) {
            if (!point(xs[first], ys[first])) {
                first++;
                continue;
            }
            int end = first + 1;
            while (end < count && point(xs[end], ys[end]) && xs[end] > xs[end - 1]) end++;
            if (end - first > 1) {
                Path path = new Path();
                for (int i = first; i < end; i++) {
                    float d = depth(xs[i]);
                    float left = groundX(ys[i], d) - Math.max(minimumHalfPixels, halfMetres * metre * d);
                    if (i == first) path.moveTo(left, groundY(d));
                    else path.lineTo(left, groundY(d));
                }
                for (int i = end - 1; i >= first; i--) {
                    float d = depth(xs[i]);
                    float right = groundX(ys[i], d) + Math.max(minimumHalfPixels, halfMetres * metre * d);
                    path.lineTo(right, groundY(d));
                }
                path.close();
                canvas.drawPath(path, brush);
            }
            first = end;
        }
    }

    private void lead(float x, float y) {
        float d = depth(x);
        float center = groundX(y, d);
        if (center < 0 || center > width) return;
        float base = groundY(d);
        float w = Math.max(9 * unit, 1.82f * metre * d);
        float h = w * .64f;
        paint(0x6606090d);
        canvas.drawOval(new RectF(center - .57f*w, base - .14f*h, center + .57f*w, base + .12f*h), brush);
        Path body = new Path();
        body.moveTo(center - .50f*w, base - .10f*h);
        body.lineTo(center - .48f*w, base - .58f*h);
        body.lineTo(center - .32f*w, base - .98f*h);
        body.lineTo(center + .32f*w, base - .98f*h);
        body.lineTo(center + .48f*w, base - .58f*h);
        body.lineTo(center + .50f*w, base - .10f*h);
        body.close();
        paint(0xffc0cbd0);
        canvas.drawPath(body, brush);
        paint(0xff293c49);
        canvas.drawRoundRect(new RectF(center-.32f*w, base-.83f*h, center+.32f*w, base-.53f*h),
            .05f*w, .05f*w, brush);
        paint(0xffe68478);
        canvas.drawRect(center-.46f*w,base-.39f*h,center-.23f*w,base-.30f*h,brush);
        canvas.drawRect(center+.23f*w,base-.39f*h,center+.46f*w,base-.30f*h,brush);
        text(Integer.toString(Math.round(x)) + " m", center, base-h-4*unit,
            12*unit, 0xfff2d29d, EMPHASIS, Paint.Align.CENTER);
    }

    private static synchronized Bitmap sprite(Resources resources) {
        if (egoSprite == null && resources != null) {
            egoSprite = BitmapFactory.decodeResource(resources, R.drawable.tm_ego_rear);
        }
        return egoSprite;
    }

    private void ego(Resources resources) {
        float w = 2.02f * metre;
        float cx = width * .5f;
        paint(Color.WHITE);
        canvas.save();
        canvas.translate(cx, egoBase - w * .14f);
        canvas.scale(w * .8f, w * .30f);
        brush.setShader(new RadialGradient(0,0,1,0xbc070b11,0x00070b11,Shader.TileMode.CLAMP));
        canvas.drawCircle(0,0,1,brush);
        canvas.restore();
        paint(Color.WHITE);
        Bitmap bitmap = sprite(resources);
        if (bitmap != null) {
            float h = w * bitmap.getHeight() / bitmap.getWidth();
            canvas.drawBitmap(bitmap, null, new RectF(cx-w/2, egoBase-h, cx+w/2, egoBase), brush);
        }
    }

    private void header(RoadFrame frame) {
        float inset = 15 * unit;
        String speed = frame.speedKph >= 0 ? Integer.toString(frame.speedKph) : "–";
        float baseline = 54 * unit;
        text(speed, inset, baseline, 53*unit, 0xfff3f6f6, READOUT, Paint.Align.LEFT);
        float digits = brush.measureText(speed);
        text("km/h", inset+digits+4*unit, baseline, 12*unit, 0xffafc4cb, LABEL, Paint.Align.LEFT);
        if (frame.limitKph > 0 && frame.limitKph <= 250) {
            float r = 17*unit;
            float x = width - inset - r;
            float y = inset + r;
            paint(0xffe2776d);
            canvas.drawCircle(x,y,r,brush);
            paint(0xfff4f2e9);
            canvas.drawCircle(x,y,.82f*r,brush);
            float size = (frame.limitKph < 100 ? 17 : 14)*unit;
            text(Integer.toString(frame.limitKph), x, y+size*.36f, size, 0xff17242d,
                EMPHASIS, Paint.Align.CENTER);
        }
    }

    private void text(String value, float x, float baseline, float size, int color,
                      Typeface type, Paint.Align align) {
        paint(color);
        brush.setTypeface(type);
        brush.setTextSize(size);
        brush.setTextAlign(align);
        canvas.drawText(value,x,baseline,brush);
    }

    private void footer(boolean sim, String status, Typeface statusFont) {
        float inset = 15*unit;
        float baseline = height - 13*unit;
        int color = sim ? 0xffedc78d : 0xff68dbce;
        paint(color);
        canvas.drawCircle(inset+2*unit,baseline-3*unit,2.5f*unit,brush);
        String label = sim ? "SIM" : "LIVE";
        text(label,inset+11*unit,baseline,12*unit,color,EMPHASIS,Paint.Align.LEFT);
        if (status == null || status.length() == 0) return;
        float available = width - 2*inset - brush.measureText(label) - 25*unit;
        if (available < 20*unit) return;
        brush.setTextSize(11*unit);
        brush.setTypeface(statusFont);
        if (brush.measureText(status) > available) {
            int length = brush.breakText(status,true, Math.max(0,available-brush.measureText("…")),null);
            status = status.substring(0,length) + "…";
        }
        text(status,width-inset,baseline,11*unit,0xffaabec6,statusFont,Paint.Align.RIGHT);
    }
}
